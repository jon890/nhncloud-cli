# Deploy 설계

`nhncloud deploy` 는 배포를 실행하고 결과·이력·바이너리를 다룬다.

| 묶음 | 명령 |
|---|---|
| 실행 | `run`(기본 동기, `--async` 는 접수만) |
| 조회 | `artifacts`, `server-groups`, `scenarios`, `histories` |
| 바이너리 | `upload`, `download`, `binaries`, `binary-groups` |

공통 UAK 를 OAuth access token 으로 교환하고 profile 의 `deploy.appkey` 를 요청 경로에 쓴다.
사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/deploy.md)에 있다.

## appkey 와 배포 좌표

- appkey 는 profile 로만 지정하고, 배포 좌표(artifact, 서버 그룹, 시나리오 ID)는 `--artifact-id`·`--server-group-id`·`--scenario-ids` 옵션으로만 받는다. profile 에 저장하지 않는다. 근거는 [ADR-033](../../adr/033-deploy-appkey-and-coordinates.md)에 있다.
- `configure --deploy-appkey <key>` 와 대화형 `configure` 가 appkey 를 `credentials.json` 의 `profiles.<name>.deploy.appkey` 에 저장한다.
- 좌표 이름을 받는 `target` 인수는 없다. `deploy artifacts` 는 좌표가 필요 없어 인수가 없다.
- 폐지한 `config.json` 의 `deploy.targets` 는 읽지 않는다. 남아 있으면 무시하고 옮기는 방법을 stderr 경고 한 줄로 알린다.
- 좌표를 읽는 설정 파일 옵션은 두지 않는다. 반복 입력은 호출자의 스크립트나 CI 변수가 맡는다.

## 배포 실행 결과

- 서버별 결과는 `deploy run` 의 동기 응답 `deployResult[].{hostname, status, taskResult}` 에만 있다.
  표 출력은 서버마다 `deployKey`, `deployStatus`, `hostname`, `status` 한 행이고, 그 뒤에 서버별 `taskResult` 를 문자열 항목은 그대로, 객체 항목은 들여쓴 JSON 으로 stdout 에 쓴다. `--json` 은 응답 원본, `--quiet` 는 deployKey 다.
- `deployStatus` 가 `fail` 로 시작하면 결과를 모두 출력한 뒤 종료 코드 1로 끝난다. 출력 형식과 관계없다. `success`, `deploying`(`--async`)과 모르는 값은 종료 코드 0이다.
  실패를 종료 코드 0으로 두면 CI 가 실패를 성공으로 넘기고, 출력 전에 끝내면 서버별 결과가 남지 않는다.
- 응답 모양을 알 수 없으면 원본을 JSON 문자열로 표에 싣고 종료 코드 0으로 끝낸다. 배포가 이미 실행된 뒤라 해석 실패를 오류로 만들지 않는다.
- `taskResult` 항목의 형식은 문서에 `"..."` 로만 있고 실제 형식을 확인하지 못했다. 필드를 골라 표 칸으로 만들면 틀렸을 때 로그가 빈 칸으로 사라지므로 원본을 그대로 보인다.

## 배포 이력

배포 한 건(deployKey)의 서버별 결과와 Task 로그를 나중에 조회하는 명령은 두지 않는다.
2026-11-03 에 공식 문서(일반망 v2.1, 공공망 v2.1-gov, 구버전 v2.0·v1.0, 릴리스 노트)를 대조했고, 공개 API 는 바이너리 업로드·다운로드, 배포 실행, 아티팩트·서버 그룹·바이너리 그룹·배포 이력·바이너리·시나리오 목록 조회뿐이다.
콘솔 「결과 보기」 의 내부 API 는 흉내 내지 않는다. 공개 계약이 아니어서 예고 없이 바뀌고 콘솔 세션 인증을 요구할 수 있다.

- 이력 항목은 `deployKey`, `scenarioName`, `serverGroupName`, `serverGroupId`, `binaryVersion`, `executeDate`, `executeUser`, `totalResult` 이고 실제 응답에도 다른 필드는 없었다.
- 공개 쿼리 `serverGroupId`, `deploymentYearFrom`, `deploymentYearTo`, `pageNum`, `pageSize` 를 `--server-group-id`, `--from`, `--to`, `--page-num`, `--page-size` 로 받는다.
  결과 필터 쿼리는 API 에 없어 `--result` 는 받은 행을 CLI 가 거른다. 문서에 없는 쿼리로 보내지 않는다.
- `--all` 은 기간 안의 모든 페이지를 100건씩 모은다. `--deploy-key` 는 같은 방식으로 찾다가 그 키를 만나면 남은 페이지를 받지 않고, 못 찾으면 종료 코드 3이다.
  두 옵션은 `--page-num` 과 함께 쓸 수 없다. `--deploy-key` 는 `--result` 와도 함께 쓸 수 없다. 함께 쓰면 「찾았지만 결과가 다름」 과 「기간 안에 없음」 을 가를 수 없다.
  1000 페이지에서 끊고 stderr 에 경고한다.
- 기간은 둘 다 없으면 보내지 않아 API 기본값(최근 1개월)을 쓴다. 하나만 주면 빠진 종료일은 오늘, 빠진 시작일은 종료일의 1개월 전으로 채운다.
  시작일이 종료일보다 늦거나 종료일의 1년 전과 같거나 이르면 요청 전에 종료 코드 3으로 거부하고 허용되는 시작일을 알린다. API 오류 문구는 경계를 알려 주지 않는다.
  `--page-size` 는 1 이상 100 이하다.
- `--json` 은 응답 모양 `{ totalCount, deployHistories }` 를 유지한다. `totalCount` 는 API 가 준 기간 전체 건수이고 `deployHistories` 는 CLI 필터를 거친 행이다.
- `--result` 와 `--deploy-key` 는 받은 페이지 안에서만 찾으므로 넓은 기간은 여러 번 요청한다.

공공망 profile 실측(2026-11): 기간이 정확히 1년(2025-11-03 부터 2026-11-03)이면 `The search period cannot exceed 1 year.` 이고 하루 짧으면 성공했다.
2024-02-29 부터 2025-02-28, 2023-03-01 부터 2024-02-29 는 성공했다. 종료일에서 1년을 뺀 날(말일 보정)보다 시작일이 늦어야 한다.
`pageSize` 는 100까지 성공하고 101부터 `The request parameters are incorrect.` 였다.
`totalResult` 는 문서와 달리 소문자(`success`, `fail`)였고 `executeDate` 는 `yyyy-MM-dd HH:mm:ss+09:00` 형식이었다.

## 바이너리 전송

JSON 만 다루는 다른 client 호출과 다른 두 경로다. HTTP client 는 그대로 `ky` 하나를 쓰고 multipart 라이브러리를 더하지 않는다.

- 업로드는 `body: FormData` 로 `multipart/form-data` 를 보낸다. `Content-Type` 은 손으로 넣지 않고 `ky` 가 boundary 를 정한다.
  파일은 command 가 `statSync` 가드(업로드 한도 포함) 뒤에 읽어 Blob 으로 감싼다. 응답은 봉투 JSON 의 `body.{downloadUrl, binaryKey}` 이고 `binaryKey` 는 number 와 string 을 모두 받아 `Number()` 로 맞춘다.
- 다운로드 응답은 봉투 JSON 으로 가정하지 않는다. `.arrayBuffer()` 로 받아 command 가 파일에 쓰고, 성공과 실패는 HTTP status 로만 판정한다. JSON 으로 통일하면 바이너리 응답의 파싱이 깨진다.
- 두 경로 모두 파일을 메모리에 통째로 올린다. 큰 파일에서 메모리 압박이 확인되면 stream 으로 바꾼다.
- 업로드와 다운로드는 쓰기 호출이라 실측하지 못했다. 코드는 `binary-group`(단수) 경로와 raw 바이너리 응답을 가정하며 조회 경로는 `binary-groups`(복수)다.
  단수 경로가 404 이거나 다운로드 응답이 `downloadUrl` 을 담은 JSON 이면 이 가정을 고친다.
- 2026-06-23 읽기 실측에서 `binary-groups` 응답의 `description` 이 `null` 인 경우가 있어 `string | null` 로 다룬다.
  같은 때 `binaries` 는 `totalCount: number`, `binaries: []` 라 항목 필드의 필수 여부는 확정하지 않았다.
