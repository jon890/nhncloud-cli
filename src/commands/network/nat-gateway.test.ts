import { Command } from "commander";
import ky, { HTTPError } from "ky";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { NetworkClient } from "../../services/network/client.js";
import { EXIT_API_ERROR, EXIT_PARAM_ERROR } from "../../utils/exit-codes.js";
import { resolveNetworkClient } from "./helpers.js";
import { natGatewayCommand } from "./nat-gateway.js";

vi.mock("ky", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ky")>();
  return { ...actual, default: { ...actual.default, get: vi.fn() } };
});
vi.mock("./helpers.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./helpers.js")>();
  return { ...actual, resolveNetworkClient: vi.fn() };
});
vi.mock("../../utils/spinner.js", () => ({ startSpinner: vi.fn(), stopSpinner: vi.fn() }));

const gateway = {
  id: "nat-1", name: "nat\u001b[31m", status: "ACTIVE", description: "외부 연결", vpc_id: "vpc-1",
  subnet_id: "subnet-1", port_id: "port-1", floatingips_id: "fip-1", floating_ip: "203.0.113.10",
  fixed_ip: "192.168.0.5", create_time: "2025-02-24 06:20:36", tenant_id: "tenant-1", project_id: "tenant-1",
};

function reply(value: unknown): void {
  vi.mocked(ky.get).mockReturnValue({ json: async () => value } as never);
}

async function run(...args: string[]): Promise<void> {
  await new Command("nhncloud").exitOverride().option("--json").option("--quiet")
    .addCommand(natGatewayCommand).parseAsync(["node", "nhncloud", ...args]);
}

describe("network nat-gateway 명령", () => {
  let stdout: MockInstance;
  const written = (): string => stdout.mock.calls.map((call) => String(call[0])).join("");

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(resolveNetworkClient).mockResolvedValue({
      client: new NetworkClient("token", "https://example.com/v2.0"), profileName: "default",
    });
    stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  });
  afterEach(() => stdout.mockRestore());

  it("목록은 정한 칸을 보이고 서버 문자열의 제어 문자를 치환한다", async () => {
    reply({ natgateways: [gateway] });
    await run("nat-gateway", "list", "--region", "kr1", "--profile", "test");
    expect(resolveNetworkClient).toHaveBeenCalledWith(expect.objectContaining({ region: "kr1", profile: "test" }));
    for (const text of ["id", "name", "status", "floating_ip", "fixed_ip", "vpc_id", "203.0.113.10", "nat?[31m"]) {
      expect(written()).toContain(text);
    }
    expect(written()).not.toContain("nat\u001b");
    expect(written()).not.toContain("subnet_id");
  });

  it("상세는 서브넷·포트·생성 시각·설명까지 보인다", async () => {
    reply({ natgateway: gateway });
    await run("nat-gateway", "get", "nat-1");
    for (const text of ["subnet-1", "port-1", "fip-1", "2025-02-24 06:20:36", "외부 연결"]) {
      expect(written()).toContain(text);
    }
  });

  it("--json 은 응답을 그대로, --quiet 는 ID 만 낸다", async () => {
    reply({ natgateways: [gateway] });
    await run("--json", "nat-gateway", "list");
    expect(JSON.parse(written())).toEqual([gateway]);

    stdout.mockClear();
    await run("--quiet", "nat-gateway", "list");
    expect(written()).toBe("nat-1\n");

    stdout.mockClear();
    reply({ natgateway: gateway });
    await run("--quiet", "nat-gateway", "get", "nat-1");
    expect(written()).toBe("nat-1\n");
  });

  it("없는 ID 는 보안 규칙 get 처럼 API 오류로 끝난다", async () => {
    const error = new HTTPError(new Response(null, { status: 404 }), new Request("https://example.com"), {} as never);
    vi.mocked(ky.get).mockReturnValue({ json: async () => { throw error; } } as never);
    await expect(run("nat-gateway", "get", "missing")).rejects.toMatchObject({
      exitCode: EXIT_API_ERROR, message: expect.stringContaining("404"),
    });
    expect(written()).toBe("");
  });

  it("빈 ID 는 요청 전에 입력 오류다", async () => {
    await expect(run("nat-gateway", "get", " ")).rejects.toMatchObject({ exitCode: EXIT_PARAM_ERROR });
    expect(ky.get).not.toHaveBeenCalled();
  });
});
