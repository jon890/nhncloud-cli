# CloudTrail 명령 안내

`cloudtrail search`는 기간 안의 CloudTrail 이벤트를 조회한다. 누가 언제 리소스를 바꿨는지 확인할 때 쓴다.
조회만 하며 일반망과 공공망 profile을 모두 지원한다.

## 인증과 설정

CloudTrail `appkey`와 profile 공통 UAK가 함께 필요하고, UAK에 `CloudTrail:EventLog.List` 권한이 있어야 한다.

```bash
nhncloud configure --cloudtrail-appkey <appkey>
```

- profile의 `cloudtrail.appkey`에 저장한다. 연결 테스트 없이 저장하므로 잘못된 앱키는 `cloudtrail search`에서 드러난다.
- 대화형 `configure`는 CloudTrail 앱키를 묻지 않는다.
- 공공망은 profile의 `"environment": "gov"`로 고른다. `--region`은 없다.
- `doctor`는 앱키가 설정됐는지만 알리고 연결은 확인하지 않는다.

## 조회

```bash
nhncloud cloudtrail search --from 1d --to now
nhncloud cloudtrail search --from 2026-01-01T00:00:00+09:00 --to 2026-01-02T00:00:00+09:00 --event-id <event-id>
nhncloud cloudtrail search --from 7d --to now --member user@example.com --limit 100 --json
```

| 옵션 | 뜻 |
|---|---|
| `--from`, `--to` (필수) | 초·시간대를 포함한 ISO8601 또는 상대시간(`1h`, `30m`, `2d`, `now`). `logncrash search`와 같은 형식이다 |
| `--event-id <id>` | 이벤트 ID 조건. 없으면 요청에서 뺀다 |
| `--member <value>` | 이벤트를 일으킨 회원. 이메일은 NHN Cloud 회원, UUID는 `idNo`, 그 밖의 값은 IAM 회원의 `userCode`로 보낸다 |
| `--limit <n>` | 페이지 크기. 기본 20, 1~1000 |
| `--page <n>` | 페이지 번호. **첫 페이지는 0**이고 기본 0이다 |
| `--profile <name>` | 사용할 profile |

다음 페이지가 있으면 stderr에 `--page <n>` 안내를 낸다. 모든 페이지를 자동으로 읽지 않는다.

## 출력

- 기본 표의 칸은 시각(KST), 이벤트 ID, 요청자 이름, 요청자 IP, 대상이다. 대상은 대상 회원의 이름이고, 값이 없으면 `-`다. 대상이 회원이 아닌 이벤트는 `--json`에서 확인한다.
- `--json`은 응답 전체를 낸다. 이벤트는 `.page.content[]`다. 조회에 쓴 앱키와 UAK가 응답에 들어 있으면 그 값만 `<appkey>`처럼 가린다.
  이벤트의 `appKey`, `request`, `response`에는 다른 서비스의 앱키나 요청 내용이 들어 있을 수 있으므로 원문을 공유하기 전에 확인한다.
- `--quiet`는 이벤트 ID(`eventId`)를 한 줄에 하나씩 낸다. 이벤트마다 고유한 값이 아니므로 같은 ID가 여러 번 나올 수 있다.

```bash
nhncloud cloudtrail search --from 1d --to now --json | jq '.page.content[]'
```

## 실패할 때

| 상황 | 종료 코드 | 대처 |
|---|---|---|
| 옵션 누락·형식 오류, `--from`이 `--to`보다 늦음 | 3 | 요청을 보내지 않았다. 옵션을 고친다 |
| `cloudtrail` appkey나 UAK 없음 | 4 | 요청을 보내지 않았다. `configure`로 설정한다 |
| HTTP 401, 403 | 1 | `CloudTrail:EventLog.List` 권한을 확인한다 |
| API가 실패를 알림 | 1 | 메시지와 `resultCode`를 본다. `40001`은 앱키 오류다 |

앱키 오류(`40001`)나 HTTP 401, 403이 아닌데 `--event-id` 없이 조회가 실패하면 `--event-id`를 넣어 다시 실행한다. API 문서에서는 필수 값이며, 없이 조회되는지는 확인하지 못했다.
`--member`에 이메일을 준 조회가 결과를 내지 않으면, API에 보내는 회원 유형 값이 확인되지 않았다는 점을 고려한다.
응답 형태도 정상 앱키로 확인하지 못했으므로, 표의 칸이 모두 `-`이면 `--json`으로 원문을 확인한다.
