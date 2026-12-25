# Load Balancer 설계

`nhncloud loadbalancer` 는 Load Balancer 와 IP ACL 그룹·대상을 조회하고 바꾼다.
리스너, 풀과 멤버, 헬스 모니터, L7 정책과 규칙을 조회하고 만들고 지우며, TLS 인증서를 key-manager(시크릿 저장 서비스)에 올리고 조회한다.

수정(update) 명령, 기본 인증서 변경, 쓰기 뒤 `ACTIVE` 대기는 범위 밖이다.
IaaS 와 같은 토큰을 쓴다([IaaS 리소스 설계](../iaas/design.md)). 사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/loadbalancer.md)에 있다.

## IP ACL

IP ACL 대상을 바꾸면 기존 binding 을 보존해 다시 연결(재바인딩)하고, 부분 실패를 숨기지 않는다.
전체 교체, 재바인딩, 부분 실패 복구의 근거는 [ADR-022](../../adr/022-loadbalancer-ipacl-safety.md)에 있다.

## 리스너·풀·L7 쓰기

- 생성과 삭제는 `--yes` 나 `--dry-run` 이 없으면 API 요청 전에 종료 코드 3으로 끝난다([ADR-048](../../adr/048-loadbalancer-listener-write-and-certificate.md)).
- `--dry-run` 은 이름 해석 조회만 하고 보낼 method, 경로, 본문을 출력한다.
- Load Balancer 가 `PENDING_UPDATE` 면 API 가 쓰기를 거절한다. 연속 쓰기는 `loadbalancer get` 으로 `ACTIVE` 를 확인하며 진행한다.

## 인증서 업로드

- PEM 파일로 key-manager 시크릿을 만들고 certificate 컨테이너로 묶는다.
- 서버가 거절해 실패하면 이번 실행이 만든 시크릿을 지운다.
- 시간 초과처럼 결과를 모르는 실패는 남았을 수 있는 시크릿과 컨테이너를 알린다.
- 시크릿 payload 는 어떤 출력에도 내지 않는다.
