# IaaS Reference

`instance`, `network`, `volume`, `floatingip`은 IaaS 자격증명과 Keystone token을 공유한다.
region이 중요하면 `--region <region>`을 명시한다.
공공망 profile은 `configure --environment gov`로 만든다.
공식 문서에 endpoint가 있는 공공망 IaaS region은 `kr1`과 `kr2`다.

## IaaS 설정

`nhncloud configure`에서 IaaS 자격증명을 저장하거나 flag로 입력한다.

```bash
NHNCLOUD_IAAS_PASSWORD=<password> nhncloud configure \
  --iaas-tenant-id <tenant-id> \
  --iaas-username <username> \
  --iaas-region kr1 \
  --no-verify
```

세 값은 프로젝트 콘솔 Compute → Instance 화면의 「API 엔드포인트 설정」 창에서 확인한다([IaaS 토큰 공식 문서 「사전 작업」](https://docs.nhncloud.com/ko/nhncloud/ko/public-api/iaas-token/)).

- `--iaas-tenant-id`는 창 맨 위의 테넌트 ID다.
- `--iaas-password`는 NHN Cloud 로그인 비밀번호가 아니라 같은 창의 「API 비밀번호 설정」에서 정한 API 비밀번호다.
- `--iaas-username`은 콘솔 로그인 계정 ID(이메일 형식) 또는 IAM 계정 ID다.

## Discovery 순서

인스턴스 생성 전에는 조회 명령으로 id를 확인한다.

```bash
nhncloud commands --json | jq '.commands[] | select(.path|test("^(instance|network|volume|floatingip)"))'
nhncloud instance images --json
nhncloud instance flavors --detail --json
nhncloud network list --json
nhncloud instance keypairs --json
nhncloud instance availability-zones --json
```

생성/삭제/attach 전에는 profile과 region을 명시한다.

## Instance 조회와 생성

```bash
nhncloud instance list --json
nhncloud instance get <instance-id> --json
nhncloud instance create \
  --name web \
  --flavor <flavor-id> \
  --image <image-id> \
  --network <network-uuid> \
  --wait --json
```

`instance create --wait --quiet`는 ACTIVE 상태와 IP 할당을 기다린 뒤 IP를 출력한다.
GPU flavor 등 일부 flavor는 `--boot-volume-size <gb>`가 필요할 수 있다.
`--user-data <path>`는 cloud-init user-data를 base64로 인코딩해 주입하며, 인코딩 후 65535 byte 한도가 있다.

## Instance 작업

```bash
nhncloud instance delete <instance-id> --yes
nhncloud instance start <instance-id>
nhncloud instance stop <instance-id>
nhncloud instance reboot <instance-id> --hard
nhncloud instance resize <instance-id> --flavor <flavor-id>
nhncloud instance resize-confirm <instance-id>
nhncloud instance resize-revert <instance-id>
```

`resize` 후에는 `VERIFY_RESIZE`에서 멈춘다.
`resize-confirm`으로 확정하거나 `resize-revert`로 롤백한다.

## Instance 작업 이력

인스턴스에 언제 어떤 작업(reboot, resize, stop 등)이 있었는지 조회한다. 읽기 전용이다.

```bash
nhncloud instance actions <instance-id> --json
nhncloud instance actions --name <instance-name> [--region <region>] [--profile <name>]
```

- `<instance-id>`와 `--name` 가운데 하나만 지정한다. 둘 다 주거나 둘 다 없으면 종료 코드 3이다.
- `--name`은 이름이 정확히 같은 인스턴스를 고른다. 없거나 여럿이면 종료 코드 3이고, 여럿이면 후보 UUID를 보여 준다.
- 기본 출력은 최근 순이며 칸은 `action`, `start_time`(UTC), `KST`, `request_id`, `user_id`다. `null`은 빈 칸이다.
- `--json`은 응답의 `instanceActions` 배열(`instance_uuid`, `request_id`, `action`, `start_time`, `user_id`, `project_id`, `message`)을 그대로 낸다.
  `start_time`에는 시간대 표기가 없지만 UTC다.
- `--quiet`는 `request_id`만 한 줄씩 낸다. 빈 목록은 종료 코드 0이다.
- 없는 인스턴스 ID는 종료 코드 1이다.
- NKS가 한 작업의 `user_id`는 요청한 사람이 아니라 대신 실행한 계정일 수 있다.
- 작업 하나의 상세를 조회하는 명령은 없다. NHN Cloud가 상세 API를 열어 두지 않았다.
- NHN 공식 문서에 없는 API이며 일반망에서만 동작을 확인했다. 공공망은 확인하지 않았다.

## Keypair

```bash
nhncloud instance keypairs --json
nhncloud instance keypair get <name> --json
nhncloud instance keypair create <name> --output ./key.pem
nhncloud instance keypair delete <name>
```

`--public-key` 없이 생성하면 private key는 생성 시 한 번만 반환된다.
자동화에서는 `--output`으로 mode 0600 파일 저장을 권장한다.

## Network

```bash
nhncloud network list --json
nhncloud network subnet list --json
nhncloud network security-group list --json
nhncloud network security-group get <group> --json
nhncloud network security-group rule list <group> --json
nhncloud network security-group rule get <rule-id> --json
nhncloud network security-group ports <group> --json
nhncloud network security-group ports <group> --quiet   # 연결된 인스턴스 UUID
nhncloud network nat-gateway list --json
nhncloud network nat-gateway get <id> --json
nhncloud network routing-table list --json
nhncloud network routing-table get <id> --json
```

`instance create --network <uuid>`에는 `network list`의 VPC id를 사용한다.
subnet id가 아니다.

보안그룹 조회의 `<group>`에는 이름 또는 UUID를 지정한다.
이름이 중복되면 후보 UUID를 보여 주고 종료 코드 3으로 끝난다.
한 포트에 보안그룹이 여러 개면 모든 그룹의 허용 규칙이 함께 적용된다.
공유 그룹의 규칙을 바꾸면 그 그룹을 쓰는 모든 포트에 영향을 주므로 먼저 `ports`로 연결 대상을 확인한다.
`ports`의 `instance_name`은 Compute 인스턴스 목록에서 얻는다.
인스턴스 조회가 실패하면 이름 칸은 비어 있고 stderr에 경고가 남는다.

### NAT Gateway 와 라우팅 테이블

조회만 한다. 생성, 수정, 삭제 명령은 없다.

- `nat-gateway list`의 칸은 `id`, `name`, `status`, `floating_ip`, `fixed_ip`, `vpc_id`다.
  `get`은 `subnet_id`, `port_id`, `floatingips_id`, `create_time`(UTC), `description`도 보인다.
- `routing-table list`의 칸은 `id`, `name`, `default_table`, `routing_type`, `gateway_name`, `vpcs`, `subnets`다.
  `routing_type`은 `distributed`(분산형) 또는 `centralized`(중앙 집중형)이고, `gateway_name`은 인터넷 게이트웨이 이름이다.
- `routing-table get`은 테이블 정보, 경로(`cidr`, `gateway`, `gateway_id`, `description`), 연결된 게이트웨이의 종류와 이름을 보인다.
  어느 경로가 어느 게이트웨이로 가는지는 API가 알려 주지 않으므로 둘을 짝지어 판단하지 않는다.
- `routing-table get --json`은 `routingtable`의 필드에 `related_gateways`를 더한 객체다.
  여기서 `vpcs`와 `subnets`는 ID 배열이고, `list --json`에서는 `{id, name}` 배열이다.
  게이트웨이 조회만 실패하면 `related_gateways`는 `null`이고 stderr에 경고가 남으며 종료 코드는 0이다.
- `--quiet`는 ID만 낸다. 없는 ID를 `get` 하면 종료 코드 1이다.

### 보안그룹 변경

```bash
nhncloud network security-group create --name <name> --description "<설명>"
nhncloud network security-group update <group> --name <new-name> --description "<설명>"
nhncloud network security-group delete <group> --yes
nhncloud network security-group rule create <group> --direction ingress --protocol tcp --port 22 --cidr <admin-cidr>
nhncloud network security-group rule delete <rule-id> --yes
nhncloud instance security-group add <instance-id> <group> --yes
nhncloud instance security-group remove <instance-id> <group> --yes
```

- 그룹을 만들면 송신 기본 규칙(IPv4, IPv6)이 자동으로 포함된다.
- `rule create`의 `--direction`은 `ingress` 또는 `egress`이고 필수다.
- `--protocol`은 `tcp`, `udp`, `icmp`, `any` 중 하나다.
- 포트(`--port` 또는 `--port-range <start-end>`)는 `tcp`와 `udp`에만 지정할 수 있다.
- `--cidr`(IPv4 주소나 CIDR)와 `--remote-group` 중 하나만 쓴다. 함께 지정하면 거부된다.
- 규칙 수정 API가 없다. 규칙을 교체하려면 새 규칙을 먼저 만들고 옛 규칙을 지운다.
  두 단계라 중간에 실패하면 두 규칙이 함께 남거나 허용이 빠질 수 있으므로, 각 단계 뒤 `rule list`로 확인한다.
- 그룹 삭제는 연결된 포트가 있으면 거부된다.
  다른 그룹 규칙이 삭제할 그룹을 원격 그룹으로 참조하고 있어도 삭제는 진행되고 경고만 남는다.
- 인스턴스 연결 변경(`add`, `remove`)은 같은 이름의 그룹이 둘 이상이면 요청 전에 거부된다.
  한쪽 이름을 `update --name`으로 먼저 바꾼다.
- 연결 변경 뒤 `경고: 요청은 접수됐지만 ...`이 stderr에 나오면 요청은 접수된 것이다.
  다시 실행하지 말고 `network security-group ports <group>`으로 반영을 확인한다. 이때 종료 코드는 0이다.

#### 공유 그룹을 쓰는 개발 DB를 전용 그룹으로 분리

```bash
nhncloud network security-group ports <shared-group> --json          # 공유 그룹을 쓰는 인스턴스 확인
nhncloud network security-group rule list <shared-group> --json      # 옮길 규칙 확인
nhncloud network security-group create --name dev-db --description "개발 DB 전용" --quiet
nhncloud network security-group rule create dev-db --direction ingress --protocol tcp --port 22 --cidr <admin-cidr>
nhncloud network security-group rule create dev-db --direction ingress --protocol tcp --port 5432 --remote-group <app-group>
nhncloud instance security-group add <db-instance-id> dev-db --yes
nhncloud instance security-group remove <db-instance-id> <shared-group> --yes
nhncloud network security-group ports dev-db
```

- SSH 관리 경로를 새 그룹에 먼저 넣고 새 그룹을 연결한 뒤에 공유 그룹을 해제해야, 해제하는 사이에 접근이 끊기지 않는다.
- 송신 규칙은 그룹 생성 시 기본 규칙으로 보존되므로 따로 만들지 않는다.
- 복구: `nhncloud instance security-group add <db-instance-id> <shared-group> --yes`로 공유 그룹을 다시 연결한다.

## Volume

```bash
nhncloud volume list --json
nhncloud volume get <volume-id> --json
nhncloud volume create --size 50 --name my-volume
nhncloud volume create --size 50 --volume-type "General SSD" --availability-zone kr-pub-a
nhncloud volume attach <volume-id> --server <server-id> [--wait]
nhncloud volume detach <volume-id> [--server <server-id>] --dry-run
nhncloud volume detach <volume-id> [--server <server-id>] --yes [--wait]
nhncloud volume delete <volume-id> --dry-run
nhncloud volume delete <volume-id> --yes [--wait]
nhncloud instance volumes <instance-id> --json
nhncloud instance volume attach <instance-id> --volume <volume-id>
nhncloud instance volume detach <instance-id> <volume-id>
```

`volume create`, `attach`, `detach`는 쓰기 작업이다.
`--availability-zone <az>`에는 `instance availability-zones`의 `zoneName`을 지정한다.
인스턴스와 같은 AZ에 볼륨을 만들어 attach 시 AZ 불일치 400을 피할 수 있다.
`instance volume attach`는 `--volume <id>` 플래그를 쓰고, `instance volume detach`는 `<instanceId> <volumeId>` 위치 인수를 쓴다.

`volume attach|detach|delete`는 볼륨 ID가 첫 인수다.

- `volume detach`는 연결이 하나면 그 서버에서 떼고, 여러 서버에 연결돼 있으면 `--server`를 요구한다.
- `volume delete`는 연결된 볼륨을 거절한다. 먼저 `volume detach`로 연결을 해제한다. 삭제는 되돌릴 수 없다.
- `detach`와 `delete`는 대상 볼륨의 이름·크기·연결 서버를 stderr에 보여 준다. 터미널에서는 확인을 묻고, 비대화형 환경에서는 `--yes`가 없으면 API 호출 전에 거절한다.
- `--dry-run`은 요청을 보내지 않고 할 일만 출력한다(조회는 한다).
- `--wait`은 연결은 `in-use`, 해제는 서버 연결 목록에서 빠질 때, 삭제는 조회가 404가 될 때까지 기다린다. `--timeout <sec>`로 상한을 정한다(기본 300초, `--wait`와 함께만 쓴다).
- 응답 JSON의 `completed`는 `--wait`로 끝까지 확인했을 때만 `true`다.

## Floating IP

```bash
nhncloud floatingip list --json
nhncloud floatingip create --json
nhncloud floatingip create --network <network-uuid> --json
nhncloud floatingip delete <floatingip-id> --yes
```

`floatingip list`의 `attached_to`는 공인 IP가 붙은 자원의 종류다.

| 값 | 뜻 |
|---|---|
| `instance` | 인스턴스 |
| `load-balancer` | 로드밸런서 |
| `nat-gateway` | NAT Gateway |
| `-` | 연결되지 않음 |
| `unknown` | 연결돼 있지만 종류를 알 수 없음. 비어 있는 IP가 아니다 |
| 그 밖의 값 | 포트의 `device_owner` 원문 |

- `--json`은 각 항목에 `device_owner`를 더한다. 연결되지 않았거나 알 수 없으면 `null`이다.
  `port_id`가 있는데 `device_owner`가 `null`이면 알 수 없는 것이다.
- `--quiet`는 ID만 내고 종류를 조회하지 않는다. 반납 대상을 고를 때 쓰지 않는다.
- 공인 IP를 반납(`floatingip delete`)하기 전에 `floatingip list`의 `attached_to`가 `-`인지와, `network nat-gateway list`의 `floating_ip`에 그 주소가 없는지를 확인한다.
  두 조회는 같은 `--profile`과 `--region`으로 한다.

`floatingip create --quiet`는 발급된 Floating IP id를 출력한다.
`floatingip associate`는 instance→port_id 매핑 경로 미확정으로 아직 제공하지 않는다.
