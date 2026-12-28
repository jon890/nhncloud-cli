import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Command } from "commander";
import ky from "ky";
import { afterEach, beforeAll, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { EXIT_CONFIG_ERROR, EXIT_PARAM_ERROR } from "../../utils/exit-codes.js";
import { configureCommanderExitCodes } from "../commander-errors.js";

const home = vi.hoisted(() => ({ dir: "" }));
vi.mock("node:os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:os")>();
  return { ...actual, homedir: () => home.dir };
});
vi.mock("ky", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ky")>();
  return { ...actual, default: { post: vi.fn() } };
});
vi.mock("../../utils/spinner.js", () => ({ startSpinner: vi.fn(), stopSpinner: vi.fn() }));

// credentials 경로는 모듈을 읽을 때 정해지므로 home 을 만든 뒤 동적으로 읽는다.
let searchCommand: Command;
let credentials: typeof import("../../config/credentials.js");
let credentialsPath: string;

beforeAll(async () => {
  home.dir = await mkdtemp(path.join(tmpdir(), "ncc-cloudtrail-"));
  await mkdir(path.join(home.dir, ".nhncloud"), { recursive: true });
  credentialsPath = path.join(home.dir, ".nhncloud", "credentials.json");
  credentials = await import("../../config/credentials.js");
  ({ searchCommand } = await import("./search.js"));
});

const uak = { id: "test-uak-id", secret: "test-uak-secret" };
const APPKEY = "test-cloudtrail-appkey";

async function writeProfile(profile: Record<string, unknown>): Promise<void> {
  await writeFile(credentialsPath, JSON.stringify({ version: 1, profiles: { default: profile } }), "utf-8");
}

const event = {
  eventTime: "2019-11-01T10:31:49.348+0000",
  eventId: "event_id.sample",
  userName: "홍길동",
  userIp: "192.0.2.10",
  eventTarget: { targetMembers: [{ name: "홍길동", emailAddress: "user@example.com" }] },
};

function response(content: unknown[], last = true): unknown {
  return {
    header: { resultCode: 0, resultMessage: "SUCCESS", isSuccessful: true },
    page: { content, number: 0, first: true, last },
  };
}

function respond(body: unknown): void {
  vi.mocked(ky.post).mockReturnValue({ json: async () => body } as never);
}

async function run(...args: string[]): Promise<void> {
  const root = new Command("nhncloud")
    .exitOverride()
    .option("--json")
    .option("--quiet")
    .addCommand(new Command("cloudtrail").addCommand(searchCommand));
  configureCommanderExitCodes(root);
  // searchCommand 는 모듈 하나라 앞 실행의 옵션 값이 남는다. 매번 처음 상태로 되돌린다.
  for (const option of searchCommand.options) {
    searchCommand.setOptionValueWithSource(option.attributeName(), option.defaultValue, "default");
  }
  await root.parseAsync(["node", "nhncloud", "cloudtrail", "search", ...args]);
}

const RANGE = ["--from", "2019-09-01T09:00:00+09:00", "--to", "2019-09-02T02:00:00Z"];

function sentBody(): unknown {
  return (vi.mocked(ky.post).mock.calls[0]?.[1] as { json: unknown }).json;
}

describe("cloudtrail search", () => {
  let stdoutWrite: MockInstance<typeof process.stdout.write>;
  let stderrWrite: MockInstance<typeof process.stderr.write>;
  const stdout = (): string => stdoutWrite.mock.calls.map((call) => String(call[0])).join("");
  const stderr = (): string => stderrWrite.mock.calls.map((call) => String(call[0])).join("");

  beforeEach(async () => {
    vi.mocked(ky.post).mockReset();
    delete process.env["NHNCLOUD_PROFILE"];
    stdoutWrite = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    stderrWrite = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    await writeProfile({ userAccessKey: uak, cloudtrail: { appkey: APPKEY } });
  });
  afterEach(() => {
    stdoutWrite.mockRestore();
    stderrWrite.mockRestore();
  });

  it("기간만 주면 UTC 시각과 기본 페이지를 보내고 eventId 와 member 는 뺀다", async () => {
    respond(response([event]));

    await run(...RANGE);

    expect(sentBody()).toEqual({
      startDate: "2019-09-01T00:00:00.000Z",
      endDate: "2019-09-02T02:00:00.000Z",
      page: { limit: 20, page: 0 },
    });
    expect(stdout()).toContain("2019-11-01 19:31:49");
    expect(stdout()).toContain("192.0.2.10");
    expect(stderr()).not.toContain("다음 페이지");
  });

  it.each([
    ["user@example.com", { memberType: "TOAST", emailAddress: "user@example.com" }],
    ["00000000-1111-2222-3333-444444444444", { idNo: "00000000-1111-2222-3333-444444444444" }],
    ["iam-user", { memberType: "IAM", userCode: "iam-user" }],
  ])("--member %s 와 나머지 옵션을 본문에 담는다", async (value, member) => {
    respond(response([]));

    await run(...RANGE, "--member", value, "--event-id", "event_id.sample", "--limit", "1000", "--page", "3");

    expect(sentBody()).toMatchObject({ member, eventId: "event_id.sample", page: { limit: 1000, page: 3 } });
  });

  it("--limit 1 은 받는다", async () => {
    respond(response([]));

    await run(...RANGE, "--limit", "1");

    expect(sentBody()).toMatchObject({ page: { limit: 1, page: 0 } });
  });

  it.each([
    ["--limit 0", [...RANGE, "--limit", "0"]],
    ["--limit 1001", [...RANGE, "--limit", "1001"]],
    ["--page -1", [...RANGE, "--page=-1"]],
    ["--page 1.5", [...RANGE, "--page", "1.5"]],
    ["빈 --member", [...RANGE, "--member", " "]],
    ["빈 --event-id", [...RANGE, "--event-id", ""]],
    ["--from 누락", ["--to", "now"]],
    ["--to 누락", ["--from", "1h"]],
    ["시간대 없는 --from", ["--from", "2019-09-01T00:00:00", "--to", "now"]],
    ["없는 날짜", ["--from", "2019-02-30T00:00:00Z", "--to", "now"]],
    ["from 이 to 보다 늦음", ["--from", "now", "--to", "1h"]],
  ])("%s 은 요청 전에 입력 오류다", async (_name, args) => {
    await expect(run(...args)).rejects.toMatchObject({ exitCode: EXIT_PARAM_ERROR });
    expect(ky.post).not.toHaveBeenCalled();
  });

  it("긴 기간은 제한하지 않는다", async () => {
    respond(response([]));

    await run("--from", "2000d", "--to", "now");

    expect(ky.post).toHaveBeenCalledTimes(1);
  });

  it("--json 은 응답 전체를 낸다", async () => {
    const body = response([event]);
    respond(body);

    await run(...RANGE, "--json");

    expect(JSON.parse(stdout())).toEqual(body);
  });

  it("--json 은 이벤트에 든 설정 앱키를 가린다", async () => {
    respond(response([{ ...event, appKey: APPKEY }]));

    await run(...RANGE, "--json");

    expect(stdout()).not.toContain(APPKEY);
    expect(JSON.parse(stdout())).toEqual(response([{ ...event, appKey: "<appkey>" }]));
  });

  it("--quiet 은 이벤트 ID 만 한 줄씩 낸다", async () => {
    respond(response([event, event]));

    await run(...RANGE, "--quiet");

    expect(stdout()).toBe("event_id.sample\nevent_id.sample\n");
  });

  it("빈 결과는 stdout 에 결과 없음을 낸다", async () => {
    respond(response([]));

    await run(...RANGE);

    expect(stdout()).toBe("결과 없음\n");
  });

  it("다음 페이지가 있으면 stderr 로 알리고 stdout 은 JSON 만 낸다", async () => {
    respond(response([event], false));

    await run(...RANGE, "--json", "--page", "2");

    expect(stderr()).toContain("--page 3");
    expect(() => JSON.parse(stdout())).not.toThrow();
  });

  it.each([
    ["cloudtrail 블록이 없으면", { userAccessKey: uak }, "--cloudtrail-appkey"],
    ["cloudtrail appkey 가 비어 있으면", { userAccessKey: uak, cloudtrail: { appkey: "" } }, "--cloudtrail-appkey"],
    ["UAK 가 없으면", { cloudtrail: { appkey: APPKEY } }, "nhncloud configure"],
  ])("%s 요청 없이 configure 방법을 알린다", async (_name, profile, hint) => {
    await writeProfile(profile);

    await expect(run(...RANGE)).rejects.toMatchObject({
      exitCode: EXIT_CONFIG_ERROR,
      message: expect.stringContaining(hint),
    });
    expect(ky.post).not.toHaveBeenCalled();
  });

  it("공공망 profile 은 공공망 주소로 보낸다", async () => {
    await writeProfile({ environment: "gov", userAccessKey: uak, cloudtrail: { appkey: APPKEY } });
    respond(response([]));

    await run(...RANGE);

    expect(String(vi.mocked(ky.post).mock.calls[0]?.[0])).toMatch(/^https:\/\/cloud-trail\.api\.gov-nhncloudservice\.com\//);
  });

  it("cloudtrail appkey 를 저장해도 같은 profile 의 다른 블록은 남는다", async () => {
    const profile = { environment: "gov", userAccessKey: uak, dnsplus: { appkey: "test-dnsplus-appkey" } };
    await writeProfile(profile);

    await credentials.setServiceCredential("default", "cloudtrail", { appkey: APPKEY });

    expect(JSON.parse(await readFile(credentialsPath, "utf-8")).profiles.default).toEqual({
      ...profile,
      cloudtrail: { appkey: APPKEY },
    });
  });
});
