import { Command } from "commander";
import ky, { HTTPError } from "ky";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { NetworkClient } from "../../services/network/client.js";
import { EXIT_API_ERROR } from "../../utils/exit-codes.js";
import { resolveNetworkClient } from "./helpers.js";
import { routingTableCommand } from "./routing-table.js";

vi.mock("ky", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ky")>();
  return { ...actual, default: { ...actual.default, get: vi.fn() } };
});
vi.mock("./helpers.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./helpers.js")>();
  return { ...actual, resolveNetworkClient: vi.fn() };
});
vi.mock("../../utils/spinner.js", () => ({ startSpinner: vi.fn(), stopSpinner: vi.fn() }));

const base = { id: "rt-1", name: "main-table", default_table: true, distributed: false, state: "available" };
const summary = {
  ...base, gateway_id: "igw-1", gateway_name: "internet",
  vpcs: [{ id: "vpc-1", name: "main-vpc" }], subnets: [{ id: "subnet-1", name: "app" }, { id: "subnet-2" }],
};
const detail = {
  ...base, vpcs: ["vpc-1"], subnets: ["subnet-1"],
  routes: [
    { cidr: "192.168.0.0/24", mask: 24, gateway: "local" },
    { cidr: "0.0.0.0/0", mask: 0, gateway: "192.168.0.7", gateway_id: "gw-9", description: "outbound" },
  ],
};
const gateways = [
  { id: "gw-1", type: "goblin:natgateway", name: "my-nat" },
  { id: "gw-2", type: "goblin:peering", name: "my-peering" },
  { id: "gw-3", type: "goblin:asterisk", name: "hub-1" },
  { id: "gw-4", type: "goblin:transition", name: "transit-1" },
  { id: "gw-5", type: "goblin:newkind", name: "unknown-kind" },
];

function httpError(status: number): unknown {
  return new HTTPError(new Response(null, { status }), new Request("https://example.com"), {} as never);
}

/** URL 에 따라 응답한다. `related` 가 Error 면 게이트웨이 조회만 실패한다. */
function replyByUrl(related: unknown = { gateways }): void {
  vi.mocked(ky.get).mockImplementation(((url: string) => ({
    json: async () => {
      if (url.endsWith("/related_gateways")) {
        if (related instanceof Error) throw related;
        return related;
      }
      return url.endsWith("/routingtables") ? { routingtables: [summary] } : { routingtable: detail };
    },
  })) as never);
}

async function run(...args: string[]): Promise<void> {
  await new Command("nhncloud").exitOverride().option("--json").option("--quiet")
    .addCommand(routingTableCommand).parseAsync(["node", "nhncloud", ...args]);
}

describe("network routing-table 명령", () => {
  let stdout: MockInstance;
  let stderr: MockInstance;
  const written = (spy: MockInstance = stdout): string => spy.mock.calls.map((call) => String(call[0])).join("");

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(resolveNetworkClient).mockResolvedValue({
      client: new NetworkClient("token", "https://example.com/v2.0"), profileName: "default",
    });
    stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  });
  afterEach(() => {
    stdout.mockRestore();
    stderr.mockRestore();
  });

  it("목록은 라우팅 방식, 인터넷 게이트웨이, VPC 와 서브넷 이름을 보이고 이름이 없으면 ID 를 쓴다", async () => {
    replyByUrl();
    await run("routing-table", "list");
    for (const text of ["default_table", "routing_type", "centralized", "internet", "main-vpc", "app,subnet-2"]) {
      expect(written()).toContain(text);
    }
  });

  it("상세는 경로와 게이트웨이 종류를 보이고 모르는 종류는 원문을 보인다", async () => {
    replyByUrl();
    await run("routing-table", "get", "rt-1");
    for (const text of ["routes", "local", "gw-9", "outbound", "related_gateways", "NAT Gateway", "my-nat",
      "Peering", "Transit Hub Attachment", "Transit Gateway", "goblin:newkind", "vpc-1", "subnet-1"]) {
      expect(written()).toContain(text);
    }
    expect(written()).not.toContain("goblin:natgateway");
    // 경로의 gateway_id 를 게이트웨이 이름과 짝짓지 않는다.
    expect(written().split("\n").find((line) => line.includes("gw-9"))).not.toContain("my-");
    expect(written(stderr)).toBe("");
  });

  it("--json 상세는 routingtable 필드에 related_gateways 를 더한다", async () => {
    replyByUrl();
    await run("--json", "routing-table", "get", "rt-1");
    expect(JSON.parse(written())).toEqual({ ...detail, related_gateways: gateways });
  });

  it("게이트웨이 조회가 실패해도 상세를 내고 stderr 로 알리며 JSON 은 null 이다", async () => {
    replyByUrl(httpError(500) as Error);
    await run("--json", "routing-table", "get", "rt-1");
    expect(JSON.parse(written())).toEqual({ ...detail, related_gateways: null });
    expect(written(stderr)).toContain("게이트웨이를 조회하지 못했습니다");

    stdout.mockClear();
    await run("routing-table", "get", "rt-1");
    expect(written()).toContain("local");
    expect(written()).toContain("조회 실패");
    expect(written()).not.toContain("결과 없음");
  });

  it("--quiet 는 ID 만 내고 게이트웨이를 조회하지 않는다", async () => {
    replyByUrl();
    await run("--quiet", "routing-table", "get", "rt-1");
    expect(written()).toBe("rt-1\n");
    expect(ky.get).toHaveBeenCalledTimes(1);

    stdout.mockClear();
    await run("--quiet", "routing-table", "list");
    expect(written()).toBe("rt-1\n");
  });

  it("없는 ID 는 API 오류이고 게이트웨이를 조회하지 않는다", async () => {
    const error = httpError(404);
    vi.mocked(ky.get).mockReturnValue({ json: async () => { throw error; } } as never);
    await expect(run("routing-table", "get", "missing")).rejects.toMatchObject({ exitCode: EXIT_API_ERROR });
    expect(ky.get).toHaveBeenCalledTimes(1);
  });
});
