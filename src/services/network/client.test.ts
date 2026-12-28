import { beforeEach, describe, expect, it, vi } from "vitest";
import ky, { HTTPError } from "ky";
import { NetworkClient } from "./client.js";
import { EXIT_API_ERROR, EXIT_AUTH_ERROR } from "../../utils/exit-codes.js";

vi.mock("ky", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ky")>();
  return { ...actual, default: { ...actual.default, get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } };
});

const endpoint = "https://kr1-api-network-infrastructure.nhncloudservice.com/v2.0";
const rule = {
  id: "rule-1", security_group_id: "group-1", direction: "ingress", ethertype: "IPv4",
  protocol: null, port_range_min: null, port_range_max: null, remote_ip_prefix: null,
  remote_group_id: null, description: null, tenant_id: "tenant-1",
};
const group = { id: "group-1", name: "default", description: "", tenant_id: "tenant-1", security_group_rules: [rule] };
const port = {
  id: "port-1", name: "", status: "ACTIVE", device_owner: "compute:az", device_id: "server-1",
  network_id: "network-1", fixed_ips: [{ subnet_id: "subnet-1", ip_address: "192.0.2.1" }],
  security_groups: ["group-1"],
};

function reply(value: unknown): void {
  vi.mocked(ky.get).mockReturnValue({ json: async () => value } as never);
}

describe("NetworkClient 보안그룹 조회", () => {
  beforeEach(() => vi.clearAllMocks());

  it("다섯 요청 모두 버전이 중복되지 않은 URL과 올바른 응답 키를 쓴다", async () => {
    const client = new NetworkClient("token", endpoint);
    const cases = [
      { invoke: () => client.listSecurityGroups(), path: "/security-groups", body: { security_groups: [group] } },
      { invoke: () => client.getSecurityGroup("group-1"), path: "/security-groups/group-1", body: { security_group: group } },
      { invoke: () => client.listSecurityGroupRules("group-1"), path: "/security-group-rules", body: { security_group_rules: [rule] } },
      { invoke: () => client.getSecurityGroupRule("rule-1"), path: "/security-group-rules/rule-1", body: { security_group_rule: rule } },
      { invoke: () => client.listSecurityGroupPorts("group-1"), path: "/security-group-ports", body: { security_group_ports: [port] } },
    ];
    for (const testCase of cases) {
      reply(testCase.body);
      await testCase.invoke();
      expect(ky.get).toHaveBeenLastCalledWith(endpoint + testCase.path, expect.objectContaining({
        headers: { "X-Auth-Token": "token" }, retry: 0,
      }));
      expect(vi.mocked(ky.get).mock.lastCall?.[0]).not.toContain("/v2.0/v2.0");
    }
    expect(vi.mocked(ky.get).mock.calls[2]?.[1]).toMatchObject({ searchParams: { security_group_id: "group-1" } });
    expect(vi.mocked(ky.get).mock.calls[4]?.[1]).toMatchObject({ searchParams: { security_group_id: "group-1" } });
    expect(vi.mocked(ky.get).mock.calls[2]?.[1]).not.toHaveProperty("searchParams.limit");
  });

  it("nullable 규칙 필드는 통과시키고 잘못된 필드는 거부한다", async () => {
    const client = new NetworkClient("token", endpoint);
    reply({ security_group_rules: [rule] });
    await expect(client.listSecurityGroupRules("group-1")).resolves.toEqual([rule]);
    reply({ security_group_rules: [{ ...rule, protocol: 6 }] });
    await expect(client.listSecurityGroupRules("group-1")).rejects.toMatchObject({ exitCode: EXIT_API_ERROR });
    reply({ security_group_ports: [{ ...port, security_groups: [3] }] });
    await expect(client.listSecurityGroupPorts("group-1")).rejects.toMatchObject({ exitCode: EXIT_API_ERROR });
  });

  it("HTTP 403과 500을 각 종료 코드로 변환한다", async () => {
    const client = new NetworkClient("token", endpoint);
    for (const [status, exitCode] of [[403, EXIT_AUTH_ERROR], [500, EXIT_API_ERROR]]) {
      const response = new Response(null, { status });
      const error = new HTTPError(response, new Request(endpoint + "/security-groups"), {} as never);
      vi.mocked(ky.get).mockReturnValue({ json: async () => { throw error; } } as never);
      await expect(client.listSecurityGroups()).rejects.toMatchObject({ exitCode });
    }
  });

  it("공공망 endpoint를 그대로 사용한다", async () => {
    const govEndpoint = "https://kr1-api-network-infrastructure.gov-nhncloudservice.com/v2.0";
    reply({ security_groups: [] });
    await new NetworkClient("token", govEndpoint).listSecurityGroups();
    expect(ky.get).toHaveBeenCalledWith(govEndpoint + "/security-groups", expect.any(Object));
  });
});

describe("NetworkClient 보안그룹 쓰기", () => {
  const client = new NetworkClient("token", endpoint);
  const headers = { "X-Auth-Token": "token" };

  beforeEach(() => vi.clearAllMocks());

  function replyWrite(method: "post" | "put", value: unknown): void {
    vi.mocked(ky[method]).mockReturnValue({ json: async () => value } as never);
  }

  it("보안그룹 생성은 undefined 키를 뺀 본문을 POST 한다", async () => {
    replyWrite("post", { security_group: group });
    await expect(client.createSecurityGroup({ name: "web", description: undefined })).resolves.toEqual(group);
    expect(ky.post).toHaveBeenCalledWith(`${endpoint}/security-groups`, expect.objectContaining({ headers, retry: 0 }));
    expect(vi.mocked(ky.post).mock.calls[0]?.[1]?.json).toStrictEqual({ security_group: { name: "web" } });
  });

  it("보안그룹 수정은 id를 인코딩해 PUT 하고 undefined 키를 뺀다", async () => {
    replyWrite("put", { security_group: group });
    await client.updateSecurityGroup("group/1", { name: undefined, description: "d" });
    expect(ky.put).toHaveBeenCalledWith(`${endpoint}/security-groups/group%2F1`, expect.objectContaining({ headers, retry: 0 }));
    expect(vi.mocked(ky.put).mock.calls[0]?.[1]?.json).toStrictEqual({ security_group: { description: "d" } });
  });

  it("보안그룹과 규칙 삭제는 무본문 DELETE 를 보낸다", async () => {
    vi.mocked(ky.delete).mockResolvedValue({} as never);
    await client.deleteSecurityGroup("group-1");
    await client.deleteSecurityGroupRule("rule-1");
    expect(ky.delete).toHaveBeenNthCalledWith(1, `${endpoint}/security-groups/group-1`, expect.objectContaining({ headers, retry: 0 }));
    expect(ky.delete).toHaveBeenNthCalledWith(2, `${endpoint}/security-group-rules/rule-1`, expect.objectContaining({ headers, retry: 0 }));
  });

  it("규칙 생성은 ethertype IPv4 를 넣고 undefined 선택 필드를 뺀다", async () => {
    replyWrite("post", { security_group_rule: rule });
    await expect(client.createSecurityGroupRule({
      security_group_id: "group-1", direction: "ingress", protocol: "tcp",
      port_range_min: 22, port_range_max: 22, remote_ip_prefix: undefined, remote_group_id: undefined, description: undefined,
    })).resolves.toEqual(rule);
    expect(ky.post).toHaveBeenCalledWith(`${endpoint}/security-group-rules`, expect.objectContaining({ headers, retry: 0 }));
    expect(vi.mocked(ky.post).mock.calls[0]?.[1]?.json).toStrictEqual({
      security_group_rule: {
        security_group_id: "group-1", direction: "ingress", protocol: "tcp",
        port_range_min: 22, port_range_max: 22, ethertype: "IPv4",
      },
    });
  });

  it("규칙 생성 400 거부는 서버 응답을 담은 오류가 된다", async () => {
    const body = JSON.stringify({ NeutronError: { message: "Must also specify protocol if port range is given.", type: "x", detail: "" } });
    const error = new HTTPError(new Response(body, { status: 400 }), new Request(`${endpoint}/security-group-rules`), {} as never);
    error.data = body; // ky 2 는 던지기 전에 본문을 data 에 담는다.
    vi.mocked(ky.post).mockReturnValue({ json: async () => { throw error; } } as never);
    await expect(client.createSecurityGroupRule({ security_group_id: "group-1", direction: "ingress", port_range_min: 22 }))
      .rejects.toMatchObject({
        exitCode: EXIT_API_ERROR,
        message: expect.stringContaining("서버 응답: Must also specify protocol if port range is given."),
      });
  });

  it("응답 형식이 잘못되면 API 오류로 바꾼다", async () => {
    replyWrite("post", { security_group: { id: 1 } });
    await expect(client.createSecurityGroup({ name: "web" })).rejects.toMatchObject({ exitCode: EXIT_API_ERROR });
  });

  it("원격 그룹 조회는 remote_group_id 만 searchParams 에 담는다", async () => {
    reply({ security_group_rules: [rule] });
    await expect(client.listSecurityGroupRulesByRemoteGroup("group-2")).resolves.toEqual([rule]);
    expect(ky.get).toHaveBeenCalledWith(`${endpoint}/security-group-rules`, expect.objectContaining({
      headers, retry: 0, searchParams: { remote_group_id: "group-2" },
    }));
    expect(vi.mocked(ky.get).mock.calls[0]?.[1]?.searchParams).toStrictEqual({ remote_group_id: "group-2" });
  });
});

describe("NetworkClient NAT Gateway·라우팅 테이블·포트 조회", () => {
  const client = new NetworkClient("token", endpoint);
  const headers = { "X-Auth-Token": "token" };
  const natGateway = { id: "nat-1", name: "nat", status: "ACTIVE", floating_ip: "203.0.113.10" };
  const tableBase = { id: "rt-1", name: "default", default_table: true, distributed: true };
  const summary = { ...tableBase, vpcs: [{ id: "vpc-1", name: "main" }], subnets: [] };
  const detail = {
    ...tableBase, vpcs: ["vpc-1"], subnets: ["subnet-1"],
    routes: [{ id: "route-1", cidr: "192.168.0.0/24", mask: 24, gateway: "local" }],
  };

  beforeEach(() => vi.clearAllMocks());

  it("조회 경로와 응답 키를 쓰고 목록만 detail=true 를 보낸다", async () => {
    const cases = [
      { invoke: () => client.listPorts(), path: "/ports", body: { ports: [{ id: "port-1" }] } },
      { invoke: () => client.listNatGateways(), path: "/natgateways", body: { natgateways: [natGateway] } },
      { invoke: () => client.getNatGateway("nat/1"), path: "/natgateways/nat%2F1", body: { natgateway: natGateway } },
      { invoke: () => client.listRoutingTables(), path: "/routingtables", body: { routingtables: [summary] } },
      { invoke: () => client.getRoutingTable("rt/1"), path: "/routingtables/rt%2F1", body: { routingtable: detail } },
      { invoke: () => client.listRelatedGateways("rt-1"), path: "/routingtables/rt-1/related_gateways",
        body: { gateways: [{ id: "gw-1", type: "goblin:natgateway", name: "nat" }] } },
    ];
    for (const testCase of cases) {
      reply(testCase.body);
      await testCase.invoke();
      expect(ky.get).toHaveBeenLastCalledWith(endpoint + testCase.path, expect.objectContaining({ headers, retry: 0 }));
    }
    const searchParams = vi.mocked(ky.get).mock.calls.map((call) => call[1]?.searchParams);
    expect(searchParams).toEqual([undefined, undefined, undefined, { detail: "true" }, undefined, undefined]);
  });

  it("표에 쓰지 않는 필드가 없거나 null 이어도 NAT Gateway 를 받는다", async () => {
    const building = { id: "nat-2", name: "", status: "BUILD", port_id: null, floating_ip: null };
    reply({ natgateways: [natGateway, building] });
    await expect(client.listNatGateways()).resolves.toEqual([natGateway, building]);
  });

  it("상세의 vpcs·subnets 는 ID 배열, 목록은 객체 배열만 받는다", async () => {
    reply({ routingtable: detail });
    await expect(client.getRoutingTable("rt-1")).resolves.toEqual(detail);
    reply({ routingtables: [{ ...summary, vpcs: ["vpc-1"] }] });
    await expect(client.listRoutingTables()).rejects.toMatchObject({ exitCode: EXIT_API_ERROR });
    reply({ routingtable: { ...detail, vpcs: [{ id: "vpc-1", name: "main" }] } });
    await expect(client.getRoutingTable("rt-1")).rejects.toMatchObject({ exitCode: EXIT_API_ERROR });
  });

  it("인터넷 게이트웨이와 경로의 선택 필드가 없거나 null 이어도 받는다", async () => {
    const table = {
      ...detail, gateway_id: null, gateway_name: null,
      routes: [{ cidr: "0.0.0.0/0", gateway: "192.168.0.1", gateway_id: null, description: null }],
    };
    reply({ routingtable: table });
    await expect(client.getRoutingTable("rt-1")).resolves.toEqual(table);
  });

  it("필드 타입이 다르거나 배열이 없으면 API 오류다", async () => {
    const cases = [
      { body: { natgateways: [{ ...natGateway, floating_ip: 1 }] }, invoke: () => client.listNatGateways() },
      { body: { natgateway: [natGateway] }, invoke: () => client.getNatGateway("nat-1") },
      { body: { routingtables: [{ ...summary, default_table: "true" }] }, invoke: () => client.listRoutingTables() },
      { body: { routingtable: { ...detail, routes: [{ cidr: "0.0.0.0/0" }] } }, invoke: () => client.getRoutingTable("rt-1") },
      { body: { gateways: [{ name: "gw" }] }, invoke: () => client.listRelatedGateways("rt-1") },
      { body: {}, invoke: () => client.listPorts() },
    ];
    for (const testCase of cases) {
      reply(testCase.body);
      await expect(testCase.invoke()).rejects.toMatchObject({ exitCode: EXIT_API_ERROR });
    }
  });
});
