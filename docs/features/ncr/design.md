# NHN Container Registry 설계

`nhncloud ncr` 는 레지스트리, 이미지, 태그를 조회하고 profile 의 UAK 로 Docker 로그인을 한다.

API 가 두 갈래라 인증도 다르다.
관리 API 와 데이터 플레인(이미지를 실제로 저장하는 Harbor) 응답을 같은 봉투로 가정하지 않는다.

| 대상 | API 와 인증 |
|---|---|
| 레지스트리 목록·단일 | Management API. 공통 UAK 정적 헤더와 profile 의 `ncr.appkey`([ADR-016](../../adr/016-ncr-management-api.md)) |
| 이미지·태그 | Harbor REST. registry 응답의 host 를 검증한 뒤 UAK Basic Auth([ADR-017](../../adr/017-ncr-images-harbor-rest.md)) |

## 이미지와 태그 조회

- host 는 `ncr get <registry>` 의 `registry.uri` 에서 첫 `/` 앞부분이다.
  uri 는 `{projectId}-{region}-registry.container.nhncloud.com/{registryName}` 모양이고, `project` 는 레지스트리 이름이다.
- repository 이름은 `{project}/{repo}` 모양이라 `<repository>` 인자는 project 를 뺀 짧은 이름으로 받아 CLI 가 합친다. `repo` 안의 `/` 는 `%2F` 로 인코딩한다.
- 태그는 artifact 마다 `tags` 배열로 매달려 있어 펼쳐서 낸다. 태그가 없는 artifact 는 `tags` 가 `null` 이다.
- repository 와 artifact 목록은 `page_size=100`(Harbor 최대)으로 응답 `Link` 헤더의 `rel="next"` 가 없을 때까지 모두 모은다.
  한 번만 부르면 앞부분만 오고 잘린 것이 드러나지 않는다(한 repository 에 artifact 60개를 실측했다).

## Docker 로그인

- 주소의 호스트가 profile 의 망과 일치하는지 검사한 뒤 UAK Secret 을 Docker 표준 입력으로 넘긴다.
- 주소를 생략하면 Management API 에서 로그인할 호스트를 찾는다.

사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/ncr.md)에 있다.
