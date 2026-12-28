# npm 게시 절차

6단계에서 읽는다.
근거는 `docs/adr/056-release-publish-trusted-publishing.md` 이다.

## 게시 경로 선택

```bash
gh variable list | grep NPM_TRUSTED_PUBLISHING
```

- 변수가 `true` 면 CI 가 게시한다. 로컬 게시를 안내하지 않고 「CI 게시」 절로 간다.
- 변수가 없거나 `false` 면 로컬 게시다. 「로컬 게시」 절로 간다.

## 로컬 게시

`NPM_TRUSTED_PUBLISHING` 이 꺼졌을 때만 쓰는 예비 경로다.

1. 에이전트가 저장소 루트에서 태그의 커밋을 체크아웃하고 다시 빌드한다. 작업 트리와 `dist` 가 릴리스 브랜치 상태로 남아 있으면 태그 run 이 검증한 것과 다른 내용이 같은 버전으로 게시된다.

   ```bash
   [ -z "$(git status --porcelain)" ] || { echo "STOP: 커밋하지 않은 변경이 있다"; exit 1; }
   git switch --detach "$TAG"
   pnpm install --frozen-lockfile && pnpm run build && pnpm run verify:package || { echo "STOP: 빌드나 검증이 실패했다"; exit 1; }
   npm publish --access public --dry-run
   ```

   `--dry-run` 의 파일 목록, 버전, 크기를 사용자에게 보인다. 의도하지 않은 파일이 섞였으면 멈춘다. 게시가 끝나면 `git switch main` 으로 돌아온다.
2. 사용자에게 아래 명령을 직접 실행해 달라고 요청한다. 추가 인자 없이 실행한다.

   ```bash
   cd <저장소 루트> && npm publish --access public
   ```

3. 계정의 2단계 인증이 쓰기에도 걸려 있으면 npm 이 브라우저 인증 URL 을 띄우고 ENTER 를 기다린다. 사용자가 브라우저에서 인증한 뒤 ENTER 를 누른다.

저장소 루트가 아닌 곳에서 실행하면 그곳의 `package.json` 을 게시한다.

## 반영 확인

접수되면 npm 이 `Your package is being processed and may take a few minutes to become available.` 를 낸다.
반영까지 몇 분 걸린다(v0.18.0 에서 4분).
`node .agents/skills/release/scripts/verify-release.mjs "$VERSION"` 이 대기를 맡는다.

사용자가 게시했다는데 이전 버전만 보이면 `~/.npm/_logs/` 의 가장 최근 publish 로그에서 `PUT 202` 를 찾는다.
있으면 접수된 것이니 `verify-release.mjs` 를 다시 실행한다.

## CI 게시

CI 게시는 2026-12-07 부터 켜져 있다(저장소 변수 `NPM_TRUSTED_PUBLISHING` 이 `true`). 기본 경로다.
태그 run 의 `Publish to npm` 단계가 토큰 없이 OIDC 로 게시한다. v0.25.0 이 이 경로로 처음 게시됐다.

등록한 Trusted Publisher 값:

- 저장소: `jon890/nhncloud-cli`
- 워크플로: `release.yml`
- environment: 없음

등록 방법은 npm 웹사이트의 패키지 Access 설정이나 `npm trust github` 명령이다.
두 방법 모두 2단계 인증 확인을 기다리므로 `!` 로 실행하지 말고, 웹사이트나 직접 연 터미널에서 한다.

절차: 5단계의 태그 run 에서 `Publish to npm` 단계가 success 인지 확인하고, 이어서 `verify-release.mjs` 를 실행한다.
