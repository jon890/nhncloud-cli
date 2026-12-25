# NHN Container Service 설계

`nhncloud ncs` 는 세 리소스를 조회·생성·삭제하고 실행을 제어한다.

| 리소스 | 뜻 |
|---|---|
| `template` | 컨테이너 실행 설계도 |
| `workload` | 설계도를 실행한 것 |
| `malware` | 악성코드 검사 |

Deploy 와 같은 OAuth 토큰을 쓰고 appkey 는 요청 경로에 넣는다. region 은 `kr1`, `kr3` 다([ADR-020](../../adr/020-ncs-container-service-api.md)).
사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/ncs.md)에 있다.

## 규칙

- template 을 기준으로 workload 를 만들고 관찰한다.
- workload 생성은 비동기(`Pending` → `Running`)라 `create --wait` 로 Running 까지 기다린다. 기본은 바로 끝난다.
- 복잡한 생성·변경은 `--file <json>` 입력이 기본이다. `loadBalancing`·`autoScaler`·`schedule`·`containers` 가 깊게 중첩돼 옵션으로 펼치지 않는다.
  파일 크기, JSON 형태, 경로 안전성을 확인한 뒤 요청한다.
- 목록 조회는 `--page`·`--size` 를 내어 결과가 잘린 것을 모른 채 지나가지 않게 한다.
  `workload schedule-history` 는 지원 여부를 확인하지 못해 옵션을 내지 않았다. 예약 이력이 많으면 첫 페이지만 올 수 있다.
- 2026-10-21 기준 공식 문서가 내놓은 region 만 지원한다. 다른 region 은 실제 200 응답이나 문서 갱신을 확인한 뒤 더한다.

## logs 와 events 의 시간 필터

`workload logs` 와 `workload events` 의 `--from`·`--to` 는 시간대를 담은 RFC3339 와 상대시간을 받는다.

- 두 값을 같은 기준 시각으로 계산해 UTC 초 단위 `Z` 로 바꿔 보낸다. 형식 오류와 뒤바뀐 범위는 인증 전에 입력 오류로 끝난다.
- 시간대 없는 절대시간은 실행 환경마다 뜻이 달라져 받지 않는다.
- 두 옵션을 모두 생략하면 API 기본 기간을 지키려고 쿼리를 더하지 않는다.

근거(2026-07-27 조회 실측): 공식 문서는 시간 쿼리 형식을 적지 않는다. 생략과 UTC `Z` 는 성공했고, 시간대 오프셋, 유닉스 시각, 상대시간 원문은 서버 내부 오류였다. `logs` 와 `events` 가 같았다.
`ky` 는 오프셋의 `+` 를 바르게 인코딩하므로 URL 인코딩 문제가 아니다.

| 고르지 않은 안 | 까닭 |
|---|---|
| 입력을 그대로 전달 | 문서상 맞아 보이는 값이 서버 오류가 되어 에이전트가 원인을 판정할 수 없다 |
| 시간 옵션 제거 | 기간 조회 기능과 기존 CLI 호환성을 잃는다 |
| `events` 만 고치기 | 같은 제약과 상대시간 예시를 가진 `logs` 가 계속 실패한다 |
