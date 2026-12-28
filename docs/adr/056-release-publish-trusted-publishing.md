# ADR-056: npm 게시는 태그 push 워크플로가 Trusted Publishing 으로 한다

- **status**: `accepted`. [ADR-041](superseded/041-release-publish-local-ci-verify.md)의 로컬 게시 결정을 대체한다.
- **결정**: `v*` 태그 push 로 도는 `.github/workflows/release.yml` 이 검증을 모두 통과한 커밋을 npm 에 게시한다. 저장소에 npm 토큰을 두지 않고 GitHub Actions 의 OIDC 토큰으로 인증하며 provenance 를 남긴다.
  - 저장소 변수 `NPM_TRUSTED_PUBLISHING` 이 `true` 일 때만 게시한다. 끄면 워크플로는 검증만 하고, 사람이 로컬에서 게시하는 예비 경로를 쓴다.
  - 게시 절차와 등록 값은 릴리스 스킬의 [게시 절차](../../.agents/skills/release/references/publish.md)가 갖는다.
- **맥락**:
  - npm 계정의 2단계 인증이 쓰기에도 걸려 있어, 로컬 게시는 릴리스마다 사람이 브라우저에서 인증해야 했다.
  - 2026-12-07 에 npm Trusted Publisher 를 등록하고 변수를 켰다. v0.25.0 부터 이 경로로 게시했고, v0.25.1 의 npm 게시자는 GitHub Actions 이며 provenance 가 있다.
- **대안 기각**:
  - 로컬에서 사람이 계속 게시: 검증한 환경과 게시하는 환경이 다르고 릴리스마다 사람을 기다린다.
  - 저장소 secret 에 npm 토큰을 두고 게시: 공개 저장소의 장기 토큰은 유출되면 패키지를 덮어쓸 수 있다. 쓰기의 2단계 인증도 풀어야 한다.
- **결과**:
  - 얻는 것: 태그를 밀면 사람의 인증 없이, 검증한 커밋이 그대로 게시된다.
  - 감당할 것: 태그 push 가 곧 게시라 되돌리기 어렵다. 태그를 밀기 전에 릴리스 스킬의 사전 검사를 마치고 사용자의 승인을 받는다. 워크플로는 `main` 에 머지되지 않은 커밋의 태그를 게시하지 않는다. 워크플로 파일 이름을 바꾸면 npm 의 Trusted Publisher 등록도 고쳐야 한다. Trusted Publishing 에는 npm 11.5.1 이상이 필요해 워크플로가 npm 을 올린 뒤 게시한다.
