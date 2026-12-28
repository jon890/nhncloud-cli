import ky, { HTTPError } from "ky";
import { endpointFor } from "../../api/endpoints.js";
import { readHttpErrorBody, toNhnCloudCliError } from "../../api/httpError.js";
import { DEFAULT_TIMEOUT_MS } from "../../api/timeout.js";
import type { CloudEnvironment } from "../../config/types.js";
import { NhnCloudCliError } from "../../utils/errors.js";
import { EXIT_API_ERROR } from "../../utils/exit-codes.js";
import { cloudTrailEnvelopeError, PERMISSION_HINT } from "./errors.js";
import type { CloudTrailSearchRequest, CloudTrailSearchResponse } from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 봉투 header 가 실패를 알리면 그 header 를 돌려준다. */
function failedHeader(body: unknown): Record<string, unknown> | undefined {
  if (!isRecord(body)) return undefined;
  const header = body["header"];
  return isRecord(header) && header["isSuccessful"] === false ? header : undefined;
}

function isSearchResponse(value: unknown): value is CloudTrailSearchResponse {
  if (!isRecord(value)) return false;
  const header = value["header"];
  const page = value["page"];
  return (
    isRecord(header) &&
    header["isSuccessful"] === true &&
    isRecord(page) &&
    Array.isArray(page["content"])
  );
}

/**
 * CloudTrail API v2.0 클라이언트.
 * 공통 UAK 를 정적 헤더(X-TC-AUTHENTICATION-ID/SECRET)로 보내고 앱키는 요청 경로에 넣는다.
 * ky 의 오류 메시지는 앱키가 든 URL 을 담으므로 그대로 내보내지 않는다.
 */
export class CloudTrailClient {
  private readonly uakId: string;
  private readonly uakSecret: string;
  private readonly appKey: string;
  private readonly url: string;

  constructor(uakId: string, uakSecret: string, appKey: string, environment: CloudEnvironment = "real") {
    this.uakId = uakId;
    this.uakSecret = uakSecret;
    this.appKey = appKey;
    this.url = `${endpointFor("cloudtrail", environment)}/cloud-trail/v2.0/appkeys/${encodeURIComponent(appKey)}/events/search`;
  }

  /** 이 요청에 쓴 앱키와 UAK 를 가린다. */
  private maskSecrets(text: string): string {
    const secrets: Array<[string, string]> = [
      [this.appKey, "<appkey>"],
      [encodeURIComponent(this.appKey), "<appkey>"],
      [this.uakSecret, "<uak-secret>"],
      [this.uakId, "<uak-id>"],
    ];
    return secrets.reduce(
      (masked, [secret, label]) => (secret === "" ? masked : masked.split(secret).join(label)),
      text,
    );
  }

  /** 서버 메시지와 원인 메시지에 섞인 요청 URL, 앱키, UAK 를 가린다. */
  private redact(message: string): string {
    return this.maskSecrets(message.replace(/https?:\/\/\S*\/appkeys\/\S*/g, "<url>"));
  }

  /**
   * 응답의 구조는 그대로 두고 문자열 값과 키 이름에서 이 요청에 쓴 앱키와 UAK 만 가린다.
   * 이벤트의 appKey, request, response 에 같은 값이 들어 있을 수 있다.
   */
  private maskResponse<T>(value: T): T {
    if (typeof value === "string") return this.maskSecrets(value) as T;
    if (Array.isArray(value)) return value.map((item) => this.maskResponse(item)) as T;
    if (isRecord(value)) {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [this.maskSecrets(key), this.maskResponse(item)])) as T;
    }
    return value;
  }

  private envelopeError(header: Record<string, unknown>, request: CloudTrailSearchRequest): NhnCloudCliError {
    const message = header["resultMessage"];
    return cloudTrailEnvelopeError(
      this.redact(String(header["resultCode"])),
      this.redact(typeof message === "string" ? message : ""),
      request.eventId === undefined,
    );
  }

  private async toError(err: unknown, request: CloudTrailSearchRequest): Promise<NhnCloudCliError> {
    if (err instanceof HTTPError) {
      const status = err.response.status;
      const header = failedHeader(await readHttpErrorBody(err));
      if (status === 401 || status === 403) {
        const message = header?.["resultMessage"];
        const detail = typeof message === "string" ? `: ${this.redact(message)}` : "";
        // 이 명령의 401·403 은 권한 부족 안내와 함께 종료 코드 1 이다(공통 처리의 2 와 다르다).
        return new NhnCloudCliError(
          `CloudTrail API 호출 실패 (${status})${detail}\n${PERMISSION_HINT}`,
          EXIT_API_ERROR,
        );
      }
      if (header) return this.envelopeError(header, request);
      return new NhnCloudCliError(`CloudTrail API 호출 실패 (${status})`, EXIT_API_ERROR);
    }
    // JSON 파싱 오류의 메시지는 본문을 잘라 담아, 잘린 비밀값을 가리지 못한다.
    if (err instanceof SyntaxError) {
      return new NhnCloudCliError("CloudTrail API 응답이 JSON 형식이 아닙니다.", EXIT_API_ERROR);
    }
    const converted = toNhnCloudCliError(err);
    return new NhnCloudCliError(this.redact(converted.message), converted.exitCode);
  }

  /**
   * 이벤트를 조회한다.
   * POST /cloud-trail/v2.0/appkeys/{appKey}/events/search
   * 응답: { header, page: { content: [...] } } — HTTP 상태는 200 이고 성공 여부는 header 로 판정한다.
   * 돌려주는 응답에서는 이 요청에 쓴 앱키와 UAK 를 가린다.
   */
  async searchEvents(request: CloudTrailSearchRequest): Promise<CloudTrailSearchResponse> {
    let response: unknown;
    try {
      response = await ky
        .post(this.url, {
          headers: {
            "X-TC-AUTHENTICATION-ID": this.uakId,
            "X-TC-AUTHENTICATION-SECRET": this.uakSecret,
          },
          json: request,
          retry: 0,
          timeout: DEFAULT_TIMEOUT_MS,
        })
        .json<unknown>();
    } catch (err) {
      throw await this.toError(err, request);
    }

    const header = failedHeader(response);
    if (header) throw this.envelopeError(header, request);
    if (!isSearchResponse(response)) {
      throw new NhnCloudCliError(
        "CloudTrail API 응답 형식 오류: header 와 page.content 배열을 찾을 수 없습니다.",
        EXIT_API_ERROR,
      );
    }
    return this.maskResponse(response);
  }
}
