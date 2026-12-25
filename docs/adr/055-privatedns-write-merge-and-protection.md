# ADR-055: Private DNS 는 IaaS Keystone 토큰과 network endpoint 를 쓴다

- **status**: `accepted`
- **결정**:
  - `privatedns` 명령은 IaaS Keystone 토큰과 network endpoint(`{region}-api-network-infrastructure.(gov-)nhncloudservice.com/v2.0`)의 `/privatedns/zones` 경로를 쓴다. 지원 region 은 Private DNS API 가이드가 주소를 둔 곳만이다. 일반망은 kr1, kr2, kr3, 공공망은 kr1 이고, 그 밖의 region 은 토큰 발급 전에 종료 코드 3으로 끝난다.
  - 쓰기의 병합, 확인 플래그, 시스템 레코드 보호, 이름 해석 규칙과 응답 실측은 [Private DNS 설계](../features/privatedns/design.md)가 갖는다.
- **맥락**:
  - Private DNS 는 VPC 에 연결하는 IaaS network 자원이라 DNS Plus 처럼 앱키를 쓰지 않는다. 기존 IaaS 토큰과 network host 를 그대로 쓴다.
  - 공식 문서: [Private DNS API v2 가이드](https://docs.nhncloud.com/ko/Network/Private%20DNS/ko/public-api/), [공공망 API v2 가이드](https://docs.gov-nhncloud.com/ko/Network/Private%20DNS/ko/public-api/).
- **적용 범위**: `privatedns zone`, `privatedns record` 명령. 공공망 주소 판정은 [[adr-037]] 을 따른다.
