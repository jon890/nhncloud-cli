# Deploy 설계

`nhncloud deploy` 는 배포를 실행하고 결과·이력·바이너리를 다룬다.

| 묶음 | 명령 |
|---|---|
| 실행 | `run`(기본 동기, `--async` 는 접수만) |
| 조회 | `artifacts`, `server-groups`, `scenarios`, `histories` |
| 바이너리 | `upload`, `download`, `binaries`, `binary-groups` |

공통 UAK 를 OAuth access token 으로 교환하고 profile 의 `deploy.appkey` 를 요청 경로에 쓴다.
사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/deploy.md)에 있다.

## 규칙

- appkey 는 profile 로만 지정하고, 배포 좌표(artifact, 서버 그룹, 시나리오 ID)는 명령 옵션으로만 받는다([ADR-033](../../adr/033-deploy-appkey-and-coordinates.md)). profile 에 저장하지 않는다.
- 동기 배포 실행은 서버별 결과를 출력한 뒤 실패면 종료 코드 1로 끝난다.
- 배포 한 건의 서버별 결과를 나중에 조회하는 공개 API 는 없다. 배포 이력은 공개 쿼리와 CLI 필터로 좁힌다([ADR-050](../../adr/050-deploy-result-and-history-query.md)).
- 바이너리 전송 방식은 [ADR-015](../../adr/015-deploy-binary-transfer.md)를 따른다.
