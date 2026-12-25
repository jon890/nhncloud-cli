# NHN Container Registry 설계

`nhncloud ncr` 는 레지스트리, 이미지, 태그를 조회하고 profile 의 UAK 로 Docker 로그인을 한다.

API 가 두 갈래라 인증도 다르다.
관리 API 와 데이터 플레인(이미지를 실제로 저장하는 Harbor) 응답을 같은 봉투로 가정하지 않는다.

| 대상 | API 와 인증 |
|---|---|
| 레지스트리 목록·단일 | Management API. 공통 UAK 정적 헤더와 profile 의 `ncr.appkey`([ADR-016](../../adr/016-ncr-management-api.md)) |
| 이미지·태그 | Harbor REST. registry 응답의 host 를 검증한 뒤 UAK Basic Auth([ADR-017](../../adr/017-ncr-images-harbor-rest.md)) |

## Docker 로그인

- 주소의 호스트가 profile 의 망과 일치하는지 검사한 뒤 UAK Secret 을 Docker 표준 입력으로 넘긴다.
- 주소를 생략하면 Management API 에서 로그인할 호스트를 찾는다.

사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/ncr.md)에 있다.
