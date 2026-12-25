# Log & Crash 설계

`nhncloud logncrash` 는 로그 검색, 대량 추출, 남은 조회 토큰 확인, 로그 전송을 한다.

| 명령 | 하는 일 |
|---|---|
| `search` | Search v3 를 커서로 넘기며 로그를 검색한다([ADR-024](../../adr/024-logncrash-search-v3.md)) |
| `export` | v3 scroll 로 대량 추출하고 조회 상태별로 결과 파일을 보존한다 |
| `available-token` | 남은 조회 토큰과, 양수가 될 때까지의 추정 대기 시간을 보인다 |
| `send` | collector 로 로그를 보낸다([ADR-014](../../adr/014-logncrash-collector-host.md)) |

검색은 공통 UAK 의 OAuth 토큰과 `logncrash.appkey` 를 쓰고, 전송은 appkey 만 쓴다.
사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/logncrash.md)에 있다.

## 조회 흐름

검색은 상대시간과 절대시간을 UTC 범위로 정규화한다.
검색 기간의 상한은 고정값이 아니어서 `export` 는 API 제한에 맞게 기간과 페이지를 나눈다([ADR-030](../../adr/030-logncrash-search-range-adaptive-split.md)).

## 조회 토큰과 횟수 제한

- 검색과 export 는 각 검색 요청 직전에 조회 토큰 잔량을 확인한다([ADR-036](../../adr/036-logncrash-available-token-preflight.md)).
- 잔량이 0 이하면 검색 요청을 보내지 않고 API 오류로 끝내며, 관측한 회복 속도로 추정 대기 시간을 안내한다.
- 잔량 조회가 실패해도 검색 요청을 보내지 않고 원래 오류를 전달한다.
- 양수 잔량은 다음 요청의 비용까지 충분하다는 보장이 아니다. 동시 소비로 실제 요청이 429를 반환할 수 있다.
- CLI 는 자동으로 기다리거나 다시 시도하지 않는다([ADR-032](../../adr/032-logncrash-rate-limit.md)).

## 결과 파일 보존

export 가 중간에 멈추면 받은 결과를 보존하고, 실패한 다음 요청을 성공으로 숨기지 않는다.
조회를 마친 결과는 최종 파일 교체에 실패해도 삭제하지 않는다([ADR-034](../../adr/034-logncrash-export-completed-result-preservation.md)).

| 남는 파일 | 상태 |
|---|---|
| `.partial` | 조회 중 실패했다 |
| `.unfinalized` | 조회는 마쳤지만 JSON 배열을 닫지 못했다 |
| `.complete` | 형식까지 완성했지만 최종 경로로 바꾸지 못했다 |

복구 파일은 실행별 고유 경로를 쓰며 뒤의 성공 실행이 자동으로 삭제하지 않는다.

## 확인 기준

- `logncrash search --query ... --from ... --to ... --json` 이 v3 API 에서 실제 로그를 반환하고, 다음 페이지가 있으면 `nextCursor` 를 담는다.
- `logncrash export` 는 조회를 마친 결과를 최종 파일 교체 실패 때문에 삭제하지 않는다.
- 검색과 export 는 조회 토큰이 0 이하면 검색 요청을 보내지 않고 추정 대기 시간을 안내한다.
