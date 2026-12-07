import { HTTPError, TimeoutError } from "ky";
import { getRequestTimeoutMs } from "./timeout.js";
import { NhnCloudCliError } from "../utils/errors.js";
import { EXIT_API_ERROR, EXIT_AUTH_ERROR } from "../utils/exit-codes.js";
import { sanitizeForTerminal } from "../utils/terminal.js";

/**
 * HTTP 오류 응답의 본문을 JSON 으로 읽는다. 본문이 비었거나 JSON 이 아니면 undefined 를 돌려준다.
 * 본문 해석은 각 서비스가 맡는다.
 * ky 2 는 오류를 던지기 전에 본문을 소비해 `data` 에 둔다. JSON content-type 이면 파싱된 값, 아니면 문자열이다.
 */
export async function readHttpErrorBody(err: HTTPError): Promise<unknown> {
  const data = err.data;
  if (typeof data !== "string") return data;
  try {
    return JSON.parse(data) as unknown;
  } catch {
    return undefined;
  }
}

/** cause 를 따라 내려가 비어 있지 않은 가장 안쪽 메시지를 찾는다. ky 2 의 NetworkError 는 원인을 두 겹 안에 둔다. */
function innermostCauseMessage(err: Error): string | undefined {
  let found: string | undefined;
  let current: unknown = err.cause;
  for (let depth = 0; current instanceof Error && depth < 5; depth++) {
    if (current.message !== "") found = current.message;
    current = current.cause;
  }
  return found;
}

/**
 * ky HTTPError·TimeoutError 또는 일반 Error 를 NhnCloudCliError 로 변환한다.
 * - 401/403 → EXIT_AUTH_ERROR
 * - 그 외 4xx/5xx → EXIT_API_ERROR
 * - HTTPError 가 아닌 raw Error → EXIT_API_ERROR 로 wrap
 */
export function toNhnCloudCliError(err: unknown): NhnCloudCliError {
  if (err instanceof NhnCloudCliError) {
    return err;
  }

  if (err instanceof HTTPError) {
    const status = err.response.status;
    const exitCode = status === 401 || status === 403 ? EXIT_AUTH_ERROR : EXIT_API_ERROR;
    return new NhnCloudCliError(
      `API 호출 실패 (${status}): ${err.message}`,
      exitCode,
    );
  }

  if (err instanceof TimeoutError) {
    const timeoutSec = getRequestTimeoutMs() / 1000;
    return new NhnCloudCliError(
      `HTTP 요청이 ${timeoutSec}초 상한을 초과했습니다: ${err.message}. --request-timeout <초>로 상한을 늘릴 수 있습니다.`,
      EXIT_API_ERROR,
    );
  }

  if (err instanceof Error) {
    // fetch 의 연결 실패는 "fetch failed" 만 담고 실제 원인(ECONNREFUSED, 프록시 거절 등)은 cause 에 둔다.
    const cause = innermostCauseMessage(err);
    if (cause !== undefined && cause !== err.message) {
      return new NhnCloudCliError(
        `${err.message} (${sanitizeForTerminal(cause)})`,
        EXIT_API_ERROR,
      );
    }
    return new NhnCloudCliError(err.message, EXIT_API_ERROR);
  }

  return new NhnCloudCliError(String(err), EXIT_API_ERROR);
}
