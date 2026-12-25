import { beforeEach, describe, expect, it, vi } from "vitest";
import ky, { HTTPError } from "ky";
import { InstanceClient } from "./client.js";
import { EXIT_API_ERROR, EXIT_AUTH_ERROR } from "../../utils/exit-codes.js";

vi.mock("ky", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ky")>();
  return { ...actual, default: { ...actual.default, get: vi.fn(), post: vi.fn() } };
});

const compute = "https://kr1-api-instance-infrastructure.nhncloudservice.com/v2/tenant";
const image = "https://kr1-api-image-infrastructure.nhncloudservice.com";

describe("InstanceClient 보안그룹 연결", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ky.post).mockResolvedValue({} as never);
  });

  it.each(["addSecurityGroup", "removeSecurityGroup"] as const)("%s 는 server action 으로 보안그룹 이름을 보낸다", async (method) => {
    const client = new InstanceClient("token", compute, image);
    await client[method]("server 1", "web-sg");
    expect(ky.post).toHaveBeenCalledTimes(1);
    expect(ky.post).toHaveBeenCalledWith(`${compute}/servers/server%201/action`, expect.objectContaining({
      headers: { "X-Auth-Token": "token" },
      json: { [method]: { name: "web-sg" } },
      retry: 0,
    }));
  });
});

const item = {
  instance_uuid: "instance-1",
  request_id: "req-00000000-0000-4000-8000-000000000001",
  action: "reboot",
  start_time: "2026-12-20T13:11:17.000000",
  user_id: "user-1",
  project_id: "project-1",
  message: null,
};

function respond(body: unknown): void {
  vi.mocked(ky.get).mockReturnValue({ json: () => Promise.resolve(body) } as never);
}

function fail(status: number, body: unknown): void {
  const error = new HTTPError(new Response(null, { status }), new Request(compute), {} as never);
  error.data = body;
  vi.mocked(ky.get).mockReturnValue({ json: () => Promise.reject(error) } as never);
}

describe("InstanceClient 작업 이력", () => {
  const client = new InstanceClient("token", compute, image);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("X-Auth-Token 으로 조회해 응답 배열을 그대로 반환한다", async () => {
    const items = [
      item,
      { ...item, action: "live-migration", user_id: null, project_id: null, message: "Error", extra: 1 },
    ];
    respond({ instanceActions: items });

    await expect(client.listActions("instance 1")).resolves.toEqual(items);

    expect(ky.get).toHaveBeenCalledTimes(1);
    expect(ky.get).toHaveBeenCalledWith(`${compute}/servers/instance%201/os-instance-actions`, expect.objectContaining({
      headers: { "X-Auth-Token": "token" },
      retry: 0,
    }));
  });

  it("빈 배열을 허용한다", async () => {
    respond({ instanceActions: [] });

    await expect(client.listActions("instance-1")).resolves.toEqual([]);
  });

  const invalidBodies: [string, unknown][] = [
    ["배열이 없음", {}],
    ["항목이 객체가 아님", { instanceActions: [null] }],
    ...["instance_uuid", "request_id", "action", "start_time"].map(
      (key): [string, unknown] => [`${key} 가 null`, { instanceActions: [{ ...item, [key]: null }] }],
    ),
    ...["user_id", "project_id", "message"].map(
      (key): [string, unknown] => [`${key} 가 숫자`, { instanceActions: [{ ...item, [key]: 1 }] }],
    ),
  ];

  it.each(invalidBodies)("응답 형식이 다르면 거부한다: %s", async (_label, body) => {
    respond(body);

    await expect(client.listActions("instance-1")).rejects.toMatchObject({
      exitCode: EXIT_API_ERROR,
      message: expect.stringContaining("응답 형식"),
    });
  });

  it.each([
    ["파싱된 본문", { itemNotFound: { message: "Instance instance-1 could not be found.", code: 404 } }],
    ["문자열 본문", '{"itemNotFound":{"code":404}}'],
  ])("itemNotFound 404 는 인스턴스를 찾지 못했다고 알린다 (%s)", async (_label, body) => {
    fail(404, body);

    await expect(client.listActions("instance-1")).rejects.toMatchObject({
      exitCode: EXIT_API_ERROR,
      message: "인스턴스를 찾지 못했습니다: instance-1",
    });
  });

  it("itemNotFound 가 아닌 404 는 인스턴스가 없다고 단정하지 않는다", async () => {
    fail(404, { code: "404", message: "Not Found" });

    await expect(client.listActions("instance-1")).rejects.toMatchObject({
      exitCode: EXIT_API_ERROR,
      message: expect.stringContaining("API 호출 실패 (404)"),
    });
  });

  it("401 은 인증 오류다", async () => {
    fail(401, undefined);

    await expect(client.listActions("instance-1")).rejects.toMatchObject({ exitCode: EXIT_AUTH_ERROR });
  });
});
