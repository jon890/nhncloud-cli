/**
 * VPC 요약 — `GET /v2.0/vpcs` (NHN VPC). 보장 필드는 실측·docs 예제 기준.
 * `router:external` 은 콜론 포함 키라 따옴표로 선언하고 대괄호로 접근한다.
 * 실측 확정 (2026-06-11): id·name·state·cidrv4·router:external 모두 항상 존재.
 * instance create --network 가 받는 uuid 는 VPC id 임을 실측으로 확정
 * (instance addresses 키가 VPC name 과 일치).
 */
export interface Vpc {
  id: string;
  name: string;
  /** VPC IPv4 CIDR (예: 192.168.0.0/16) */
  cidrv4: string;
  /** 상태 (예: AVAILABLE) */
  state: string;
  /** 외부 라우터 연결 여부 (콜론 포함 키) */
  "router:external": boolean;
}

/**
 * 서브넷 요약 — `GET /v2.0/vpcsubnets` (NHN VPC).
 * 실측 확정 (2026-06-11): gateway·available_ip_count 모두 항상 존재.
 */
export interface VpcSubnet {
  id: string;
  /** 서브넷 CIDR (예: 192.168.0.0/24) */
  cidr: string;
  /** 소속 VPC id */
  vpc_id: string;
  /** 게이트웨이 IP */
  gateway: string;
  /** 사용 가능한 IP 수 */
  available_ip_count: number;
}

export interface SecurityGroupRule {
  id: string;
  security_group_id: string;
  direction: string;
  ethertype: string;
  protocol: string | null;
  port_range_min: number | null;
  port_range_max: number | null;
  remote_ip_prefix: string | null;
  remote_group_id: string | null;
  description: string | null;
  tenant_id: string;
}

export interface SecurityGroup {
  id: string;
  name: string;
  description: string;
  tenant_id: string;
  security_group_rules: SecurityGroupRule[];
}

export interface SecurityGroupPort {
  id: string;
  name: string;
  status: string;
  device_owner: string;
  device_id: string;
  network_id: string;
  fixed_ips: { subnet_id: string; ip_address: string }[];
  security_groups: string[];
}

/**
 * Floating IP 요약 — `GET /v2.0/floatingips` (NHN VPC).
 * status: ACTIVE(연결됨) / DOWN(미연결) / ERROR.
 * port_id·fixed_ip_address 는 미연결 시 null.
 * label 은 응답에서 누락될 수 있어 optional.
 */
export interface FloatingIp {
  id: string;
  floating_ip_address: string;
  status: string;
  /** 연결된 port id (미연결이면 null) */
  port_id: string | null;
  /** 연결 port 의 사설 IP (미연결이면 null) */
  fixed_ip_address: string | null;
  floating_network_id: string;
  label?: string;
}

/** 공인 IP 가 붙은 자원의 종류를 아는 데 쓰는 포트 요약 — `GET /v2.0/ports`. */
export interface NetworkPort {
  id: string;
  /** 포트를 쓰는 자원의 종류 (예: compute:<az>, neutron:LOADBALANCERV2, goblin:natgateway) */
  device_owner?: string | null;
}

/**
 * NAT Gateway — `GET /v2.0/natgateways`.
 * id·name·status 밖의 필드는 비어 있어도 조회가 실패하지 않게 optional 로 둔다
 * (ACTIVE 가 아닌 상태의 응답은 확인하지 못했다).
 */
export interface NatGateway {
  id: string;
  name: string;
  status: string;
  description?: string | null;
  vpc_id?: string | null;
  subnet_id?: string | null;
  port_id?: string | null;
  floatingips_id?: string | null;
  floating_ip?: string | null;
  fixed_ip?: string | null;
  /** UTC (예: 2025-02-24 06:20:36) */
  create_time?: string | null;
  tenant_id?: string | null;
  project_id?: string | null;
}

/** 라우팅 테이블 목록과 상세가 함께 갖는 필드. */
interface RoutingTableBase {
  id: string;
  name: string;
  default_table: boolean;
  /** true 분산형, false 중앙 집중형 */
  distributed: boolean;
  state?: string | null;
  /** 인터넷 게이트웨이가 없으면 없거나 null */
  gateway_id?: string | null;
  gateway_name?: string | null;
  create_time?: string | null;
  tenant_id?: string | null;
}

export interface RoutingTableResourceRef {
  id: string;
  name?: string | null;
}

/** 목록(`GET /v2.0/routingtables?detail=true`)의 항목 — vpcs·subnets 가 객체 배열이다. */
export interface RoutingTableSummary extends RoutingTableBase {
  vpcs: RoutingTableResourceRef[];
  subnets: RoutingTableResourceRef[];
}

export interface Route {
  cidr: string;
  /** 로컬 경로는 `local` */
  gateway: string;
  id?: string | null;
  mask?: number | null;
  gateway_id?: string | null;
  description?: string | null;
  routingtable_id?: string | null;
  tenant_id?: string | null;
}

/** 상세(`GET /v2.0/routingtables/{id}`) — 목록과 달리 vpcs·subnets 가 ID 문자열 배열이다. */
export interface RoutingTableDetail extends RoutingTableBase {
  vpcs: string[];
  subnets: string[];
  routes: Route[];
}

/** `GET /v2.0/routingtables/{id}/related_gateways` 의 항목. */
export interface RelatedGateway {
  type: string;
  id?: string | null;
  name?: string | null;
}

/** Floating IP 발급 파라미터 — floating_network_id 만 필수. */
export interface CreateFloatingIpParams {
  floating_network_id: string;
}

/** 보안그룹 규칙 생성 요청 파라미터. ethertype 은 client 가 IPv4 로 고정한다. */
export interface CreateSecurityGroupRuleParams {
  security_group_id: string;
  direction: "ingress" | "egress";
  protocol?: string;
  port_range_min?: number;
  port_range_max?: number;
  remote_ip_prefix?: string;
  remote_group_id?: string;
  description?: string;
}
