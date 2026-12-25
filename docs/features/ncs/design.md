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
- workload 생성은 비동기라 `create --wait` 로 Running 까지 기다린다.
- 복잡한 생성·변경은 `--file <json>` 입력이 기본이다. 파일 크기, JSON 형태, 경로 안전성을 확인한 뒤 요청한다.
- logs 와 events 의 시간 필터는 Log & Crash 와 같은 시간 해석을 쓰고 UTC Z 로 정규화한다([ADR-023](../../adr/023-ncs-workload-time-filter-utc.md)).
