#!/usr/bin/env node
// 태그를 붙일 커밋이 머지된 버전 커밋인지 태그 push 전에 확인한다. 원격을 fetch 할 뿐 태그를 만들지 않는다.
//
// 근거: docs/adr/056-release-publish-trusted-publishing.md
// 사용법: node .agents/skills/release/scripts/check-tag-target.mjs <버전> <커밋>
//   버전은 `0.19.0` 이나 `v0.19.0`. 커밋은 릴리스 PR 의 머지 커밋.
// 종료 코드: 0 전부 통과, 1 하나 이상 실패, 2 인자 없음이나 저장소 루트 없음, fetch 실패
// 확인 항목: 커밋이 origin/main 에 있음, 그 커밋의 package.json 버전이 태그와 같음,
// 그 커밋에서 버전이 바뀜, 같은 태그가 로컬과 origin 에 없음.
// 태그 push 가 곧 npm 게시라 되돌릴 수 없으므로, 워크플로의 같은 검사와 별도로 먼저 본다.

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { repoRoot, run } from "./lib.mjs";

function versionAt(root, commit) {
  const r = run("git", ["show", `${commit}:package.json`], { cwd: root });
  if (r.status !== 0) return null;
  try {
    return JSON.parse(r.stdout).version ?? null;
  } catch {
    return null;
  }
}

/** 확인 항목마다 { label, ok, detail } 을 돌려준다. fetch 는 부르는 쪽이 먼저 한다. */
export function inspectTagTarget(root, version, commit) {
  const tag = `v${version}`;
  const git = (...args) => run("git", args, { cwd: root });
  const merged = git("merge-base", "--is-ancestor", commit, "refs/remotes/origin/main");
  const current = versionAt(root, commit);
  const before = versionAt(root, `${commit}^1`);
  const local = git("rev-parse", "--verify", "--quiet", `refs/tags/${tag}`);
  const remote = git("ls-remote", "--tags", "origin", `refs/tags/${tag}`);
  return [
    { label: "커밋이 origin/main 에 있음", ok: merged.status === 0, detail: commit },
    { label: "package.json 버전이 태그와 같음", ok: current === version, detail: current ?? "읽지 못함" },
    { label: "이 커밋에서 버전이 바뀜", ok: before !== null && before !== version, detail: `이전 ${before ?? "읽지 못함"}` },
    { label: "로컬에 같은 태그가 없음", ok: local.status !== 0, detail: tag },
    { label: "origin 에 같은 태그가 없음", ok: remote.status === 0 && remote.stdout.trim() === "", detail: tag },
  ];
}

function main() {
  const [rawVersion, commit] = process.argv.slice(2);
  const version = rawVersion?.replace(/^v/, "");
  if (!version || !commit) {
    console.error("사용법: check-tag-target.mjs <버전> <커밋>");
    return 2;
  }
  const root = repoRoot();
  if (!root) {
    console.error("git 저장소 안에서 실행해야 한다.");
    return 2;
  }
  const fetched = run("git", ["fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main"], { cwd: root });
  if (fetched.status !== 0) {
    console.error("origin/main 을 가져오지 못했다.");
    return 2;
  }
  const results = inspectTagTarget(root, version, commit);
  for (const { label, ok, detail } of results) console.log(`[${ok ? "통과" : "실패"}] ${label}: ${detail}`);
  return results.every(({ ok }) => ok) ? 0 : 1;
}

if (fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exit(main());
}
