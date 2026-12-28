# CloudTrail 설계

`nhncloud cloudtrail search` 는 기간 안의 CloudTrail 이벤트를 조회한다.

인프라 설정이 예상과 다르게 바뀌었을 때 누가 언제 바꿨는지 콘솔을 열지 않고 터미널에서 확인하는 것이 목적이다.
일반망과 공공망 profile 을 모두 지원한다.
사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/cloudtrail.md)에 있다.

범위는 이벤트 조회 하나다. 모든 페이지를 자동으로 읽는 옵션, 정렬 옵션, v1.0 API 는 없다.

## API 근거

[CloudTrail API 가이드](https://docs.nhncloud.com/ko/Governance%20&%20Audit/CloudTrail/ko/api-guide/)의 v2.0 이벤트 조회를 쓴다.

- `POST /cloud-trail/v2.0/appkeys/{appKey}/events/search`
- 인증은 profile 의 `cloudtrail.appkey`(요청 경로)와 공통 UAK 정적 헤더(`X-TC-AUTHENTICATION-ID`, `X-TC-AUTHENTICATION-SECRET`)다. 토큰을 교환하지 않는다. 필요한 권한은 `CloudTrail:EventLog.List` 다.
- 응답은 `body` 가 아니라 `header` 와 나란히 `page` 가 오고 이벤트는 `page.content[]` 다. 문서는 HTTP 상태가 항상 200 이고 `header` 로 판정한다고 적는다. 오류 코드 표는 없다.

### 호스트

문서에 host 가 없다.
2026-12-28 에 자격증명 없이 앱키 자리에 `dummy` 를 넣어 아래 두 주소를 호출했고, 둘 다 HTTP 200 과 `resultCode 40001`(`AppKey is Invalid`)을 돌려줬다. 일반망에서 없는 경로는 HTTP 404 `URL Not Found` 였다.

| 망 | host |
|---|---|
| 일반망 | `cloud-trail.api.nhncloudservice.com` |
| 공공망 | `cloud-trail.api.gov-nhncloudservice.com` |

## 흐름

```mermaid
flowchart TD
  A[옵션 검증] -->|--from, --to 누락, 형식 오류, from 이 to 보다 늦음, 범위 밖| E3[종료 코드 3, 요청 없음]
  A --> B[profile, cloudtrail appkey, 망, UAK 해석]
  B -->|설정 없음| E4[configure 안내, 종료 코드 4, 요청 없음]
  B --> C[이벤트 조회 요청 한 번, 재시도 없음]
  C -->|HTTP 401, 403| P[권한 안내, 종료 코드 1]
  C -->|header 실패| F[서버 메시지와 resultCode, 종료 코드 1]
  C -->|page.content 가 배열이 아님| S[형식 오류, 종료 코드 1]
  C --> O[출력, 다음 페이지가 있으면 stderr 안내]
```

## 요청

- `--from`, `--to` 는 `logncrash search` 와 같은 입력 형식과 해석 함수를 쓴다. 문서 예시의 모양대로 UTC(`2019-09-01T02:00:00.000Z`)로 바꿔 보낸다. 없는 날짜는 다른 날로 넘기지 않고 거절한다.
  최대 기간 제한은 문서에 없어 만들지 않는다.
- `--event-id` 가 없으면 본문에서 `eventId` 를 뺀다. 문서 표에서는 필수라서, 이때 조회가 실패하면 서버 메시지와 함께 `--event-id` 를 넣어 다시 해 보라고 안내한다. 앱키 오류(40001)에는 붙이지 않는다.
- `--member` 는 값의 모양으로 정한다.

  | 값 | 보내는 `member` |
  |---|---|
  | 이메일 | `{ "memberType": "TOAST", "emailAddress": ... }` |
  | UUID | `{ "idNo": ... }` |
  | 그 밖 | `{ "memberType": "IAM", "userCode": ... }` |

  문서는 NHN Cloud 회원의 `memberType` 을 표에서는 `NHN Cloud`, 요청 예제 주석에서는 `TOAST` 로 적는다. 예제를 따라 `TOAST` 를 보내며 확인하지 못한 값이다.
- `--limit` 은 1~1000(기본 20), `--page` 는 0 부터(기본 0)다. `sortBy` 는 보내지 않는다.

## 출력

- 표는 시각(KST), 이벤트 ID, 요청자 이름, 요청자 IP, 대상이다. 대상은 `eventTarget.targetMembers` 의 이름이고, 문서의 표(객체)와 예제(배열)가 달라 둘 다 받는다. 값이 없으면 `-` 다.
- 문서의 표와 예제가 필드 타입에서 어긋나는 곳이 있어 이벤트 항목의 타입은 단언하지 않는다. 표에 쓰지 않는 필드가 달라도 조회는 성공하고, `page.content` 가 배열이 아닐 때만 형식 오류다.
- `eventTime` 예시(`2019-11-01T10:31:49.348+0000`)는 시간대에 콜론이 없어 그대로 읽는 것을 테스트로 고정한다.
- `--json` 은 응답 전체(`header`, `page`)를 낸다. 이벤트의 `appKey`, `request`, `response` 에 이 요청에 쓴 앱키나 UAK 가 들어 있으면 그 값만 `<appkey>` 처럼 가리고 구조와 나머지 값은 그대로 둔다.
  다른 서비스의 앱키는 어느 리소스의 이벤트인지 알려 주는 값이라 가리지 않는다.
- `--quiet` 는 이벤트 ID(`eventId`)를 한 줄에 하나씩 낸다. 표의 「이벤트 ID」 칸과 같은 값이며, 이벤트 하나를 가리키는 고유 값이라고 보지 않는다.
- 다음 페이지가 있으면(`page.last` 가 false, 없으면 `page.totalPages` 로 판단) stderr 로 알린다.

## 오류와 비밀값

- HTTP 401, 403 은 공통 처리의 종료 코드 2 가 아니라 1 로 끝내고 필요한 권한을 알린다(이슈 #166).
- 권한 오류의 `resultCode` 를 몰라 코드를 추측해 나누지 않는다. 앱키 오류가 아닌 `header` 실패에는 필요한 권한을 함께 알린다.
- ky 의 오류 메시지는 앱키가 든 요청 URL 을 담으므로 그대로 내지 않는다. 서버 메시지와 원인 메시지에서도 URL, 앱키, UAK 를 가린다.
- 응답이 JSON 이 아니면 파싱 오류의 메시지를 내지 않고 형식 오류만 알린다. 그 메시지는 본문을 잘라 담아 비밀값의 일부가 남을 수 있다.

## 설정과 진단

`nhncloud configure --cloudtrail-appkey <key>` 는 정상 응답을 실호출로 확인하지 못해 연결 테스트 없이 저장한다.
대화형 `configure` 는 DNS Plus 처럼 CloudTrail 앱키를 묻지 않는다.

`nhncloud doctor` 는 로컬 자격증명 파일만 읽어 `cloudtrail.appkey` 설정 여부를 알린다. `--check-connection` 을 줘도 CloudTrail 연결은 확인하지 않는다.

## 확인하지 못한 것

- 정상 앱키와 UAK 로 받은 응답의 실제 형태
- `eventId` 없이 전체 조회가 되는지
- `memberType` 이 `TOAST` 인지 `NHN Cloud` 인지
- 조회 기간의 최대 길이와 보관 기간 제한
- 권한이 없을 때의 HTTP 상태와 `resultCode`

표에서 쓰는 응답 필드 이름(`eventTime`, `eventId`, `userName`, `userIp`, `eventTarget.targetMembers[].name`)은 공식 가이드의 응답 예제와 같다(2026-12-28 확인).
테스트의 응답 fixture 는 공식 예제를 그대로 옮긴 것이 아니라 같은 구조로 만든 것이다.
첫 실호출에서 표의 칸이 `-` 로 나오면 `--json` 의 필드 이름을 먼저 대조한다.
