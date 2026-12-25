# 공개 스킬 관리 설계

공개 스킬은 AI 에이전트가 자연어를 `nhncloud` 명령으로 바꾸도록 npm 패키지에 담아 배포하는 사용자 가이드다.
`nhncloud skills` 는 이 스킬의 상태를 조회하고 설치·갱신·제거해 CLI 버전과 문서를 맞춘다([ADR-025](../../adr/025-managed-skill-lifecycle.md)).

여기서 **관리 저장소**는 CLI 가 버전과 콘텐츠 해시별로 스킬 사본을 두는 폴더이고, **활성 링크**는 에이전트가 읽는 자리에서 그 폴더를 가리키는 심볼릭 링크다.

활성 링크는 Claude Code 와 Codex 두 곳이고 같은 관리 저장소를 가리킨다([ADR-043](../../adr/043-codex-skill-path-shared-repository.md)).
네 하위 명령은 Codex 설치 여부와 관계없이 두 경로를 함께 다룬다.
경로와 해시 계약은 [저장 형식 목차](../../data-schema.md)가 가리키는 코드에 있다.

## 상태 조회

`nhncloud skills status` 는 경로마다 활성 링크, 관리 저장소 매니페스트, 콘텐츠 해시를 비교한다.
다른 링크를 거쳐 관리 저장소에 닿는 링크는 `realpath` 가 관리 저장소 안이면 관리형으로 판정한다.

전체 상태는 `corrupt`, `modified`, `unmanaged`, `broken`, `outdated`, `missing`, `current` 순으로 두 경로 가운데 먼저 해당하는 값이다.
두 경로가 모두 `current` 일 때만 `current` 이고, `--quiet` 는 이 전체 상태 토큰을 낸다.
조회가 끝나면 상태와 관계없이 종료 코드는 0이다.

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

- 사용자 항목이나 수정·손상된 관리 저장소는 기본으로 보존하고, `--force` 로 교체할 때도 백업한다.
- Claude Code 경로만 최신인 기존 설치는 전체 상태가 `missing` 이고, `install` 이나 `update` 가 Codex 경로만 새로 연결한다.
- 동시에 두 번 실행하면 관리 저장소는 같은 이름으로 수렴하고, 링크 전환은 경로마다 `rename` 으로 원자적이라 마지막 실행의 링크가 남는다.

## 제거

`uninstall` 은 두 경로를 먼저 검사한다.

- 한 경로라도 실제 디렉터리나 알 수 없는 링크이면 어느 링크도 지우지 않고 종료 코드 3으로 끝난다.
- 없는 경로는 건너뛰고 인식 가능한 활성 링크만 지운다. 관리 저장소는 보존한다.
- 두 번째 경로의 제거가 실패하면 먼저 지운 링크를 되돌린 뒤 실패한다.
