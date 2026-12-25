# Load Balancer 설계

`nhncloud loadbalancer` 는 Load Balancer 와 IP ACL 그룹·대상을 조회하고 바꾼다.
리스너, 풀과 멤버, 헬스 모니터, L7 정책과 규칙을 조회하고 만들고 지우며, TLS 인증서를 key-manager(시크릿 저장 서비스)에 올리고 조회한다.
새 도메인을 Load Balancer 에 붙이는 작업(인증서 업로드, HTTPS 리스너, 풀과 멤버, 헬스 모니터, Host 규칙)을 CLI 로 하는 것이 목적이다.

수정(update) 명령, 기본 인증서 변경, 쓰기 뒤 `ACTIVE` 대기는 범위 밖이다.
IaaS 와 같은 토큰을 쓴다([IaaS 리소스 설계](../iaas/design.md)). 사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/loadbalancer.md)에 있다.

## IP ACL

공식 API 는 [Load Balancer API 가이드의 IP ACL 절](https://docs.nhncloud.com/ko/Network/Load%20Balancer/ko/public-api/#ip-acl_6)이다.

`bind_ipacl_groups` 는 기존 그룹을 입력 목록으로 **전부 교체**하고, 그룹들의 action 도 모두 같아야 한다.
실제 운영에서 IP ACL 대상을 더하거나 지워도 이미 적용된 Load Balancer 규칙이 갱신되지 않거나 목록과 실제 접근 상태가 달라질 수 있었다.
같은 그룹 목록을 다시 적용하면 복구됐지만 반영 시점은 Load Balancer 마다 달랐다.
ALLOW 그룹에 VPC 사설 대역이 없으면 서비스 접근이 전부 막힐 수 있다. 이 제약은 조회 응답으로 확인할 수 없어, API 성공을 접근 제어 성공으로 보지 않는다.

- Load Balancer 적용은 기존 그룹을 전부 바꾸며, `set-ipacl` 과 빈 목록을 보내는 `clear-ipacl` 을 나눈다.
- IP ACL 대상을 더하거나 지운 뒤에는 관련 Load Balancer 를 기본으로 다시 연결(재바인딩)하고, `--no-rebind` 로만 생략한다.
- 대상을 바꾸기 전에 각 Load Balancer 의 전체 그룹 목록을 저장하고, 바꾼 뒤 모든 Load Balancer 에 다시 적용한다. 일부가 실패해도 나머지는 계속 시도한다.
- 부분 실패 시 대상 변경을 자동으로 원복하지 않는다. 성공·실패한 Load Balancer 와 원래 그룹 목록, 재시도 명령을 구조화해 돌려주고 실패 종료 코드로 끝난다.

| 고르지 않은 안 | 까닭 |
|---|---|
| 대상만 바꾸고 경고만 출력 | 자동화가 경고를 놓치면 규칙이 적용되지 않은 상태가 이어진다 |
| 첫 재바인딩 실패에서 중단 | 뒤의 Load Balancer 까지 옛 규칙으로 남는다 |
| 대상 변경 자동 원복 | 지운 대상을 다시 만들면 ID 가 달라지고, 원복과 재바인딩도 다시 일부 실패할 수 있어 상태가 더 흐려진다 |
| 고정 대기나 조회 API 폴링 | 조회 상태는 실제 데이터 경로의 성공을 증명하지 못한다 |
| 일반 Load Balancer 수정 API 로 IP ACL 필드 갱신 | 그 필드는 응답 전용이고 전용 바인딩 API 만 바꿀 수 있다 |

## 리스너·풀·L7 쓰기

- `listener`, `l7policy`, `l7policy rule`, `pool`, `pool member`, `healthmonitor` 의 `create`·`delete` 와 `certificate upload` 는 `--yes` 나 `--dry-run` 이 없으면 API 호출 전에 종료 코드 3으로 끝난다.
  IP ACL 쓰기가 이미 `--yes` 를 요구하고 `ipacl target add` 가 `--dry-run` 을 쓰므로, 같은 명령군에 미리보기 기본 방식을 섞지 않는다.
- `--dry-run` 은 이름 해석 조회만 하고 보낼 method, 경로, 본문을 출력한 뒤 종료 코드 0으로 끝난다. `--yes` 와 함께 주면 `--dry-run` 이 이긴다.
- L7 규칙 생성은 `invert` 를 항상 본문에 넣고 `--invert` 가 없으면 `false` 다.
  API 문서는 `invert` 를 생략하면 `true` 라고 적는다. Host 헤더 규칙에서 이 값을 빼면 그 호스트를 뺀 모든 요청이 정책에 걸린다.
- 리스너, 풀, 멤버, 헬스 모니터를 만들거나 지우면 Load Balancer 가 `PENDING_UPDATE` 가 되고 그동안의 다른 쓰기는 API 가 거절한다.
  연속 쓰기에서 HTTP 409 가 나면 `loadbalancer get` 으로 `ACTIVE` 를 확인하고 다시 실행한다.

## 인증서 업로드

key-manager 를 쓰는 근거는 [ADR-048](../../adr/048-loadbalancer-listener-write-and-certificate.md)에 있다.
인증서 추가와 기본 인증서 변경은 Load Balancer 를 재기동한다(콘솔 가이드, 새 세션을 1초 미만 처리하지 못한다).

- `certificate upload` 는 PEM 파일 경로만 받는다. 인수로 내용을 받으면 셸 이력에 남는다. 체인 인증서 순서는 콘솔 가이드와 같다.
- 같은 이름의 컨테이너가 있으면 올리지 않는다. 인증서, 개인 키, 체인 인증서 시크릿을 차례로 만든 뒤 certificate 컨테이너로 묶는다.
- 개인 키 파일이 암호화돼 있거나(`ENCRYPTED PRIVATE KEY`, `Proc-Type: 4,ENCRYPTED`) OpenSSH 형식이면, 또는 인증서나 체인 인증서 파일에 개인 키가 들어 있으면 업로드 전에 종료 코드 3으로 끝난다.
- 서버가 거절해 실패하면 이번 실행이 만든 시크릿을 지운다. 지우기까지 실패하면 남은 `secret_ref` 를 오류 메시지에 적는다.
  컨테이너 없는 시크릿은 Load Balancer 가 쓰지 못하고 개인 키만 남는데, 이번 실행이 만든 것이라 아무도 참조하지 않아 지워도 다른 리소스에 영향이 없다.
- 시간 초과, 연결 오류, 응답 해석 실패처럼 결과를 모르면 남았을 수 있는 시크릿과 컨테이너를 알린다.
  컨테이너 단계에서 결과를 모르면 시크릿을 지우지 않고 `secret_ref` 를 알린다. 컨테이너가 만들어졌다면 지웠을 때 깨진 참조가 남기 때문이다.
- 시크릿 payload 는 어떤 출력에도 내지 않는다. `--dry-run` 은 payload 자리에 파일 경로와 바이트 수만 적는다.
- 리스너의 `--certificate` 는 컨테이너 이름, UUID, `container_ref` 주소를 받는다. 주소가 오면 key-manager 를 조회하지 않고 그대로 쓴다.

2026-10-27 실측에서 공용망과 공공망 profile 모두 `GET /v1/secrets` 와 `GET /v1/containers` 가 HTTP 403(`retrieval attempt not allowed`)이었다.
key-manager 조회와 쓰기는 IAM 계정에 별도 권한이 필요하다. 인증서 명령은 단위 테스트로만 검증했고 실호출로 확인하지 않았다.
