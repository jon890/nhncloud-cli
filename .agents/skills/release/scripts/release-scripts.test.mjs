import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { inspectTagTarget } from "./check-tag-target.mjs";
import { extractTargets, findMissing } from "./doc-sync-check.mjs";
import { run } from "./lib.mjs";
import { countEscapeResidue } from "./verify-release.mjs";

describe("inspectTagTarget", () => {
  let base;
  let repo;

  function git(...args) {
    const r = run("git", ["-c", "user.name=test", "-c", "user.email=user@example.com", "-c", "commit.gpgsign=false",
      "-c", "tag.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: repo });
    if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout.trim();
  }

  function commit(version, message) {
    writeFileSync(join(repo, "package.json"), JSON.stringify({ version, message }));
    git("add", "package.json");
    git("commit", "-q", "-m", message);
    return git("rev-parse", "HEAD");
  }

  const failures = (version, target) =>
    inspectTagTarget(repo, version, target).filter(({ ok }) => !ok).map(({ label }) => label);

  beforeEach(() => {
    base = mkdtempSync(join(tmpdir(), "ncc-release-"));
    repo = join(base, "work");
    run("git", ["init", "-q", "--bare", "-b", "main", join(base, "origin.git")]);
    run("git", ["init", "-q", "-b", "main", repo]);
    git("remote", "add", "origin", join(base, "origin.git"));
    commit("0.1.0", "첫 커밋");
  });
  afterEach(() => rmSync(base, { recursive: true, force: true }));

  it("main 에 머지된 버전 커밋이면 모두 통과한다", () => {
    const target = commit("0.2.0", "버전 커밋");
    git("push", "-q", "origin", "main");

    expect(failures("0.2.0", target)).toEqual([]);
  });

  it("main 에 머지되지 않은 커밋은 거절한다", () => {
    git("push", "-q", "origin", "main");
    git("switch", "-q", "-c", "release");
    const target = commit("0.2.0", "아직 머지되지 않은 버전 커밋");

    expect(failures("0.2.0", target)).toEqual(["커밋이 origin/main 에 있음"]);
  });

  it("태그와 package.json 의 버전이 다르면 거절한다", () => {
    const target = commit("0.2.0", "버전 커밋");
    git("push", "-q", "origin", "main");

    expect(failures("0.3.0", target)).toEqual(["package.json 버전이 태그와 같음"]);
  });

  it("버전 커밋 뒤에 머지된 다른 커밋은 거절한다", () => {
    commit("0.2.0", "버전 커밋");
    const target = commit("0.2.0", "릴리스 범위 밖의 변경");
    git("push", "-q", "origin", "main");

    expect(failures("0.2.0", target)).toEqual(["이 커밋에서 버전이 바뀜"]);
  });

  it("같은 태그가 이미 있으면 거절한다", () => {
    const target = commit("0.2.0", "버전 커밋");
    git("tag", "v0.2.0");
    git("push", "-q", "origin", "main", "v0.2.0");

    expect(failures("0.2.0", target)).toEqual(["로컬에 같은 태그가 없음", "origin 에 같은 태그가 없음"]);
  });
});

describe("extractTargets", () => {
  it("추가된 줄에서 명령 이름과 긴 옵션을 뽑고 삭제 줄과 머리 줄은 무시한다", () => {
    const diff = [
      "--- a/src/commands/foo.ts",
      "+++ b/src/commands/foo.ts",
      "@@ -1,0 +1,4 @@",
      '+export const fooCommand = new Command("foo")',
      '+  .option("-y, --yes", "확인 생략")',
      '+  .option("--dry-run")',
      '+  .requiredOption("--name <name>")',
      '-  .option("--removed")',
      '+++ 가짜 머리 줄 "new Command(\\"ignored\\")"',
    ].join("\n");
    expect(extractTargets(diff).sort()).toEqual(["--dry-run", "--name", "--yes", "foo"]);
  });

  it("requiredOption 다음 줄에 있는 플래그 문자열도 뽑는다", () => {
    const diff = [
      "+++ b/src/commands/lb.ts",
      "+  .requiredOption(",
      '+    "--listener-id <id>",',
      '+    "리스너 ID",',
      "+  )",
    ].join("\n");
    expect(extractTargets(diff)).toEqual(["--listener-id"]);
  });

  it("추가된 줄이 없으면 빈 배열이다", () => {
    expect(extractTargets("")).toEqual([]);
  });
});

describe("findMissing", () => {
  it("어느 파일에도 없는 대상만 남긴다", () => {
    const files = new Map([
      ["README.md", ["nhncloud foo --yes"]],
      ["skills/a.md", ["--dry-run 설명"]],
    ]);
    expect(findMissing(["foo", "--yes", "--dry-run", "--absent"], files)).toEqual(["--absent"]);
  });
});

describe("countEscapeResidue", () => {
  const bt = String.fromCharCode(96);
  const bs = String.fromCharCode(92);

  it("백틱이나 $ 앞의 백슬래시가 든 줄을 센다", () => {
    const body = [`bad ${bs}${bt}x${bs}${bt}`, `bad ${bs}$HOME`, "정상 줄"].join("\n");
    expect(countEscapeResidue(body)).toBe(2);
  });

  it("정상 백틱 코드와 줄 끝 백슬래시는 세지 않는다", () => {
    const body = [`${bt}code${bt}`, `curl -X POST ${bs}`, "  --data x"].join("\n");
    expect(countEscapeResidue(body)).toBe(0);
  });
});
