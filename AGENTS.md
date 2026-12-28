# nhncloud-cli 저장소 지침

`CLAUDE.md`는 이 파일을 가리키는 심볼릭 링크다.
공통 지침은 `AGENTS.md`만 수정하고 링크를 유지한다.

## 저장소 역할

NHN Cloud 서비스를 AWS CLI 방식으로 호출하는 TypeScript 와 Commander.js 기반 통합 CLI다.
이 파일에는 저장소에서 코드를 변경할 때 항상 필요한 규칙만 둔다.
사용자용 명령 설명은 `README.md`와 `skills/nhncloud-cli/`에서 관리한다.

## 단일 소스

- 실제 명령 경로·인수·옵션은 Commander 트리에서 생성하는 `nhncloud commands --json`을 기준으로 삼는다.
- 제품의 목적과 범위는 `docs/prd.md`, 여러 기능에 걸친 흐름은 `docs/flow.md`, 기능별 요구와 설계는 `docs/features/`에서 관리한다.
- 이 저장소에서만 쓰는 말은 `docs/glossary.md`에 둔다.
- 코드 경계와 디렉터리 책임은 `docs/code-architecture.md`에서 관리한다.
- 자격증명, 설정과 캐시의 형식은 코드의 타입 정의와 주석이 갖는다. `docs/data-schema.md`는 그 목차다.
- 기술이나 구조를 고른 기록은 `docs/adr/INDEX.md`에서 필요한 ADR만 찾아 읽는다.
  명령 동작, 입력 한도, 출력 형식, 쓰기 확인 규칙은 ADR 이 아니라 기능 설계에 둔다.
- 구현·명령 목록·인증 표를 이 파일에 복제하지 않는다.

## API 근거 확인

- 새 엔드포인트와 요청·응답 구조는 NHN Cloud 공식 문서(<https://docs.nhncloud.com>)로 먼저 확인한다.
- 타입 가드와 요청 본문은 공식 예제 JSON과 일치시킨다.
- 공식 문서로 필드 타입이나 실제 동작을 확정할 수 없으면 실제 호출로 검증하고, 검증 전에는 추측해 구현하지 않는다.
- API 문서와 실제 응답이 다르면 타입을 추측해 넓히지 않고 실측 근거를 남긴다.
- 새 HTTP 요청은 ADR-002와 ADR-006을, 엔드포인트·OpenStack 인증 변경은 ADR-005·ADR-010·ADR-013을 먼저 확인한다.
- 서비스 고유 인증·응답·안전 규칙은 `docs/features/<기능>/design.md`에서 확인하고, 그 방식을 고른 이유는 `docs/adr/INDEX.md`에서 찾는다.

## 코드 경계와 규칙

- HTTP 클라이언트는 `ky`만 사용한다.
- 서비스 API와 타입은 `src/services/<service>/`, Commander 명령은 `src/commands/<service>/`에 둔다.
- 공통 엔드포인트·응답 봉투·HTTP 오류 처리는 `src/api/`, 자격증명과 profile 해석은 `src/config/`의 기존 경계를 재사용한다.
- 사용자 오류는 `NhnCloudCliError(message, exitCode)`와 `src/utils/exit-codes.ts`의 종료 코드를 사용한다.
- Commander의 필수 옵션 누락은 `EXIT_PARAM_ERROR`로 정규화한다.
  각 명령을 수동 검증으로 바꾸지 않고 `src/commands/commander-errors.ts`에서 명령 트리 전체에 적용한다.
- 데이터는 stdout, 진행 상황·경고·오류는 stderr로 분리한다.
- 파일 export는 API 수집 완료와 파일 형식 완결을 구분한다.
  전체 결과를 최종 경로 교체 실패 때문에 삭제하지 않으며 Log & Crash 세부 정책은 `docs/features/logncrash/design.md`를 따른다.
- 자동화 가능한 명령은 대화형 입력을 기다리지 않게 설계한다.
- 위험한 변경은 API 호출 전에 `--yes`를 검증하고, `--json`·`--quiet` 출력과 종료 코드를 결정적으로 유지한다.
- profile 해석 순서는 `src/config/credentials.ts`의 `resolveProfileName`이 소유한다.
- 자격증명은 `~/.nhncloud/credentials.json`, 일반 설정은 `~/.nhncloud/config.json`에 두며 자격증명 파일 권한은 `0600`으로 유지한다.
- 새 의존성을 추가하기보다 기존 유틸리티와 패턴을 우선한다.

## 빌드와 검증

```bash
pnpm install
pnpm run build
pnpm verify:package
pnpm tsc --noEmit
pnpm test
node dist/index.js commands --json
git diff --check
```

worktree에서 `pnpm install`이 esbuild 실행을 차단하면 설치를 반복하지 않는다.
이미 설치된 `node_modules/.bin/tsup`, `tsc`, `vitest`를 직접 실행해 같은 검증을 수행한다.

- 변경 동작을 고정하는 대상 테스트를 먼저 실행하고, 완료 전 타입 검사·전체 테스트·빌드를 실행한다.
- tsup 과 vitest 는 타입 검사를 대신하지 않으므로 `tsc --noEmit` 을 따로 실행한다.
- 테스트는 순수 함수, 타입 가드, 응답 봉투, 안전 분기, 출력 계약을 먼저 고정한다.
  HTTP 테스트는 `ky` 를 mock 하고 실제 응답 형태에 맞는 fixture 를 쓴다.
- 명령이나 옵션을 바꾸면 생성된 명령 카탈로그와 `README.md`, `skills/nhncloud-cli/references/`를 함께 대조한다.
- 출력 계약을 바꾸면 기본 출력·`--json`·`--quiet`·stdout/stderr·종료 코드를 모두 검증한다.

## 문서와 스킬

- `skills/nhncloud-cli/SKILL.md`는 공개 CLI 사용 흐름의 라우터로 유지하고, 서비스 상세는 `references/*.md`에 둔다.
- `nhncloud skills`를 바꿀 때는 `docs/features/managed-skill/design.md`가 정한 보존·거부 규칙을 유지한다.
- `.agents/skills/`는 내부 개발 워크플로우의 단일 원본이며 `.claude/skills` 심볼릭 링크를 유지한다.
- `docs/pitfalls/`는 계획·팀 실행·코드 검토에서 반복해서 발견된 회피 패턴의 단일 원본이다. `INDEX.md`에서 변경 유형에 맞는 항목만 골라 읽는다.
- 새 반복 함정은 `docs/pitfalls/INDEX.md`의 「축적 규칙」을 통과할 때만 남긴다.
- 새 기능은 `plan`으로 설계 문서와 task를 먼저 만든다. 승인된 계획은 `orchestration`으로 worker에 넘기고, worker가 `implementation`으로 구현한다.
- 설계 문서는 task보다 먼저 커밋한다.
- 문서·스킬·외부 공개 프로젝트 설명은 한국어로 작성한다.
- 명령, 경로, 코드 식별자, API 필드, `agent_type`, `$workflow` 같은 기계 계약은 원문을 유지한다.

## PR 리뷰

PR 리뷰는 Codex cloud 리뷰가 한다. Codex 는 스스로 리뷰를 시작하지 않으므로 PR 을 연 뒤 `@codex review` 댓글을 한 번 단다.
리뷰는 등급과 상관없이 모든 지적에 답한다. P0, P1, P2 는 머지 전에 고치고, P3 은 고치거나 고치지 않는 까닭을 스레드에 회신한다.
리뷰 반영 뒤에는 리뷰를 다시 부르지 않는다.

## Code Review Rules

<!-- orch-fragment: code-review begin -->
변경 사항을 검토하고 Codex 배지 P0~P3 에 해당하는 지적을 보고한다. P0, P1, P2 는 모두 보고하며 머지를 막는다. P3 은 개선을 권장하며 아래 "지적을 올리는 기준" 의 상한까지만 올린다.

| 등급 | 뜻 |
| --- | --- |
| P0 | 비밀값이 이미 노출되거나 운영 데이터가 넓게 손실되는 등 즉시 조치해야 할 결함 |
| P1 | 주요 흐름이 실패하거나 권한 경계가 깨지거나, 운영 서비스가 중단되거나 되돌릴 수 없는 운영 쓰기가 일어나거나, 공개 저장소에 비공개 운영 정보(호스트, 내부 경로, 계정 이름)가 들어가는 등 영향이 큰 결함 |
| P2 | 특정 조건에서 잘못된 결과가 나오거나 중요한 회귀를 검사가 잡지 못하는 등 머지 전에 고쳐야 할 결함 |
| P3 | 가독성, 유지보수 편의, 선택할 수 있는 개선 제안 |

각 지적에는 파일과 줄 번호, 실패하는 상황, 고칠 방향을 한국어로 쓴다. 개선 제안은 실패 상황 대신 무엇이 나아지는지 적는다.

Codex 배지를 달지 못하는 리뷰어는 지적 첫 줄을 등급 표시로 시작한다. 표시는 `🔴 **P0**`, `🔴 **P1**`, `🟠 **P2**`, `🟡 **P3**` 이다. 머지 전 검사는 `🟢 P4` 나 `⚪ P5` 같은 `P4`, `P5` 표시도 머지를 막지 않는 등급으로 읽는다.

### 지적을 올리는 기준

- **P0, P1, P2 는 확신이 낮아도 올린다.** 어떤 상황에서 무엇이 잘못되는지는 댈 수 있는데 중간 과정을 다 확인하지 못했으면, 확인하지 못한 점을 적고 올린다. 등급은 확신이 아니라 반영하지 않았을 때 깨지는 것으로 매긴다.
- P2 와 P3 은 결과가 틀리는지로 나눈다. 드문 조건에서만 깨져도 결과가 틀리면 P2 다. 결과는 맞고 구조나 문구가 아쉬우면 P3 이다.
- **수를 줄이는 것은 P3 뿐이다.** 리뷰 하나에 중요한 것부터 세 개까지 올린다.
- P0, P1, P2 는 쓰기 전에 실제로 깨지는 길을 아래 순서로 따라가 본다.
  1. 어떤 입력이나 상태에서 시작하는지 정한다.
  2. 그 값이 바뀐 코드에 이르는 길을 호출하는 쪽부터 읽는다. 앞에서 이미 막거나 바꾸는 코드가 있으면 결함이 아니다.
  3. 잘못된 결과가 무엇인지 적는다. 시작하는 상황이나 결과를 댈 수 없으면 결함이 아니라 추측이므로 올리지 않는다. 둘 다 댈 수 있으면 중간 과정을 다 확인하지 못했어도 그 점을 적고 올린다.
- 여러 구현이 함께 쓰는 코드를 바꿨으면 구현마다 맞는지 본다. 한 구현의 문제를 고치려고 공용 코드에 넣은 조건이 다른 구현의 정상 동작을 깨기 쉽다. 인터페이스의 구현체와 그 코드를 거치는 다른 경로를 찾아 읽는다.
- 지운 코드도 본다. 지운 검사나 분기가 막던 상황을 다른 코드가 막는지 확인한다.
- 원인이 같은 지적은 하나로 묶고, 걸리는 다른 자리를 그 안에 적는다.

### 다시 리뷰할 때

- 리뷰를 맡긴 글이 전체를 다시 보라고 하지 않았으면 지난 리뷰 뒤의 변경과 앞 지적만 본다. 이미 본 코드에서 새 지적을 찾지 않는다. 기준 브랜치를 합쳐 들어온 변경도 보지 않는다.
- 앞 지적은 답글이나 해결 표시가 아니라 지금 코드로 판단한다.
  - 고쳐졌으면 반영된 것으로 본다.
  - 답글이 지적의 사실이 틀렸거나 이미 정한 결정과 부딪친다고 하면 그 근거를 코드와 문서에서 확인한다. 맞으면 고칠 것이 없는 것으로 본다.
  - 둘 다 아니면 남아 있는 것으로 본다. 같은 내용을 새 지적으로 또 올리지 않는다.
- 고치면서 새로 생긴 결함은 새 지적으로 올린다.
<!-- orch-fragment: code-review end -->

### 특히 볼 것

- 근거는 `AGENTS.md` 와 `docs/features/`, `docs/adr/INDEX.md`, `docs/pitfalls/INDEX.md` 에서 변경 유형에 맞는 파일만 골라 읽는다. 자격증명, 출력, HTTP 와 안전 규칙은 `AGENTS.md` 를 단일 소스로 삼는다.
- 명령 경로와 옵션이 바뀌었으면 Commander 트리, `README.md`, `skills/nhncloud-cli/references/` 가 서로 맞는지 본다.
- 로직: 경계값, 빈 값, 부분 실패, 비동기 오류 전파와 중복 실행
- 타입: `unknown` 응답의 타입 가드, nullable 필드, 근거 없는 단언
- CLI: 인수와 옵션 파싱, 비대화형 분기, stdout 과 stderr, `--json` 과 `--quiet`, 종료 코드
- API: `ky` 사용, 응답 봉투, endpoint 와 인증 헤더, URL 인코딩
- 안전: 위험한 쓰기의 사전 확인, 경로 순회, 비밀값과 사용자 식별 정보 노출. 실제 자격증명이나 사내 식별자가 보이면 파일과 줄, 정보 종류만 적고 값은 옮기지 않는다. 리뷰도 공개된다.
- 구조: `commands` 가 `services`, `api`, `config` 를 조합하고 `services` 는 `commands` 를 참조하지 않는다.
- 테스트: 변경 동작과 실패 경로를 고정하는 회귀 테스트가 있는지 본다.
- 근거 없는 취향, 변경 밖 코드, 포매팅만의 지적은 하지 않는다.

## 공개 저장소 정보 보호

이 저장소와 npm 패키지는 공개된다.
문서, 코드, 테스트 fixture, 오류 예시, 이슈와 PR 본문에 실제 자격증명·사내 식별자·사용자 리소스 ID·실명을 남기지 않는다.

| 실제 값 | 사용할 표기 |
|---|---|
| UAK | `<uak-id>`, `<uak-secret>` |
| Log & Crash 자격증명 | `<appkey>`, `<secret>` |
| Instance 자격증명 | `<tenant-id>`, `<username>`, `<password>` |
| 이메일·비공개 도메인 | `user@example.com`, `example.com` |
| 리소스 식별자 | `<instance-id>`, `<network-uuid>` 등 의미가 드러나는 placeholder |
| 사람 이름 | `홍길동` 같은 가상 이름 |

커밋, 이슈 작성, 릴리스 전에 다음 검사가 종료 코드 0 으로 끝나는지 확인한다.
CI 도 같은 검사를 실행한다.
허용 도메인 목록은 `scripts/check-pii.mjs` 가 소유하므로 고칠 때는 그 파일을 수정한다.

```bash
node scripts/check-pii.mjs
```

내부용 실제 값을 넣어야 한다면 사용자의 명시적 동의가 있어야 한다.
