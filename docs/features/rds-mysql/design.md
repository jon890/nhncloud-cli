# RDS for MySQL 설계

`nhncloud rds-mysql` 은 RDS for MySQL 의 DB 인스턴스와 그 주변 리소스를 조회하고 바꾼다.

콘솔 대신 스크립트와 에이전트가 DB 사용자와 권한을 다루는 것이 목적이다. 일반망과 공공망 profile 을 모두 지원한다.

| 영역 | 다루는 것 |
|---|---|
| DB 인스턴스 | 조회, 생성·복제·수정·시작·정지·재시작·승격·삭제, 삭제 보호와 외부 접속 변경, 고가용성 복구와 재구축 |
| 데이터와 저장소 | DB 스키마, DB 사용자와 권한, 파라미터 그룹, 바이너리 로그, 스토리지 확장 |
| 백업과 파일 | 백업, 복원, 인증서, 로그 파일 |
| 접근과 관찰 | DB 보안 그룹·규칙, 사용자 그룹, 알림 그룹(감시 대상 포함), 이벤트 구독, 성능 지표, 이벤트 |

정확한 명령 이름과 옵션은 `nhncloud commands --json` 이 갖는다. 사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/rds-mysql.md)에 있다.

## 인증과 대상

RDS for MySQL API v4.0(`/v4.0`)을 호출한다. profile 공통 UAK 토큰을 `X-NHN-AUTHORIZATION: Bearer` 헤더로, `rds-mysql.appkey` 를 `X-TC-APP-KEY` 헤더로 보낸다([ADR-051](../../adr/051-rds-mysql-v4-uak-token.md)).
망은 profile `environment` 로, region 은 `--region`(기본 `kr1`)으로 고른다. region 은 profile 에 저장하지 않는다. RDS 만을 위한 저장 필드를 늘리지 않고 NCR 과 같은 옵션 방식을 쓴다.
host 는 `{region}-rds-mysql.api.nhncloudservice.com`(공공망 `kr1-rds-mysql.api.gov-nhncloudservice.com`)이다.

일반망은 `kr1`, `kr2`, `jp1`, 공공망은 `kr1` 만 받는다. 다른 region 은 자격증명을 읽은 뒤, API 호출 전에 종료 코드 3으로 끝난다. 공공망 평촌 리전은 공식 host 가 확인되면 더한다.
명령 이름은 엔진을 드러낸 `rds-mysql` 이다. MariaDB, PostgreSQL, MS-SQL 은 host 와 API 가 달라 `rds` 로 두면 이름이 겹친다.

## 응답과 오류

- 응답은 HTTP 200 과 `header.isSuccessful` 봉투로 판정한다. 결과 필드는 `body` 가 아니라 `header` 옆의 이름 있는 필드(`dbInstances`, `dbUsers`, `jobId` 등)다.
- `resultCode` 가 `80401`, `80403`, `401`, `403` 이거나 HTTP 상태가 401, 403 이면 인증 오류(종료 코드 2)다. HTTP 5xx 본문의 봉투는 결과 코드와 무관하게 API 오류(종료 코드 1)다.
- 2026-10 공공망 실호출에서 잘못된 UAK Secret 은 HTTP 200 과 `resultCode` 401 이었다. `403` 은 `80401`·`80403` 짝에 맞춰 둔 값이고 실측하지 않았다.
- `X-TC-APP-KEY` 가 없거나 RDS 가 모르는 앱키면 `resultCode` 500(`Internal Server Error`)이다. 서버 오류와 가를 수 없어 종료 코드 1로 두고, 조회 요청 오류에만 앱키를 확인하라는 안내를 붙인다. 쓰기는 사전 조회를 거친 뒤라 앱키가 원인일 가능성이 낮다.

API 근거는 [API v4.0 가이드](https://docs.nhncloud.com/ko/Database/RDS%20for%20MySQL/ko/api-guide-v4.0/), [공공기관용 API v4.0 가이드](https://docs.gov-nhncloud.com/ko/Database/RDS%20for%20MySQL/ko/api-guide-v4.0-gov/), [DB 인스턴스 콘솔 가이드](https://docs.nhncloud.com/ko/Database/RDS%20for%20MySQL/ko/db-instance/)다.

## 조회

- `instance list` 로 DB 인스턴스 ID 를 찾아 `schema list` 와 `user list` 에 넘긴다. `user list` 의 `dbUserId` 는 `user update` 와 `user delete` 에 넘긴다.
- `instance create` 에 넣을 ID 는 `flavor list`, `db-version list`, `storage types`, `subnet list`, `availability-zone list`, `project regions`, `project members` 로 찾는다.
- ID 인수(`<db-instance-id>`, `<db-user-id>`, `<job-id>`)는 UUID 만 받고 이름은 해석하지 않는다. 같은 이름의 사용자가 host 마다 있을 수 있기 때문이다. 형식이 틀리면 자격증명을 읽기 전에 종료 코드 3으로 끝난다.
- DB 인스턴스 목록과 스키마·사용자 목록에는 페이지가 없어 한 번의 응답을 그대로 낸다. `parameter-group list` 와 `backup list` 는 `--page`, `--size` 를 받고, 전체 개수가 더 많으면 stderr 에 안내한다. 빈 목록도 성공이다.

## RDS for MySQL 쓰기

모든 쓰기 명령은 같은 흐름을 따른다.
`--yes` 가 없으면 미리보기이고, 비동기 작업은 `--wait` 로 완료까지 기다린다.
`--yes` 가 없을 때 종료 코드 3으로 막으면 무엇이 바뀔지 보려고 명령을 실패시켜야 해서, 쓰지 않고 같은 검사를 하는 미리보기를 기본으로 했다.

```mermaid
flowchart TD
  A[인수 검증, 비밀번호 읽기] -->|형식 오류, 빈 비밀번호| E3[종료 코드 3, 요청 없음]
  A --> B[profile, appkey, UAK, region host 해석]
  B -->|설정 없음| E4[종료 코드 4]
  B -->|지원하지 않는 region| E3r[종료 코드 3, 요청 없음]
  B --> C[DB 인스턴스 상세 조회]
  C -->|조회 실패| E1[API 오류]
  C -->|--auth-plugin, --tls 를 줬는데 인증 플러그인 미지원| E3p[종료 코드 3, 쓰기 없음]
  C -->|progressStatus 가 NONE 이 아님| W[stderr 경고 후 계속]
  C --> D[스키마 또는 사용자 목록 조회와 사전 검사]
  W --> D
  D -->|이미 있음, 같은 사용자 DELETING, dbUserId 없음, 대상 사용자가 STABLE 아님| E3b[종료 코드 3, 쓰기 없음]
  D -->|권한이 이미 같음| U[unchanged 출력, 종료 코드 0, 쓰기 없음]
  D --> F{--yes 인가}
  F -->|아니다| P[미리보기 출력, 종료 코드 0]
  F -->|그렇다| G[쓰기 요청]
  G -->|5xx 가 아닌 응답의 봉투 실패| K[서버 메시지로 종료, 재실행 안내 없음]
  G -->|HTTP 5xx, 시간 초과, 연결 오류, 응답 형식 오류| X[접수 여부 불명 안내, 종료 코드 1]
  G -->|jobId| H{--wait 인가}
  H -->|아니다| R[jobId 출력, 종료 코드 0]
  H -->|그렇다| J[작업 상태를 3초 간격으로 조회]
  J -->|COMPLETED| OK[결과 출력, 종료 코드 0]
  J -->|실패 상태| FAIL[결과 출력, 원인 확인 뒤 재실행 안내, 종료 코드 1]
  J -->|COMPLETED_WITH_ERROR, DELETED, 상한 초과, 조회 실패| UNK[결과 출력, 재실행 금지와 job get 안내, 종료 코드 1]
```

- `--quiet` 는 요청했을 때 `jobId` 만 낸다. 미리보기와 `unchanged` 는 stdout 에 아무것도 내지 않는다.
- `--wait` 없이 요청한 작업은 `job get <job-id>` 로 상태를 확인한다. `--timeout` 은 `--wait` 와 함께만 쓴다.

### 작업 상태 해석

DB 사용자 생성·수정·삭제와 스키마 생성 등은 `jobId` 만 돌려주는 비동기 작업이라 응답만으로 반영을 알 수 없다.
`--wait` 는 `GET /v4.0/jobs/{jobId}` 를 3초 간격으로 조회한다(기본 상한 300초, `--timeout <sec>`).

| 작업 상태 | 판정 |
|---|---|
| `COMPLETED` | 성공, 종료 코드 0 |
| `FAILED`, `ERROR`, `CANCELED`, `INTERRUPTED`, `CANNOT_PROGRESS`, `FAIL_TO_READY`, `FAIL_TO_REGISTER` | 서버가 알린 실패, 종료 코드 1. 원인을 고쳐 다시 실행하라고 안내한다 |
| `COMPLETED_WITH_ERROR`, `DELETED`, 대기 상한 초과, 상태 조회 실패 | 결과 불확정, 종료 코드 1. 다시 실행하지 말고 `job get` 과 목록으로 확인하라고 안내한다 |
| 그 밖의 값 | 진행 중으로 보고 계속 조회한다 |

- 작업 상태 값이 문서 두 곳에서 다르고(12개와 16개), 어느 값이 종료 상태인지 문서에 없다. 모르는 값을 실패로 보면 진행 중인 작업을 실패로 알리고, 성공 목록을 넓히면 실패를 성공으로 숨긴다. 그래서 성공은 `COMPLETED` 하나다. 이 해석은 실호출로 확인하지 못했다.
- 실패와 불확정은 같은 종료 코드 1이다. 종료 코드 0~4 는 모든 서비스가 같은 뜻으로 쓰므로(`src/utils/exit-codes.ts`) 서비스 하나를 위해 늘리지 않고, stderr 문구와 `--json` 의 `applied`·`jobStatus` 로 가른다.
- 쓰기 요청이 5xx 가 아닌 응답의 봉투 실패면 서버가 결과를 알린 실패다. 그 밖(HTTP 5xx, 시간 초과, 연결 오류, 응답 형식 오류)은 접수 여부를 모르므로 다시 실행하기 전에 목록으로 확인하라고 안내한다.

### DB 스키마와 DB 사용자

- 스키마 이름, 사용자 이름, host 의 형식은 자격증명을 읽기 전에 검사하고 틀리면 종료 코드 3이다. 규칙은 공식 문서의 제약을 따르며 MySQL 예약어인지는 서버가 판정한다.
- 미리보기와 반영은 같은 사전 검사를 한다. 같은 이름의 스키마나 같은 `이름@host` 사용자가 있으면 종료 코드 3이다. 결과를 모르는 실패 뒤 같은 명령을 다시 실행하면 이 검사가 중복 생성을 막는다.
- host 는 대소문자를 구분하지 않고 비교하고, 사용자 이름은 정확히 일치할 때만 같다고 본다.
- 사용자 사전 검사는 `dbUserStatus`(`STABLE`, `CREATING`, `UPDATING`, `SYNCING`, `DELETING`, `DELETED`)를 본다. `user create` 는 `DELETED` 사용자를 중복으로 보지 않고, 같은 사용자가 `DELETING` 이면 종료 코드 3이다.
- `user update` 와 `user delete` 는 대상이 `STABLE` 이 아니면 종료 코드 3이다. 권한이 같아도 `STABLE` 이 아니면 `unchanged` 가 아니라 종료 코드 3이다.
  진행 중인 사용자에게 겹친 요청을 서버가 어떻게 처리하는지 문서에 없어 결과를 예측할 수 없다. 그래서 경고만 하고 요청하는 방식을 쓰지 않고 막는다. 기다렸다가 다시 실행하는 비용이 더 작다.
- 사전 검사 뒤 다른 쓰기가 끼어들면 서버 규칙을 따른다.
- `dbUserId` 가 목록에 없으면 `update`·`delete` 는 종료 코드 3이고, 권한이 이미 같으면 `--yes` 를 줘도 요청하지 않는다.
- `--auth-plugin` 이나 `--tls` 를 주었는데 인스턴스 상세의 `supportAuthenticationPlugin` 이 `false` 면 종료 코드 3이다.
- `user create` 의 비밀번호는 `--password-file` 이나 표준 입력으로만 받고 `--password` 인수는 두지 않는다. 인수는 프로세스 목록과 셸 이력에 남는다. 끝의 줄바꿈 하나(`\n` 이나 `\r\n`)를 지우고 4자 이상 256자 이하인지 본다.
  앞에 BOM(U+FEFF)이 있거나 터미널에서 입력 없이 실행하면 종료 코드 3이다. 비밀번호는 미리보기, 결과, 오류 어디에도 나오지 않는다.
- `user update` 는 `--authority` 만 바꾼다. 목록에서 읽은 현재 TLS 옵션을 함께 보내고 인증 플러그인과 비밀번호는 보내지 않는다. 인스턴스가 인증 플러그인을 지원하지 않으면 TLS 옵션도 보내지 않는다.
  수정 API 의 네 필드가 모두 선택이고 생략한 값이 유지되는지 문서에 없어, TLS 는 현재 값을 보내면 어느 해석이어도 유지된다.
  인증 플러그인 필드는 반대로 보내지 않는다. 콘솔 가이드는 「사용자 인증에 적용할 플러그인을 변경하려면 반드시 Password를 변경해야 합니다.」, 「Password를 입력하지 않으면 변경되지 않습니다.」 라고 적는다.
  비밀번호 없이 플러그인 필드를 보내면 권한 변경이 거절되거나 인증 문자열 없이 `ALTER USER ... IDENTIFIED WITH <plugin>` 이 실행돼 기존 비밀번호로 접속하지 못할 수 있다. 생략하면 플러그인이 유지되는지는 실호출로 확인하지 않았다.
- `user update` 에 `--auth-plugin` 과 비밀번호 입력을 더하지 않는다. 비밀번호 변경 기능이 새로 생기고 `--authority` 가 선택 옵션이 돼 범위가 커지며, 콘솔이 같은 일을 한다.
- 인증 플러그인은 비밀번호를 바꿀 때만 바뀌므로 콘솔에서 바꾼다. 현재 권한이 `CUSTOM` 이면 바꾼 뒤 다시 `CUSTOM` 으로 돌릴 수 없다고 stderr 에 경고한다.
  `CUSTOM` 은 외부 백업 복원으로 생긴 사용자의 권한이라 `--authority` 로는 받지 않는다.
- 권한(`read`, `crud`, `ddl`, `all`)은 인스턴스의 모든 스키마(`*.*`)에 적용된다. 요청에 스키마를 고르는 필드가 없다. 스키마 하나로 좁히려면 DB 에 접속해 `GRANT ... ON <schema>.*` 를 직접 실행해야 하고, 그 권한은 콘솔에 `CUSTOM` 으로 보일 수 있다.
  CLI 는 스키마 단위 SQL 부여 명령을 두지 않는다. DB 에 접속해야 하고 콘솔의 권한 정보와 어긋난다.
- 스키마 이름의 MySQL 예약어 목록은 CLI 가 갖지 않는다. 버전마다 다르고 서버 판정과 어긋날 수 있다. 미리보기는 예약어를 잡지 못한다.
  서버의 예약어 거절이 요청 단계의 봉투 실패인지 작업 실패인지는 실호출로 확인해야 한다.
- 비밀번호 변경, 스키마 하나로 좁히는 권한, 스키마 삭제는 범위 밖이다.

### 파라미터 그룹, 바이너리 로그, 스토리지

- `parameter-group copy`·`set-parameters`·`reset` 과 `binlog purge` 는 응답에 작업이 없어 `--wait` 와 `--timeout` 이 없다. 빈 응답 본문도 성공으로 받는다. 요청이 접수되면 반영된 것으로 보고 `parameter-group get` 이나 `binlog list` 로 확인하라고 안내한다. `copy` 의 `--quiet` 는 새 `parameterGroupId` 를 낸다.
- `parameter-group set-parameters` 는 파라미터 그룹의 값만 바꾼다.
  미리보기는 바뀌는 항목만 전후 값과 적용 유형을 보이고, 값이 이미 같으면 요청하지 않는다. 연결된 DB 인스턴스에는 적용되지 않고 그룹이 `NEED_TO_APPLY` 가 된다. 적용은 콘솔의 유지 관리(「파라미터 그룹 변경 사항 적용」)가 하고, 적용 API 는 재시작을 부를 수 있어 이 명령에 섞지 않는다.
  적용 유형 `FILE` 은 재시작 필요, `BOTH` 는 동적, `SESSION` 은 세션 단위로 풀어 보인다. API 가 뜻을 밝히지 않고 콘솔 가이드의 「고정은 재시작, 동적은 바로 적용」 과 이어 읽은 것이라 「추정」 을 붙인다. `FILE` 은 경고한다.
  `reset` 은 기본값과 다른 항목만 되돌린다.
  `dbVersion` 이 `null` 이고 `dbEngineVersionFamily` 만 있는 그룹이 실제로 있어 `dbVersion` 은 선택 필드다.
- `instance set-parameter-group` 은 `parameterGroupId` 만 보낸다. 엔진 버전이 다르면 종료 코드 3이고, 현재 그룹과 값이 다른 파라미터에 재시작이 필요한 것이 있으면 미리보기에 적는다.
  비교 키는 `parameterId` 다. 두 그룹이 `parameterId` 를 하나도 공유하지 않을 때만 `parameterFileGroup` 과 `fileParameterName` 으로 비교한다.
  `parameterId` 는 그룹 사이에서 같은 값이고 그룹 요청에도 쓰는 키다. 빈 이름만 `fileParameterName` 으로 바꿔 비교하면, 같은 `fileParameterName` 이 다른 파일 그룹에 있을 때 다시 뭉친다.
  파일 전용 파라미터(`user`, `replicate-ignore-db` 등)는 `parameterName` 이 빈 문자열이라 이름으로 비교하면 여러 파라미터가 한 키로 뭉쳐 없는 차이를 냈다. 공공망 실호출에서 값이 같은 두 그룹의 차이는 0개였다.
- `binlog purge --before <파일>` 은 그 파일을 남기고 직전까지 지운다. 파일이 없으면 종료 코드 3이고, 가장 오래된 파일이면 요청하지 않는다.
  미리보기에 지울 파일 수와 크기 합을 보이고 특정 시점 복원이 안 될 수 있다고 경고한다.
- `storage expand --size <GB>` 는 스토리지를 늘리기만 한다. 현재보다 작으면 종료 코드 3이고 2048 GB 를 넘으면 요청 전에 막는다. 같은 크기는 `unchanged` 다. 자동 확장을 쓰고 있으면 끄지 않도록 현재 설정을 함께 보낸다.

### DB 인스턴스 수명주기

- 수명주기 명령은 요청 전에 상태를 확인한다.
- 다음은 종료 코드 3이다: 삭제 보호가 켜진 인스턴스의 `delete`(끄는 명령을 안내), 고가용성 인스턴스의 `restart --force`, 고가용성이 아닌 인스턴스의 `restart --online-failover`, 읽기 복제본(`READ_ONLY_SLAVE`)이 아닌 `promote`, Primary(`MASTER`)가 아닌 `replicate`.
- `create` 는 사양·서브넷·엔진 버전·스토리지 유형이 목록에 있는지와 파라미터 그룹의 엔진 버전을 보고, 없거나 다르면 종료 코드 3이다. 통과하면 미리보기를 낸다.
- `modify` 는 이름, 설명, 포트, 사양, 보안 그룹, 슬로우 쿼리 분석만 받고 현재 값과 다른 항목만 보낸다. `--security-group-id` 는 현재 목록을 대체한다. 파라미터 그룹은 `set-parameter-group` 이 맡고 엔진 버전 업그레이드는 받지 않는다.
- 이미 사용 가능한 `start`, 이미 중지된 `stop`, 같은 값의 삭제 보호 변경과 `modify` 는 `unchanged` 로 요청하지 않는다. 외부 접속 허용 여부는 응답에 없어 비교하지 않고 서버에 맡긴다.
  `start`·`stop` 의 그 밖의 상태 불일치는 허용 상태가 문서에 없어 경고 뒤 서버에 맡긴다.
- `restart --force` 는 다른 재시작 옵션과 함께 쓸 수 없다. `restart --force` 와 삭제 보호 변경은 응답에 작업이 없어 `--wait` 가 없다.
- 콘솔 가이드에 따르면 강제 재시작은 10분간 정상 종료를 기다린 뒤 가상 머신을 다시 켠다. Primary 를 삭제하면 같은 복제 그룹의 Standby 와 읽기 복제본도 삭제되고, 승격은 되돌릴 수 없다.
- 응답 본문 없는 쓰기(`parameter-group set-parameters`·`reset`, 삭제 보호 변경)가 HTTP 5xx 나 본문 없는 오류로 끝나면 대상을 다시 읽어 요청한 값이 모두 반영됐는지 본다.
  반영됐으면 종료 코드 0과 stderr 경고(`--json` 의 `verifiedAfterError: true`)로, 반영되지 않았거나 다시 읽기도 실패하면 오류로 끝낸다.
  `set-parameters --yes` 가 API 오류 80500(5xx)으로 끝났지만 값은 반영된 일이 있었다. 작업(`jobId`)을 받는 쓰기는 명령마다 확인할 값이 달라 다시 읽지 않고 작업 조회와 목록 확인을 안내한다.
- `instance create` 의 DB 사용자 비밀번호는 `user create` 와 같은 규칙으로 받고 미리보기에도 싣지 않는다.
- 유지 관리는 `instance maintenances` 목록 조회만 있고 실행·예약·삭제는 콘솔에서 한다.
  실행·예약 API 는 `configId` 와 문자열 `payload` 를 요구하는데 목록 항목에는 `configId` 가 없고 `payload` 는 객체다. 출처와 형식이 문서에 없고 공공망 목록이 비어 실측하지 못했다. 추측해 보내면 재시작 작업이 잘못 일어날 수 있다.
- `instance rebuild` 는 `FAILED_MASTER`, `CANDIDATE_MASTER`, `READ_ONLY_SLAVE` 에만 한다. 정상 Primary(`MASTER`)는 종료 코드 3으로 막는다. 재구축은 대상의 모든 데이터베이스를 지우고 Primary 에서 다시 만든다.
  `ha repair`·`split` 은 장애 조치된 Primary 가 아니면 경고만 한다.
- `instance create` 등 수명주기 쓰기의 요청 본문과 응답은 문서 기준이고 반영 요청은 실호출하지 않았다.

### 백업, 복원, 파일 내보내기

- 복원 명령(`backup restore`, `restore point-in-time`, `restore from-object-storage`)은 원본을 바꾸지 않고 새 DB 인스턴스를 만든다. 지정한 항목만 본문에 담고 나머지는 서버가 원본 값으로 채운다. 미리보기는 지정하지 않은 항목을 「원본과 같음」 으로 보인다. CLI 가 원본 사양을 읽어 채우지 않는다. 서버가 채우므로 중복 구현이고, 읽은 값과 서버 값이 어긋날 수 있다.
- 시점 복원의 `--time` 은 시간대가 있는 ISO 8601 이어야 하고 `restoration-info` 의 범위 밖이면 종료 코드 3이다. 없으면 서버가 가장 최근 시점을 쓴다. 범위를 서버에 맡기면 작업이 실패하기까지 새 인스턴스 생성 시간이 낭비된다.
- 바이너리 로그 복원은 `--backup-id`, `--binlog-file`, `--binlog-position` 을 모두 받아야 한다. 백업 ID 만으로 하는 복원은 `backup restore` 가 맡는다.
- `backup create` 는 방식(`full`, `snapshot`, `incremental`)에 따라 `--instance` 와 `--base-backup` 중 하나만 받고, 맞지 않으면 종료 코드 3이다.
- `backup-info update` 는 현재 값과 다른 항목만 보내고 모두 같으면 요청하지 않는다. 스케줄은 현재 값의 모양을 몰라 지정하면 그대로 보낸다. 보관 기간을 줄이면 경고한다.
- 오브젝트 스토리지에서 복원은 원본이 없어 사양·포트·파라미터 그룹·서브넷·가용성 영역·스토리지·백업 설정을 모두 필수로 받는다.
- 오브젝트 스토리지 API 비밀번호(`backup export`, `restore from-object-storage`, `certificate export`, `log-file export`)는 `--password-file` 이나 표준 입력으로만 받고(`--password` 없음) 미리보기·결과·오류 어디에도 담지 않는다. 테넌트 ID 는 32자리 16진수가 아니면 종료 코드 3이다.
- `log-file get` 은 한 번에 65533바이트까지만 받는다. 표준 출력은 제어 문자를 치환하고, `--output-file` 은 새 파일에 `0600` 으로 쓰며 이미 있으면 종료 코드 3이다. 한도에 닿으면 잘렸을 수 있다고 안내하고 `log-file export` 를 권한다. API 에 오프셋이 없어 나눠 받아 이을 수 없다.
- 인증서 내보내기의 API 경로는 `/certificates/upload` 다. 개인 키(`key`) 유형을 내보내면 경고한다.
- 백업·복원·로그 쓰기 요청 본문과 응답, 로그 목록의 `logFileTypes`(배열을 쉼표로 이음) 모양은 문서 기준이고 실호출로 확인하지 않았다.

### 알림, 보안 그룹, 모니터링

- 알림 그룹·사용자 그룹·이벤트 구독의 `update` 는 현재 값을 읽어 지정한 항목만 바꾼 전체를 보낸다. 지정한 값이 이미 같으면 요청하지 않는다.
  문서가 수정 본문의 기본값을 꺼짐·빈 목록으로 적어, 생략하면 서버가 감시 대상이나 수신자를 조용히 지워 알림이 멈출 수 있다.
  읽고 쓰는 사이의 다른 변경은 덮어쓴다.
- 보안 그룹 규칙 수정도 같은 까닭으로 지정하지 않은 항목을 현재 규칙에서 채워 보낸다.
- 목록은 `--add-*`, `--remove-*` 로 더하고 뺀다. 통째로 바꾸는 옵션만 두면 하나를 더하려다 나머지를 지운다. 같은 값을 더하면서 빼거나 없는 값을 빼면 종료 코드 3이다.
- 감시 대상 DB 인스턴스, 사용자 그룹, 프로젝트 멤버, 이벤트 코드, 파라미터 그룹의 엔진 버전은 요청 전에 있는지 확인하고, 없으면 종료 코드 3이다. 같은 이름의 그룹이 있으면 만들기 전에 종료 코드 3이다.
- 알림이 가지 않는 설정(비활성, 이메일과 SMS 모두 끔, 감시 대상이나 수신자 없음)은 `get` 과 쓰기 미리보기에서 stderr 로 경고한다. 만드는 중간 상태이거나 일부러 끄는 경우가 있어 막지는 않는다.
  사용자 그룹 `delete` 는 그 그룹을 쓰는 알림 그룹과 이벤트 구독을 먼저 찾아 경고한다. 알림 그룹 상세를 하나씩 읽어 미리보기가 느리다.
  2026-11-16 실사용에서 real DB 의 알림 그룹이 dev 기본 그룹 하나뿐이고 감시 대상이 비어 저장 공간 가득 참을 알리지 못했다.
- 응답 본문이 없는 삭제·수정은 오류로 끝나면 목록이나 상세를 다시 읽어 반영 여부를 확인한다. 삭제는 목록 전체를 읽어 대상이 없을 때만 반영으로 본다. 보안 그룹 규칙 쓰기는 작업(`jobId`)을 돌려주므로 `--wait` 를 쓴다.
- 보안 그룹 규칙의 포트는 `3306`(특정), `3306-3310`(범위), `db`(DB 수신 포트), `all`(전체) 중 하나이고 한도(3306 이상 65535 이하)를 요청 전에 검사한다. 특정 포트(`PORT` 유형)는 `minPort` 와 `maxPort` 를 같은 값으로 보낸다.
  모든 주소(`0.0.0.0/0`, `::/0`)에서 들어오는 규칙은 경고한다.
- 지표·이벤트 조회의 시각(`--from`, `--to`)은 시간대가 있는 ISO 8601 이고 요청에는 `+09:00`(콜론 있음)으로 바꿔 보낸다. 서버는 `+0900` 을 80400 으로 거절한다. `--last <m|h|d>` 는 지금까지의 기간이다. 시작이 종료보다 늦으면 종료 코드 3이다.
- 알림·보안 그룹·모니터링 쓰기 본문과 `measureNames`, 규칙 삭제의 `ruleIds`, 포트 유형별 `minPort`·`maxPort` 처리는 문서에 모양이 없어 실호출로 확인하지 못했다.
