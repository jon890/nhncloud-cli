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

profile 공통 UAK 토큰을 `X-NHN-AUTHORIZATION: Bearer` 헤더로, `rds-mysql.appkey` 를 `X-TC-APP-KEY` 헤더로 보낸다.
망은 profile `environment` 로, region 은 `--region`(기본 `kr1`)으로 고른다([ADR-046](../../adr/046-rds-mysql-v3-static-auth.md), [ADR-051](../../adr/051-rds-mysql-v4-uak-token.md)).

일반망은 `kr1`, `kr2`, `jp1`, 공공망은 `kr1` 만 받는다. 다른 region 은 자격증명을 읽은 뒤, API 호출 전에 종료 코드 3으로 끝난다.

## 조회

- `instance list` 로 DB 인스턴스 ID 를 찾아 `schema list` 와 `user list` 에 넘긴다. `user list` 의 `dbUserId` 는 `user update` 와 `user delete` 에 넘긴다.
- `instance create` 에 넣을 ID 는 `flavor list`, `db-version list`, `storage types`, `subnet list`, `availability-zone list`, `project regions`, `project members` 로 찾는다.
- ID 인수(`<db-instance-id>`, `<db-user-id>`, `<job-id>`)는 UUID 만 받고 이름은 해석하지 않는다. 같은 이름의 사용자가 host 마다 있을 수 있기 때문이다. 형식이 틀리면 자격증명을 읽기 전에 종료 코드 3으로 끝난다.
- DB 인스턴스 목록과 스키마·사용자 목록에는 페이지가 없어 한 번의 응답을 그대로 낸다. `parameter-group list` 와 `backup list` 는 `--page`, `--size` 를 받고, 전체 개수가 더 많으면 stderr 에 안내한다. 빈 목록도 성공이다.

## RDS for MySQL 쓰기

모든 쓰기 명령은 같은 흐름을 따른다([ADR-047](../../adr/047-rds-mysql-write-preview-and-job-wait.md), [ADR-051](../../adr/051-rds-mysql-v4-uak-token.md), [ADR-054](../../adr/054-rds-mysql-groups-monitoring.md)).
`--yes` 가 없으면 미리보기이고, 비동기 작업은 `--wait` 로 완료까지 기다린다.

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

### DB 스키마와 DB 사용자

- 스키마 이름, 사용자 이름, host 의 형식은 자격증명을 읽기 전에 검사하고 틀리면 종료 코드 3이다. 규칙은 공식 문서의 제약을 따르며 MySQL 예약어인지는 서버가 판정한다.
- 미리보기와 반영은 같은 사전 검사를 한다. 같은 이름의 스키마나 같은 `이름@host` 사용자가 있으면 종료 코드 3이다. 결과를 모르는 실패 뒤 같은 명령을 다시 실행하면 이 검사가 중복 생성을 막는다.
- host 는 대소문자를 구분하지 않고 비교하고, 사용자 이름은 정확히 일치할 때만 같다고 본다.
- 사용자 사전 검사는 `dbUserStatus` 를 본다. `user create` 는 `DELETED` 사용자를 중복으로 보지 않고, 같은 사용자가 `DELETING` 이면 종료 코드 3이다.
- `user update` 와 `user delete` 는 대상이 `STABLE` 이 아니면 종료 코드 3이다. 권한이 같아도 `STABLE` 이 아니면 `unchanged` 가 아니라 종료 코드 3이다.
- `--auth-plugin` 이나 `--tls` 를 주었는데 인스턴스 상세의 `supportAuthenticationPlugin` 이 `false` 면 종료 코드 3이다.
- `user create` 의 비밀번호는 `--password-file` 이나 표준 입력으로만 받는다. 끝의 줄바꿈 하나(`\n` 이나 `\r\n`)를 지우고 4자 이상 256자 이하인지 본다.
  앞에 BOM(U+FEFF)이 있거나 터미널에서 입력 없이 실행하면 종료 코드 3이다. 비밀번호는 미리보기, 결과, 오류 어디에도 나오지 않는다.
- `user update` 는 `--authority` 만 바꾼다. 목록에서 읽은 현재 TLS 옵션을 함께 보내고 인증 플러그인과 비밀번호는 보내지 않는다. 인스턴스가 인증 플러그인을 지원하지 않으면 TLS 옵션도 보내지 않는다.
- 인증 플러그인은 비밀번호를 바꿀 때만 바뀌므로 콘솔에서 바꾼다. 현재 권한이 `CUSTOM` 이면 바꾼 뒤 다시 `CUSTOM` 으로 돌릴 수 없다고 stderr 에 경고한다.
- 권한(`read`, `crud`, `ddl`, `all`)은 인스턴스의 모든 스키마에 적용된다. 스키마 하나로 좁히려면 DB 에 접속해 `GRANT ... ON <schema>.*` 를 직접 실행해야 하고, 그 권한은 콘솔에 `CUSTOM` 으로 보일 수 있다.
- 비밀번호 변경, 스키마 하나로 좁히는 권한, 스키마 삭제는 범위 밖이다.

### 파라미터 그룹, 바이너리 로그, 스토리지

- `parameter-group copy`·`set-parameters`·`reset` 과 `binlog purge` 는 응답에 작업이 없어 `--wait` 와 `--timeout` 이 없다. 요청이 접수되면 반영된 것으로 보고 `parameter-group get` 이나 `binlog list` 로 확인하라고 안내한다. `copy` 의 `--quiet` 는 새 `parameterGroupId` 를 낸다.
- `parameter-group set-parameters` 는 파라미터 그룹의 값만 바꾼다.
  미리보기는 바뀌는 항목만 전후 값과 적용 유형을 보이고, 값이 이미 같으면 요청하지 않는다. 연결된 DB 인스턴스에는 적용되지 않으며 재시작이 필요한 파라미터(`applyType` `FILE`, 추정)는 경고한다.
  `reset` 은 기본값과 다른 항목만 되돌린다.
- `instance set-parameter-group` 은 `parameterGroupId` 만 보낸다. 엔진 버전이 다르면 종료 코드 3이고, 현재 그룹과 값이 다른 파라미터에 재시작이 필요한 것이 있으면 미리보기에 적는다.
- `binlog purge --before <파일>` 은 그 파일을 남기고 직전까지 지운다. 파일이 없으면 종료 코드 3이고, 가장 오래된 파일이면 요청하지 않는다.
  미리보기에 지울 파일 수와 크기 합을 보이고 특정 시점 복원이 안 될 수 있다고 경고한다.
- `storage expand --size <GB>` 는 현재보다 작으면 종료 코드 3이고 2048 GB 를 넘으면 요청 전에 막는다. 같은 크기는 `unchanged` 다. 자동 확장을 쓰고 있으면 현재 설정을 함께 보낸다.

### DB 인스턴스 수명주기

- 수명주기 명령은 요청 전에 상태를 확인한다([ADR-052](../../adr/052-rds-mysql-instance-lifecycle.md)).
- 다음은 종료 코드 3이다: 삭제 보호가 켜진 인스턴스의 `delete`, 고가용성 인스턴스의 `restart --force`, 고가용성이 아닌 인스턴스의 `restart --online-failover`, 읽기 복제본이 아닌 `promote`, Primary 가 아닌 `replicate`.
- `create` 는 사양·서브넷·엔진 버전·스토리지 유형이 목록에 있는지와 파라미터 그룹의 엔진 버전을 본 뒤 미리보기를 낸다.
- 이미 사용 가능한 `start`, 이미 중지된 `stop`, 같은 값의 삭제 보호 변경과 `modify` 는 `unchanged` 로 요청하지 않는다.
- `restart --force` 와 삭제 보호 변경은 응답에 작업이 없어 `--wait` 가 없다.
- 응답 본문 없는 쓰기(`parameter-group set-parameters`·`reset`, 삭제 보호 변경)가 HTTP 5xx 로 끝나면 대상을 다시 읽어, 모두 반영됐으면 종료 코드 0과 stderr 경고로, 아니면 오류로 끝낸다.
- `instance create` 의 DB 사용자 비밀번호는 `user create` 와 같은 규칙으로 받고 미리보기에도 싣지 않는다.
- 유지 관리는 `instance maintenances` 목록 조회만 있고 실행·예약은 콘솔에서 한다.
- `instance rebuild` 는 정상 Primary(`MASTER`)를 종료 코드 3으로 막는다. `ha repair`·`split` 은 장애 조치된 Primary 가 아니면 경고만 한다.

### 백업, 복원, 파일 내보내기

- 복원 명령(`backup restore`, `restore point-in-time`, `restore from-object-storage`)은 새 DB 인스턴스를 만든다([ADR-053](../../adr/053-rds-mysql-backup-restore.md)). 지정한 항목만 본문에 담고 나머지는 서버가 원본 값으로 채운다.
- 시점 복원의 `--time` 은 시간대가 있는 ISO 8601 이어야 하고 `restoration-info` 의 범위 밖이면 종료 코드 3이다.
- 오브젝트 스토리지에서 복원은 원본이 없어 사양·포트·파라미터 그룹·서브넷·가용성 영역·스토리지·백업 설정을 모두 받는다.
- 오브젝트 스토리지 API 비밀번호(`backup export`, `restore from-object-storage`, `certificate export`, `log-file export`)는 `--password-file` 이나 표준 입력으로만 받고 어떤 출력에도 담지 않는다. 테넌트 ID 는 32자리 16진수가 아니면 종료 코드 3이다.
- `log-file get` 은 한 번에 65533바이트까지만 받는다. 표준 출력은 제어 문자를 치환하고, `--output-file` 은 새 파일에 `0600` 으로 쓰며 이미 있으면 종료 코드 3이다.

### 알림, 보안 그룹, 모니터링

- 알림 그룹·사용자 그룹·이벤트 구독의 `update` 는 현재 값을 읽어 지정한 항목만 바꾼 전체를 보낸다. 응답 본문 없는 PUT 이 생략한 필드를 기본값으로 바꿀 수 있기 때문이다([ADR-054](../../adr/054-rds-mysql-groups-monitoring.md)).
- 목록은 `--add-*`, `--remove-*` 로 더하고 뺀다. 같은 값을 더하면서 빼거나 없는 값을 빼면 종료 코드 3이다.
- 알림이 가지 않는 설정(비활성, 이메일과 SMS 모두 끔, 감시 대상이나 수신자 없음)은 `get` 과 쓰기 미리보기에서 stderr 로 경고한다. 사용자 그룹 `delete` 는 그 그룹을 쓰는 알림 그룹과 이벤트 구독을 먼저 찾아 경고한다.
- 응답 본문이 없는 삭제·수정은 오류로 끝나면 목록이나 상세를 다시 읽어 반영 여부를 확인한다. 보안 그룹 규칙 쓰기는 작업(`jobId`)을 돌려주므로 `--wait` 를 쓴다.
- 지표·이벤트 조회의 시각(`--from`, `--to`)은 시간대가 있는 ISO 8601 이고 요청에는 `+09:00`(콜론 있음)으로 바꿔 보낸다. `--last 1h` 는 지금까지의 기간이다.
