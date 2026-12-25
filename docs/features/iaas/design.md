# IaaS 리소스 설계

`nhncloud instance`, `network`, `volume`, `floatingip` 는 같은 Keystone 자격증명(profile 의 `iaas` 블록)과 region 으로 인스턴스, 네트워크, Block Storage, 공인 IP 를 관리한다.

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
