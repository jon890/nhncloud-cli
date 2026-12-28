import ky, { HTTPError, NetworkError, TimeoutError, type NormalizedOptions } from "ky";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EXIT_API_ERROR } from "../../utils/exit-codes.js";
import { CloudTrailClient } from "./client.js";
import type { CloudTrailSearchRequest } from "./types.js";

vi.mock("ky", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ky")>();
  return { ...actual, default: { post: vi.fn() } };
});

const UAK_ID = "test-uak-id";
const UAK_SECRET = "test-uak-secret";
const APPKEY = "test-cloudtrail-appkey";
const REAL_URL = `https://cloud-trail.api.nhncloudservice.com/cloud-trail/v2.0/appkeys/${APPKEY}/events/search`;

const request: CloudTrailSearchRequest = {
  startDate: "2019-09-01T02:00:00.000Z",
  endDate: "2019-09-02T02:00:00.000Z",
  page: { limit: 20, page: 0 },
};

const success = {
  header: { resultCode: 0, resultMessage: "SUCCESS", isSuccessful: true },
  page: { content: [], number: 0, first: true, last: true },
};

function respond(body: unknown): void {
  vi.mocked(ky.post).mockReturnValue({ json: async () => body } as never);
}

function reject(error: unknown): void {
  vi.mocked(ky.post).mockReturnValue({
    json: async () => {
      throw error;
    },
  } as never);
}

function httpError(status: number, body?: unknown): HTTPError {
  const error = new HTTPError(
    new Response(null, { status }),
    new Request(REAL_URL, { method: "POST" }),
    {} as NormalizedOptions,
  );
  error.data = body;
  return error;
}

function failure(resultCode: number, resultMessage: string): unknown {
  return { header: { resultCode, resultMessage, isSuccessful: false } };
}

async function errorOf(req: CloudTrailSearchRequest = request): Promise<{ message: string; exitCode: number }> {
  try {
    await new CloudTrailClient(UAK_ID, UAK_SECRET, APPKEY).searchEvents(req);
  } catch (error) {
    return error as { message: string; exitCode: number };
  }
  throw new Error("오류가 나야 합니다");
}

function expectNoSecrets(message: string): void {
  expect(message).not.toContain(APPKEY);
  expect(message).not.toContain(UAK_ID);
  expect(message).not.toContain(UAK_SECRET);
  expect(message).not.toContain("/appkeys/");
}

beforeEach(() => vi.mocked(ky.post).mockReset());

describe("CloudTrail 이벤트 조회 요청", () => {
  it("일반망 profile 은 UAK 정적 헤더와 요청 본문을 일반망 주소로 보낸다", async () => {
    respond(success);

    await new CloudTrailClient(UAK_ID, UAK_SECRET, APPKEY).searchEvents(request);

    expect(ky.post).toHaveBeenCalledTimes(1);
    expect(ky.post).toHaveBeenCalledWith(REAL_URL, expect.objectContaining({
      headers: { "X-TC-AUTHENTICATION-ID": UAK_ID, "X-TC-AUTHENTICATION-SECRET": UAK_SECRET },
      json: request,
      retry: 0,
    }));
  });

  it("공공망 profile 은 공공망 주소로 보낸다", async () => {
    respond(success);

    await new CloudTrailClient(UAK_ID, UAK_SECRET, APPKEY, "gov").searchEvents(request);

    expect(vi.mocked(ky.post).mock.calls[0]?.[0]).toBe(
      `https://cloud-trail.api.gov-nhncloudservice.com/cloud-trail/v2.0/appkeys/${APPKEY}/events/search`,
    );
  });

  it("header 옆의 page 를 포함한 응답 전체를 돌려준다", async () => {
    respond(success);

    await expect(new CloudTrailClient(UAK_ID, UAK_SECRET, APPKEY).searchEvents(request)).resolves.toEqual(success);
  });

  it("성공 응답에 든 요청 앱키와 UAK 만 가리고 구조와 다른 값은 그대로 둔다", async () => {
    const event = {
      eventId: "event_id.sample",
      appKey: APPKEY,
      request: JSON.stringify({ url: `/appkeys/${APPKEY}/keys`, id: UAK_ID }),
      response: `secret=${UAK_SECRET}`,
      productId: null,
      eventTarget: { targetMembers: [{ name: "홍길동", userCode: 7 }] },
    };
    const other = { eventId: "event_id.other", appKey: "other-appkey", request: "https://example.com/appkeys/other-appkey" };
    respond({ ...success, page: { ...success.page, content: [event, other] } });

    const result = await new CloudTrailClient(UAK_ID, UAK_SECRET, APPKEY).searchEvents(request);

    expect(result).toEqual({
      ...success,
      page: {
        ...success.page,
        content: [
          {
            ...event,
            appKey: "<appkey>",
            request: JSON.stringify({ url: "/appkeys/<appkey>/keys", id: "<uak-id>" }),
            response: "secret=<uak-secret>",
          },
          other,
        ],
      },
    });
  });
});

describe("CloudTrail 응답 형태", () => {
  it.each([
    ["page 가 없으면", { header: success.header }],
    ["page.content 가 객체면", { header: success.header, page: { content: {} } }],
    ["page 대신 body 로 오면", { header: success.header, body: { content: [] } }],
    ["header 가 없으면", { page: { content: [] } }],
    ["본문이 객체가 아니면", "OK"],
  ])("%s 형식 오류로 끝난다", async (_name, body) => {
    respond(body);

    const error = await errorOf();

    expect(error.exitCode).toBe(EXIT_API_ERROR);
    expect(error.message).toContain("응답 형식 오류");
  });
});

describe("CloudTrail 실패 응답", () => {
  it("봉투 실패는 서버 메시지와 resultCode, 필요한 권한을 알리고 종료 코드 1 이다", async () => {
    respond(failure(12345, "권한이 없습니다"));

    const error = await errorOf({ ...request, eventId: "event_id.sample" });

    expect(error.exitCode).toBe(EXIT_API_ERROR);
    expect(error.message).toContain("권한이 없습니다");
    expect(error.message).toContain("resultCode 12345");
    expect(error.message).toContain("CloudTrail:EventLog.List");
    expect(error.message).not.toContain("--event-id");
  });

  it("eventId 없이 실패하면 --event-id 를 넣어 보라고 안내한다", async () => {
    respond(failure(12345, "eventId is required"));

    const error = await errorOf();

    expect(error.message).toContain("eventId is required");
    expect(error.message).toContain("--event-id");
  });

  it("앱키 오류(40001)에는 권한과 --event-id 안내를 붙이지 않는다", async () => {
    respond(failure(40001, "AppKey is Invalid"));

    const error = await errorOf();

    expect(error.exitCode).toBe(EXIT_API_ERROR);
    expect(error.message).toContain("AppKey is Invalid");
    expect(error.message).toContain("resultCode 40001");
    expect(error.message).toContain("--cloudtrail-appkey");
    expect(error.message).not.toContain("CloudTrail:EventLog.List");
    expect(error.message).not.toContain("--event-id");
  });

  it.each([401, 403])("HTTP %i 은 필요한 권한을 알리고 종료 코드 1 이다", async (status) => {
    reject(httpError(status));

    const error = await errorOf();

    expect(error.exitCode).toBe(EXIT_API_ERROR);
    expect(error.message).toContain(String(status));
    expect(error.message).toContain("CloudTrail:EventLog.List");
    expectNoSecrets(error.message);
  });

  it("HTTP 오류 본문이 실패 봉투면 서버 메시지와 resultCode 를 보인다", async () => {
    reject(httpError(400, failure(400, "eventId is required")));

    const error = await errorOf();

    expect(error.message).toContain("eventId is required");
    expect(error.message).toContain("--event-id");
    expectNoSecrets(error.message);
  });

  it("본문 없는 HTTP 500 은 상태 코드만 알린다", async () => {
    reject(httpError(500));

    const error = await errorOf();

    expect(error.exitCode).toBe(EXIT_API_ERROR);
    expect(error.message).toBe("CloudTrail API 호출 실패 (500)");
  });
});

describe("CloudTrail 오류의 비밀값", () => {
  it("JSON 이 아닌 본문이면 본문 조각 없이 형식 오류만 알린다", async () => {
    let parseError: unknown;
    try {
      JSON.parse(`${APPKEY} is an invalid appkey. ${UAK_SECRET}`);
    } catch (error) {
      parseError = error;
    }
    expect((parseError as Error).message).toContain(APPKEY.slice(0, 5));
    reject(parseError);

    await expect(errorOf()).resolves.toMatchObject({
      message: "CloudTrail API 응답이 JSON 형식이 아닙니다.",
      exitCode: EXIT_API_ERROR,
    });
  });

  it("resultCode 가 문자열이 아니어도 앱키와 UAK 를 가린다", async () => {
    respond({ header: { resultCode: [APPKEY, UAK_SECRET], resultMessage: "실패", isSuccessful: false } });

    const { message } = await errorOf();

    expectNoSecrets(message);
    expect(message).toContain("<appkey>");
  });

  it("성공 응답의 키 이름에 든 앱키도 가린다", async () => {
    respond({ ...success, page: { ...success.page, content: [{ [APPKEY]: "값" }] } });

    const result = await new CloudTrailClient(UAK_ID, UAK_SECRET, APPKEY).searchEvents(request);

    expect(result.page.content).toEqual([{ "<appkey>": "값" }]);
  });

  it("서버 메시지에 섞인 앱키와 UAK 를 가린다", async () => {
    respond(failure(12345, `invalid ${APPKEY} ${UAK_ID} ${UAK_SECRET} at ${REAL_URL}`));

    expectNoSecrets((await errorOf()).message);
  });

  it.each([
    ["timeout", new TimeoutError(new Request(REAL_URL, { method: "POST" }))],
    ["연결 실패", new NetworkError(new Request(REAL_URL, { method: "POST" }), { cause: new Error(`connect failed ${REAL_URL}`) })],
    ["그 밖의 오류", new Error(`boom ${APPKEY} ${UAK_SECRET}`)],
  ])("%s 메시지에 앱키가 든 URL 을 싣지 않는다", async (_name, thrown) => {
    reject(thrown);

    const error = await errorOf();

    expect(error.exitCode).toBe(EXIT_API_ERROR);
    expectNoSecrets(error.message);
  });
});
