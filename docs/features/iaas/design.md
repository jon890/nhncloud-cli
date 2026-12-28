# IaaS 리소스 설계

`nhncloud instance`, `network`, `volume`, `floatingip` 는 같은 Keystone 자격증명(profile 의 `iaas` 블록)과 region 으로 인스턴스, 네트워크, Block Storage, 공인 IP 를 관리한다.
네트워크에는 VPC, 서브넷, 보안그룹, NAT Gateway, 라우팅 테이블이 있다. NAT Gateway 와 라우팅 테이블은 조회만 한다.

토큰과 endpoint 는 서비스끼리 공유하되 서비스마다 다른 endpoint 를 쓴다([ADR-010](../../adr/010-iaas-keystone-token-auth.md), [ADR-013](../../adr/013-iaas-multi-service-endpoint.md)).
탐색은 목록에서 이름과 UUID 를 확인한 뒤 상세 조회나 쓰기로 진행한다.

[Load Balancer](../loadbalancer/design.md), [보안그룹](../security-group/design.md), [Private DNS](../privatedns/design.md)도 같은 토큰을 쓴다.
사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/iaas.md)에 있다.

## 인스턴스

일회성 CI 러너를 만들고 지우는 자동화가 주된 목적이다. OpenStack Nova v2 호환 API 를 쓴다.

- 생성은 비동기가 기본이고, `--wait` 를 주면 ACTIVE 와 주소 확인까지 기다린다.
- 삭제(`--yes` 로 바로 삭제), 전원 제어, resize 는 대상 확인을 먼저 한다.
- `flavors` 는 인스턴스 타입을 조회한다. `--detail`, `--min-disk`, `--min-ram` 으로 좁힌다.
- GPU 인스턴스도 같은 명령으로 만든다. GPU flavor id 를 `--flavor` 에 넘긴다. NHN 문서가 API 호환성을 명시하지는 않지만 같은 Nova v2 카탈로그를 쓴다.

### 생성의 부팅 방식과 응답

- `--boot-volume-size <GB>` 를 주면 `block_device_mapping_v2`(source image 를 destination volume 으로, `boot_index` 0, `delete_on_termination` true)로 만들고, 없으면 `imageRef` 만 넣은 로컬 디스크 부팅이다.
  GPU(g2) 같은 일부 flavor 는 로컬 디스크 부팅을 지원하지 않아 `imageRef` 만 보내면 `Missing Block Device Mapping attribute` 400 이다.
  항상 볼륨 부팅으로 하면 로컬 디스크 flavor 의 단순한 경로를 잃는다.
- `POST /servers` 응답은 `server.id` 만 보장한다. id 를 꺼낸 뒤 `GET /servers/{id}` 로 다시 읽어 출력한다.
  POST 응답을 list/get 용 타입 가드로 검증하면 항상 실패하고, 그대로 출력하면 이름, 상태, IP 가 빈다.

### user_data

- `--user-data <path>` 의 파일을 base64 로 인코딩해 `server.user_data` 에 넣는다.
- 인코딩과 한도 검사는 client 가 아니라 command 의 파라미터 검증에서 한 번만 해, 네트워크 호출 전에 실패시킨다.
- 65535바이트 한도는 base64 인코딩 **뒤** 문자열에 적용하고, 넘으면 종료 코드 3이다. 원본은 약 48KB 까지 들어간다.
  NHN Instance API 문서가 「base64 인코딩된 문자열 ... 65535 바이트까지 허용」 이라 적는다. 인코딩 전 기준으로 검사하면 API 가 거부할 요청을 통과시킨다.

### 작업 이력

노드가 갑자기 재시작됐을 때처럼, 인스턴스에 언제 어떤 작업(reboot, resize, stop 등)이 있었는지 확인하는 `instance actions` 다.
`GET /servers/{serverId}/os-instance-actions` 를 `X-Auth-Token` 만으로 호출한다.

이 API 는 NHN 공식 문서(Instance API v2, v2.1 가이드)에 없다. 아래는 2026-12-25 일반망에서 읽기 전용 호출로 확인한 값이다.
**공공망은 확인하지 않았다.**

- 응답은 HTTP 200 과 `{"instanceActions": [...]}` 다.
- 항목의 `instance_uuid`, `request_id`(`req-<uuid>`), `action`, `start_time` 은 문자열, `user_id` 와 `project_id` 는 문자열이나 `null`, `message` 는 `null` 이었다. `message` 는 문자열도 받는다.
- `start_time` 은 `2026-12-20T13:11:17.000000` 처럼 시간대가 없다. OpenStack Nova 와 같이 UTC 로 읽는다.
- 응답은 최근 순이었고, 110건도 한 번에 왔다. 다음 페이지 링크는 없었다.
- 본 작업 이름은 `create`, `start`, `stop`, `reboot`, `resize`, `confirmResize`, `evacuate` 다. 다른 값도 받아 그대로 보인다.
- 없는 인스턴스는 HTTP 404 와 `{"itemNotFound": {"message": "Instance <instance-id> could not be found.", "code": 404}}` 다.

작업 하나의 상세를 보는 명령(`instance action`)은 만들지 않는다.
2026-12-25 실측에서 `GET .../os-instance-actions/{request_id}` 는 있는 작업에도 HTTP 404 와 `{"code": "404", "message": "Not Found"}` 였고, v2.1 주소에서도 같았다.
NHN Cloud 가 이 API 를 열어 두지 않았다.

#### 대상 지정

- `<instance-id>` 와 `--name <instance-name>` 가운데 하나만 받는다. 둘 다 주거나 둘 다 없으면 요청 전에 종료 코드 3이다.
- `--name` 은 인스턴스 목록에서 정확히 같은 이름을 찾는다. 값이 UUID 모양이어도 이름으로만 본다.
  없으면 종료 코드 3이고, 같은 이름이 여럿이면 고르지 않고 후보 UUID 를 알리며 종료 코드 3이다.
- `itemNotFound` 404 는 종료 코드 1과 인스턴스를 찾지 못했다는 문구다.
  본문이 다른 404 는 API 경로 자체가 없는 경우일 수 있어, 인스턴스가 없다고 단정하지 않고 HTTP 오류로 알린다.

#### 출력

- 기본 출력은 최근 순이고 칸은 `action`, `start_time`(응답의 UTC 원문), `KST`, `request_id`, `user_id` 다. `null` 은 빈 칸이다.
- `--json` 은 응답의 `instanceActions` 배열을 순서와 필드 그대로 낸다.
- `--quiet` 는 `request_id` 만 최근 순으로 한 줄씩 낸다.
- 빈 목록은 성공이다.

NKS 가 한 작업의 `user_id` 는 작업을 요청한 사람이 아니라 대신 실행한 계정일 수 있다.

## 네트워크와 볼륨

서비스마다 경로 규칙이 다르다. 실측으로 확인한 값이다.

- image(Glance v2)와 network(NHN VPC) 경로에는 tenant segment 가 없다(`/v2/images`, `/v2.0/vpcs`, `/v2.0/vpcsubnets`). NHN VPC 는 Neutron 의 `/v2.0/networks` 가 아니라 NHN 고유 경로다.
- blockstorage(Cinder volumev2) 경로는 compute 처럼 tenant segment 를 담는다(`/v2/{tenantId}/volumes`).
- `instance create --network <uuid>` 의 uuid 는 subnet id 가 아니라 **VPC id** 다. 인스턴스 `addresses` 의 키가 VPC 이름과 1:1 로 맞는다.
- 인스턴스의 볼륨 연결과 해제는 compute endpoint 의 Nova 표준 `os-volume_attachments` 를 쓴다. 응답 필드는 camelCase(`device`, `id`, `serverId`, `volumeId`)다.

## NAT Gateway, 라우팅 테이블, 공인 IP 의 연결 대상

NAT Gateway 에 붙은 공인 IP 를 쓰지 않는 IP 로 잘못 보고 반납 후보로 적은 일이 있었다.
`floatingip list` 가 `port_id` 만 보이면 무엇에 붙었는지 알 수 없어, 연결된 자원의 종류를 함께 보이고 NAT Gateway 와 라우팅 테이블을 조회한다.
생성, 수정, 삭제 명령은 만들지 않는다. 주소와 토큰은 다른 `network` 명령과 같다.

### 응답 근거

응답 구조의 출처는 [NAT Gateway API](https://docs.nhncloud.com/ko/Network/NAT%20Gateway/ko/public-api/)와 [VPC API](https://docs.nhncloud.com/ko/Network/VPC/ko/public-api/)다.
아래의 실측은 2026-12-28 에 일반망 `kr1` 의 프로젝트 두 곳에서 읽기 전용으로 조회한 결과다.
**공공망은 호출하지 않았다.** 공공망 문서에도 같은 NAT Gateway 경로가 있다.

| 요청 | 응답 키 | 필드 |
|---|---|---|
| `GET /v2.0/natgateways` | `natgateways` 배열 | `id`, `name`, `status`, `description`, `vpc_id`, `subnet_id`, `port_id`, `floatingips_id`, `floating_ip`, `fixed_ip`, `create_time`, `tenant_id`, `project_id` |
| `GET /v2.0/natgateways/{id}` | `natgateway` 객체 | 위와 같다 |
| `GET /v2.0/routingtables?detail=true` | `routingtables` 배열 | `id`, `name`, `default_table`, `distributed`, `state`, `gateway_id`, `gateway_name`, `vpcs`, `subnets`, `create_time`, `tenant_id` |
| `GET /v2.0/routingtables/{id}` | `routingtable` 객체 | 위의 필드와 `routes` |
| `GET /v2.0/routingtables/{id}/related_gateways` | `gateways` 배열 | `id`, `type`, `name` |
| `GET /v2.0/ports` | `ports` 배열 | `id`, `device_owner` 를 쓴다 |

- NAT Gateway 상세는 문서 표에 Array 로 적혀 있지만 문서 예제와 실측은 객체다.
- NAT Gateway 의 `status` 는 `ACTIVE`, `BUILD`, `ERROR`, `MIGRATING`, `MIGRATION_ERROR` 다. 실측에서 필드는 모두 문자열이었고 `create_time` 은 `2025-02-24 06:20:36` 모양의 UTC 다.
  `ACTIVE` 가 아닌 상태에서 비는 필드가 있는지는 확인하지 못해 `id`, `name`, `status` 밖의 필드는 없거나 `null` 이어도 받는다.
- 라우팅 테이블의 `default_table` 과 `distributed` 는 boolean 이다. `distributed` 가 true 면 분산형, false 면 중앙 집중형이다.
  인터넷 게이트웨이가 없으면 `gateway_id` 와 `gateway_name` 은 없거나 `null` 일 수 있다.
- `vpcs` 와 `subnets` 는 목록에서 `{id, name}` 배열이고, 상세에서는 ID 문자열 배열이다.
- 경로의 필드는 `id`, `cidr`, `mask`(number), `gateway`(로컬 경로는 `local`), `gateway_id`, `description`, `routingtable_id`, `tenant_id` 다.
  `gateway_id` 와 `description` 은 없거나 `null` 일 수 있고, 실측에서 `description` 이 빠진 응답이 있었다.
- `related_gateways` 의 `type` 은 문서에 `goblin:transition`, `goblin:colocation_gateway`, `goblin:peering`, `goblin:inter_project_peering`, `goblin:inter_region_peering`, `goblin:natgateway`, `goblin:vpngateway`, `goblin:asterisk` 가 있다.
  실측에서 본 값은 `goblin:natgateway` 와 `goblin:colocation_gateway` 다.
- 공인 IP 의 `port_id` 를 포트 목록에서 찾으면 `device_owner` 가 인스턴스는 `compute:<가용성 영역>`, 로드밸런서는 `neutron:LOADBALANCERV2`, NAT Gateway 는 `goblin:natgateway` 였다.
  NAT Gateway 는 `port_id` 와 `floatingips_id` 어느 쪽으로 찾아도 같은 공인 IP 였다.

### 출력

- `nat-gateway list` 의 칸은 `id`, `name`, `status`, `floating_ip`, `fixed_ip`, `vpc_id` 다. `get` 은 `subnet_id`, `port_id`, `floatingips_id`, `create_time`, `description` 도 보인다.
- `routing-table list` 의 칸은 `id`, `name`, `default_table`, `routing_type`(`distributed`, `centralized`), `gateway_name`, `vpcs`, `subnets`(둘 다 이름) 다.
- `routing-table get` 은 테이블 정보, 경로(`cidr`, `gateway`, `gateway_id`, `description`), 연결된 게이트웨이(종류, 이름)를 보인다.
  - 어느 경로가 어느 게이트웨이로 가는지는 API 가 알려 주지 않으므로 둘을 짝짓지 않는다.
  - 게이트웨이 종류는 공식 문서의 표에 있는 값을 읽는 이름으로 바꾼다. `goblin:transition` 은 Transit Gateway, `goblin:asterisk` 는 Transit Hub Attachment 다. 표에 없는 값은 원문을 보인다.
  - `related_gateways` 조회가 실패해도 상세는 성공하고 stderr 로 알린다.
  - `--json` 은 `routingtable` 의 필드에 `related_gateways` 를 더한 객체다. 조회에 실패하면 `related_gateways` 는 `null` 이다.
  - `--quiet` 는 id 만 내므로 `related_gateways` 를 조회하지 않는다.
- 없는 ID 는 `network security-group rule get` 처럼 HTTP 404 를 종료 코드 1로 알린다.
- 표에 넣는 서버 문자열은 제어 문자를 치환한다. 값이 없는 칸은 `-` 다.

### 공인 IP 의 `attached_to`

- 값은 `instance`, `load-balancer`, `nat-gateway`, 그 밖의 `device_owner` 원문, 연결되지 않았으면 `-` 다.
- 포트 조회가 실패하거나, 포트를 찾지 못하거나, `device_owner` 가 비면 `unknown` 이고 stderr 로 알린다.
  `-` 로 보이면 쓰는 IP 를 비어 있는 것으로 보고 반납할 수 있어 구분한다. 공인 IP 목록은 그대로 나온다.
- `--json` 은 기존 항목에 `device_owner` 를 더한다. 연결되지 않았거나 알 수 없으면 `null` 이므로, `port_id` 가 있는데 `device_owner` 가 `null` 이면 알 수 없는 것이다.
- 포트는 목록 한 번으로 조회한다. 연결된 공인 IP 가 없거나 `--quiet` 면 조회하지 않는다. `--json` 을 함께 주면 JSON 을 내므로 조회한다.
