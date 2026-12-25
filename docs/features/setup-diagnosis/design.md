# 설정 진단 설계

`nhncloud doctor` 는 자격증명·설정 파일의 상태와 권한, profile, 공개 스킬 상태를 진단한다.

기본으로는 외부 API 를 부르지 않는다. `--check-connection` 을 줄 때만 대상 profile 하나의 연결을 확인한다([ADR-042](../../adr/042-doctor-offline-default-and-exit-code.md)).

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
- `userAccessKey` 확인이 `ok` 가 아니면 같은 UAK 로 OAuth 토큰을 받는 `logncrash`, `ncs` 는 `uak-failed` 로 건너뛴다. 같은 실패를 반복해서 기다리지 않으려는 것이다.
- 해석한 profile 에 자격증명 블록이 하나도 없으면 `ready` 는 `false` 다.
- 보고서를 냈으면 종료 코드는 0이다. 알 수 없는 옵션 같은 입력 오류만 기존 종료 코드 규칙을 따른다.
- 진단 결과는 stdout 에 쓴다. 자격증명의 비밀값과 appkey 는 어떤 출력에도 넣지 않는다.
