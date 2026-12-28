import { Command } from "commander";
import ky, { HTTPError } from "ky";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { NetworkClient } from "../../services/network/client.js";
import { resolveNetworkClient } from "../network/helpers.js";
import { listCommand } from "./list.js";

vi.mock("ky", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ky")>();
  return { ...actual, default: { ...actual.default, get: vi.fn() } };
});
vi.mock("../network/helpers.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../network/helpers.js")>();
  return { ...actual, resolveNetworkClient: vi.fn() };
});
vi.mock("../../utils/spinner.js", () => ({ startSpinner: vi.fn(), stopSpinner: vi.fn() }));

function fip(n: number, portId: string | null): Record<string, unknown> {
  return {
    id: `fip-${n}`, floating_ip_address: `203.0.113.${n}`, status: portId === null ? "DOWN" : "ACTIVE",
    floating_network_id: "network-1", port_id: portId, fixed_ip_address: portId === null ? null : `192.168.0.${n}`,
  };
}

const ports = [
  { id: "port-vm", device_owner: "compute:az-a" },
  { id: "port-lb", device_owner: "neutron:LOADBALANCERV2" },
  { id: "port-nat", device_owner: "goblin:natgateway" },
  { id: "port-etc", device_owner: "network:other" },
];
const fips = [fip(1, "port-vm"), fip(2, "port-lb"), fip(3, "port-nat"), fip(4, "port-etc"), fip(5, null)];

/** `portReply` 가 Error 면 포트 조회만 실패한다. */
function replyByUrl(floatingips: unknown[], portReply: unknown = { ports }): void {
  vi.mocked(ky.get).mockImplementation(((url: string) => ({
    json: async () => {
      if (!url.endsWith("/ports")) return { floatingips };
      if (portReply instanceof Error) throw portReply;
      return portReply;
    },
  })) as never);
}

function requestedPaths(): string[] {
  return vi.mocked(ky.get).mock.calls.map((call) => String(call[0]).replace("https://example.com/v2.0", ""));
}

async function run(...args: string[]): Promise<void> {
  await new Command("nhncloud").exitOverride().option("--json").option("--quiet")
    .addCommand(listCommand).parseAsync(["node", "nhncloud", ...args]);
}

describe("floatingip list 명령", () => {
  let stdout: MockInstance;
  let stderr: MockInstance;
  const written = (spy: MockInstance = stdout): string => spy.mock.calls.map((call) => String(call[0])).join("");
  const rowOf = (id: string): string[] =>
    (written().split("\n").find((line) => line.includes(id)) ?? "")
      // eslint-disable-next-line no-control-regex
      .replace(/\u001b\[[0-9;]*m/g, "").split("│").map((value) => value.trim()).filter(Boolean);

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

  it("끝 칸에 연결된 자원의 종류를 보이고 포트는 한 번만 조회한다", async () => {
    replyByUrl(fips);
    await run("list");
    expect(rowOf("fip-1")).toEqual(["fip-1", "203.0.113.1", "ACTIVE", "port-vm", "192.168.0.1", "instance"]);
    expect(rowOf("fip-2").at(-1)).toBe("load-balancer");
    expect(rowOf("fip-3").at(-1)).toBe("nat-gateway");
    expect(rowOf("fip-4").at(-1)).toBe("network:other");
    expect(rowOf("fip-5").at(-1)).toBe("-");
    expect(requestedPaths()).toEqual(["/floatingips", "/ports"]);
    expect(written(stderr)).toBe("");
  });

  it("--json 은 기존 항목에 device_owner 를 더하고 미연결은 null 이다", async () => {
    replyByUrl(fips);
    await run("--json", "list");
    const owners = ["compute:az-a", "neutron:LOADBALANCERV2", "goblin:natgateway", "network:other", null];
    expect(JSON.parse(written())).toEqual(fips.map((item, i) => ({ ...item, device_owner: owners[i] })));
  });

  it("연결된 공인 IP 가 없으면 포트를 조회하지 않는다", async () => {
    replyByUrl([fip(5, null)]);
    await run("list");
    expect(requestedPaths()).toEqual(["/floatingips"]);
    expect(rowOf("fip-5").at(-1)).toBe("-");
  });

  it("--quiet 는 ID 만 내고 포트를 조회하지 않는다", async () => {
    replyByUrl(fips);
    await run("--quiet", "list");
    expect(written()).toBe("fip-1\nfip-2\nfip-3\nfip-4\nfip-5\n");
    expect(requestedPaths()).toEqual(["/floatingips"]);
    expect(written(stderr)).toBe("");
  });

  it("--json 과 --quiet 를 함께 주면 JSON 이므로 포트를 조회한다", async () => {
    replyByUrl([fip(3, "port-nat")]);
    await run("--json", "--quiet", "list");
    expect(JSON.parse(written())).toEqual([{ ...fip(3, "port-nat"), device_owner: "goblin:natgateway" }]);
  });

  it("포트 조회가 실패해도 목록을 내고 연결된 IP 는 unknown 이다", async () => {
    const error = new HTTPError(new Response(null, { status: 403 }), new Request("https://example.com"), {} as never);
    replyByUrl(fips, error);
    await run("list");
    expect(rowOf("fip-1").at(-1)).toBe("unknown");
    expect(rowOf("fip-5").at(-1)).toBe("-");
    expect(written(stderr)).toContain("포트를 조회하지 못해");

    stdout.mockClear();
    await run("--json", "list");
    expect(JSON.parse(written()).map((item: { device_owner: unknown }) => item.device_owner))
      .toEqual([null, null, null, null, null]);
  });

  it("포트를 찾지 못하거나 device_owner 가 비면 unknown 으로 내고 개수를 알린다", async () => {
    replyByUrl([fip(1, "port-vm"), fip(6, "port-gone"), fip(7, "port-empty")],
      { ports: [ports[0], { id: "port-empty", device_owner: "" }] });
    await run("list");
    expect(rowOf("fip-1").at(-1)).toBe("instance");
    expect(rowOf("fip-6").at(-1)).toBe("unknown");
    expect(rowOf("fip-7").at(-1)).toBe("unknown");
    expect(written(stderr)).toContain("2개");
  });
});
