# 설정 진단 설계

`nhncloud doctor` 는 자격증명·설정 파일의 상태와 권한, profile, 공개 스킬 상태를 진단한다.

기본으로는 외부 API 를 부르지 않고 로컬 파일과 공개 스킬 상태만 읽는다. `--check-connection` 을 줄 때만 대상 profile 하나의 연결을 확인한다.

텍스트, `--json`, `--quiet` 는 같은 진단 결과를 다른 모양으로 낸다.
`--json` 필드와 상태 값은 [공개 스킬 common reference](../../../skills/nhncloud-cli/references/common.md#설정-진단)의 「설정 진단」 절이 소유한다.

## 흐름

```mermaid
flowchart TD
  start([nhncloud doctor]) --> files[credentials.json, config.json 읽기]
  files -->|없음| missing[state: missing]
  files -->|JSON 아님, 형식 오류| invalid[state: invalid + 고정 reason]
  files -->|읽기 권한 없음| unreadable[state: unreadable + 오류 코드]
  files -->|정상| ok[state: ok, profile 목록, 권한]
  missing & invalid & unreadable & ok --> resolve[profile 해석]
  resolve --> skill[에이전트 경로별 공개 스킬 상태 판정]
  skill -->|그 경로의 판정 실패| skillerr[그 에이전트만 status: error]
  skill --> flag{--check-connection}
  skillerr --> flag
  flag -->|없음| report[connection.checked: false]
  flag -->|있음| usable{자격증명 ok, profile 있음, environment 올바름}
  usable -->|아니오| unavailable[모든 대상 skipped: profile-unavailable]
  usable -->|gov| gov[모든 대상 skipped: gov-unsupported]
  usable -->|일반망| probe[대상별 순차 확인]
  probe -->|블록 없음| nc[skipped: not-configured]
  probe -->|appkey만 있고 UAK 없음| um[skipped: uak-missing]
  probe -->|UAK 확인이 ok 아님, OAuth 대상| uf[skipped: uak-failed]
  probe -->|성공| pass[ok]
  probe -->|인증 실패| auth[failed: auth]
  probe -->|네트워크, API 오류| err[failed: error + exitCode]
  report & unavailable & gov & nc & um & uf & pass & auth & err --> out[stdout 에 보고서 출력, 종료 코드 0]
```

## 규칙

- 진단 대상 파일이 없거나 손상돼도 보고서는 나온다. 자격증명이 없는 빈 HOME 에서도 `doctor --json` 은 온전한 JSON 을 낸다.
- 연결 확인은 `configure` 의 연결 테스트 함수를 그대로 쓰고 토큰 캐시를 읽거나 쓰지 않는다.
- 연결 확인은 `userAccessKey`, `iaas`, `logncrash`, `ncr`, `ncs` 순서로 하나씩 한다. 한 대상의 실패는 다음 대상 확인을 막지 않는다.
- CloudTrail 은 `cloudtrail.appkey` 설정 여부만 `services.cloudtrail` 에 낸다. 연결을 확인하지 않는다는 값(`connectionCheck: "unsupported"`)을 함께 내고, `--check-connection` 대상과 `ready` 에는 넣지 않는다.
- `userAccessKey` 확인이 `ok` 가 아니면 같은 UAK 로 OAuth 토큰을 받는 `logncrash`, `ncs` 는 `uak-failed` 로 건너뛴다. 같은 실패를 반복해서 기다리지 않으려는 것이다.
- 해석한 profile 에 자격증명 블록이 하나도 없으면 `ready` 는 `false` 다.
- 보고서를 냈으면 자격증명이 없거나 연결이 실패해도 종료 코드는 0이다. 알 수 없는 옵션 같은 입력 오류만 기존 종료 코드 규칙을 따른다.
  자동화는 JSON 의 `ready` 와 각 상태 필드로 판정하고, 실패로 끝나야 하는 점검은 `jq -e '.ready'` 를 쓴다.
- 진단 결과는 stdout 에 쓴다. 자격증명의 비밀값과 appkey 는 어떤 출력에도 넣지 않는다.

## 기본을 오프라인과 종료 코드 0 으로 둔 까닭

- 형제 프로젝트 dooray-cli 의 `doctor` 는 API 하나에 기본으로 접속한다. 이 저장소는 profile 하나에 확인 대상이 다섯 곳이라 요청도 그만큼 나간다.
- 네트워크가 없는 CI 와 사내망에서는 진단이 타임아웃까지 멈추고, Log & Crash 확인은 실제 검색 요청이라 실행할 때마다 조회 토큰을 쓴다.
  진단을 반복하는 자동화가 같은 프로젝트의 검색 한도를 줄인다.
- 공공망 자격증명은 일반망 주소로 보내지 않는다. doctor 는 아직 공공망 profile 의 연결을 확인하지 않고 건너뛴다.
- 이슈 [#122](https://github.com/jon890/nhncloud-cli/issues/122)의 완료 조건은 자격증명이 없는 빈 HOME 에서도 `doctor --json | jq .` 가 성공하는 것이다.

| 고르지 않은 안 | 까닭 |
|---|---|
| 기본으로 연결 확인 | 오프라인 환경에서 멈추고 조회 토큰을 쓴다 |
| 서비스별 플래그로 대상 선택 | 플래그가 다섯 개로 늘고 자동화가 조합을 관리해야 한다. 미설정 대상은 `skipped` 로 구분된다 |
| 진단 실패를 종료 코드에 반영 | `set -o pipefail` 아래 `doctor --json \| jq` 가 실패해 보고서를 받기 어렵고, 실패가 여럿이면 어느 코드를 낼지 규칙이 또 필요하다 |

종료 코드로 실패를 알리는 모드가 필요하면 별도 플래그로 더하고 기본 동작은 유지한다.
Log & Crash 확인은 조회 토큰이 떨어져도 `failed` 로 보고된다. [남은 토큰 조회](../logncrash/design.md#조회-토큰과-횟수-제한)로 바꾸는 일은 하지 않았다.
