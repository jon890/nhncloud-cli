# IaaS 리소스 설계

`nhncloud instance`, `network`, `volume`, `floatingip` 는 같은 Keystone 자격증명(profile 의 `iaas` 블록)과 region 으로 인스턴스, 네트워크, Block Storage, 공인 IP 를 관리한다.

토큰과 endpoint 는 서비스끼리 공유하되 서비스마다 다른 endpoint 를 쓴다([ADR-010](../../adr/010-iaas-keystone-token-auth.md), [ADR-013](../../adr/013-iaas-multi-service-endpoint.md)).
탐색은 목록에서 이름과 UUID 를 확인한 뒤 상세 조회나 쓰기로 진행한다.

[Load Balancer](../loadbalancer/design.md), [보안그룹](../security-group/design.md), [Private DNS](../privatedns/design.md)도 같은 토큰을 쓴다.
사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/iaas.md)에 있다.

## 인스턴스

일회성 CI 러너를 만들고 지우는 자동화가 주된 목적이다. OpenStack Nova v2 호환 API 를 쓴다.

- 생성은 비동기가 기본이고, `--wait` 를 주면 ACTIVE 와 주소 확인까지 기다린다([ADR-011](../../adr/011-instance-create-boot-volume.md)).
- 삭제(`--yes` 로 바로 삭제), 전원 제어, resize 는 대상 확인을 먼저 한다.
- `flavors` 는 인스턴스 타입을 조회한다. `--detail`, `--min-disk`, `--min-ram` 으로 좁힌다.
- GPU 인스턴스도 같은 명령으로 만든다. GPU flavor id 를 `--flavor` 에 넘긴다. NHN 문서가 API 호환성을 명시하지는 않지만 같은 Nova v2 카탈로그를 쓴다.
