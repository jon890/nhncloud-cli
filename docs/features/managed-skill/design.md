# 공개 스킬 관리 설계

공개 스킬은 AI 에이전트가 자연어를 `nhncloud` 명령으로 바꾸도록 npm 패키지에 담아 배포하는 사용자 가이드다.
`nhncloud skills` 는 이 스킬의 상태를 조회하고 설치·갱신·제거해 CLI 버전과 문서를 맞춘다([ADR-025](../../adr/025-managed-skill-lifecycle.md)).

여기서 **관리 저장소**는 CLI 가 버전과 콘텐츠 해시별로 스킬 사본을 두는 폴더이고, **활성 링크**는 에이전트가 읽는 자리에서 그 폴더를 가리키는 심볼릭 링크다.

활성 링크는 `~/.claude/skills/nhncloud-cli`(Claude Code)와 `~/.agents/skills/nhncloud-cli`(Codex) 두 곳이고 같은 관리 저장소를 가리킨다.
네 하위 명령은 Codex 설치 여부와 관계없이 두 경로를 함께 다루고, 에이전트를 고르는 플래그는 두지 않는다.
경로와 해시 계약은 [저장 형식 목차](../../data-schema.md)가 가리키는 코드에 있다.

Codex 경로는 OpenAI 의 Codex 공식 문서 「Agent Skills」(2026-10-08 확인)를 근거로 한다. Codex 는 사용자 범위 스킬을 `$HOME/.agents/skills` 에서 읽고 심볼릭 링크로 된 스킬 디렉터리를 따라간다.
`$CODEX_HOME/skills`(기본 `~/.codex/skills`)는 Codex 의 skill-installer 가 쓰는 위치이고 공식 탐색 범위 목록에 없어 다루지 않는다.
Codex CLI 0.160.1 이 설치된 개발 머신에서 `~/.agents/skills` 아래 다른 CLI 의 관리형 스킬 링크가 실제로 쓰이는 것도 확인했다.
형제 저장소 dooray-cli 도 같은 두 경로와 같은 보호·복구 규칙을 쓴다. 두 CLI 를 함께 쓰는 사용자는 같은 동작을 기대한다.

## 상태 조회

`nhncloud skills status` 는 경로마다 활성 링크, 관리 저장소 매니페스트, 콘텐츠 해시를 비교한다.
다른 링크를 거쳐 관리 저장소에 닿는 링크는 `realpath` 가 관리 저장소 안이면 관리형으로 판정한다.

전체 상태는 `corrupt`, `modified`, `unmanaged`, `broken`, `outdated`, `missing`, `current` 순으로 두 경로 가운데 먼저 해당하는 값이다.
두 경로가 모두 `current` 일 때만 `current` 이고, `--quiet` 는 이 전체 상태 토큰을 낸다.
조회가 끝나면 상태와 관계없이 종료 코드는 0이다.

`skills status --json` 은 `schemaVersion` 1 을 유지하고 필드만 더한다.
최상위 `status` 는 두 경로를 합친 값이고, 나머지 최상위 필드는 Claude Code 경로의 상세이며, 경로별 상세는 `agents.claude`·`agents.codex` 에 둔다.
최상위 `status` 를 읽던 자동화(`doctor`, 사용자 스크립트)가 그대로 동작하고 Codex 경로까지 포함한 판정을 받는다.
`nhncloud doctor` 의 `skills.agents` 는 경로마다 따로 판정해 한쪽 판정 실패가 다른 쪽 결과를 가리지 않는다.

## 설치와 갱신

```mermaid
flowchart TD
  start([skills install 또는 update]) --> inspect[두 경로를 모두 검사]
  inspect --> cur{두 경로 모두 current}
  cur -->|예| noop[변경 없이 unchanged 출력]
  cur -->|아니오| guard{한 경로라도 unmanaged, modified, corrupt}
  guard -->|예, --force 없음| reject[어느 경로도 바꾸지 않고 종료 코드 3]
  guard -->|아니오, 또는 --force| repo[관리 저장소 준비 또는 재사용]
  repo --> same{두 경로의 부모가 같은 실제 디렉터리}
  same -->|예| one[전환 대상 하나로 합침]
  same -->|아니오| two[current 가 아닌 경로마다 전환 대상]
  one & two --> temp[전환 대상마다 임시 링크 생성]
  temp --> switch[순서대로 사용자 항목 백업 후 rename 으로 전환]
  switch -->|한 경로 실패| rollback[이미 바꾼 경로를 이전 항목으로 되돌림]
  rollback -->|되돌리기 성공| fail[종료 코드 3, 원래 오류 표시]
  rollback -->|되돌리기 실패| failkeep[종료 코드 3, 되돌리지 못한 경로와 백업 경로 표시]
  switch -->|모두 성공| verify[두 경로 다시 검사]
  verify -->|current 아님| rollback
  verify -->|current| done[결과 출력]
```

- 사용자 항목(`unmanaged`)이나 수정·손상된 관리 저장소는 기본으로 보존하고, `--force` 에서만 백업 뒤 교체한다. 백업은 지우지 않는다.
- npm 패키지나 저장소를 직접 가리키는 옛 링크는 관리할 수 있는 이전 설치로 보고 `--force` 없이 전환한다.
- 다른 링크를 거쳐 관리 저장소에 닿는 링크(예: Codex 경로가 Claude Code 경로를 가리키는 수동 링크)는 갱신할 때 관리 저장소를 직접 가리키게 바꾼다.
- Claude Code 경로만 최신인 기존 설치는 전체 상태가 `missing` 이고, `install` 이나 `update` 가 Codex 경로만 새로 연결한다.
- 동시에 두 번 실행하면 관리 저장소는 같은 이름으로 수렴하고, 링크 전환은 경로마다 `rename` 으로 원자적이라 마지막 실행의 링크가 남는다. 두 경로를 합친 전환은 원자적이지 않다.
- CLI 를 npm 으로 올려도 링크는 저절로 바뀌지 않는다. 사용자가 `skills update` 를 실행해야 한다. 이전 버전 자동 삭제, npm `postinstall` 갱신, 별도 롤백 명령은 두지 않는다.
- `~/.agents/skills/nhncloud-cli` 에 사용자 항목이 있으면 Claude Code 경로를 바꿀 때도 `--force` 가 필요하다. `~/.agents` 가 파일이거나 접근 권한이 없으면 `status` 와 `install` 이 실패한다.

## 제거

`uninstall` 은 두 경로를 먼저 검사한다.

- 한 경로라도 실제 디렉터리나 알 수 없는 링크이면 어느 링크도 지우지 않고 종료 코드 3으로 끝난다.
- 없는 경로는 건너뛰고 인식 가능한 활성 링크만 지운다. 관리 저장소는 보존한다.
- 두 번째 경로의 제거가 실패하면 먼저 지운 링크를 되돌린 뒤 실패한다.

## 고르지 않은 안

| 안 | 까닭 |
|---|---|
| `--agent claude\|codex\|all` 플래그 | 한쪽만 설치한 상태가 정상이 되어 `status` 의 `current` 기준에 설정이 하나 더 필요하다. 요구가 생기면 기본값을 유지한 채 옵션으로 더한다 |
| Codex 설치를 감지해 있을 때만 연결 | `~/.codex` 나 `codex` 실행 파일이 있다고 Codex 가 스킬을 읽는 것은 아니고, 나중에 설치한 사용자는 `update` 를 다시 실행해야 한다 |
| 경로마다 따로 보호하고 가능한 쪽만 바꾸기 | 두 경로가 다른 버전으로 남아 `status` 가 계속 `current` 가 아니고, 어느 쪽이 바뀌었는지 출력을 읽어야 안다 |
| `status --json` 을 `{ agents }` 로 바꾸고 `schemaVersion` 2 | 최상위 `status` 를 읽던 자동화가 모두 깨진다 |

Codex 경로 추가는 이슈 [#123](https://github.com/jon890/nhncloud-cli/issues/123)에서 시작했다. 사용자가 `~/.agents/skills/nhncloud-cli` 링크를 손으로 만들던 작업을 없앤다.
