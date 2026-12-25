import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { InstanceClient } from "../../services/instance/client.js";
import type { InstanceAction, Server } from "../../services/instance/types.js";
import { NhnCloudCliError } from "../../utils/errors.js";
import { EXIT_API_ERROR, EXIT_PARAM_ERROR } from "../../utils/exit-codes.js";
import { actionsCommand } from "./actions.js";
import { resolveInstanceClient } from "./helpers.js";

vi.mock("./helpers.js", () => ({ resolveInstanceClient: vi.fn() }));
vi.mock("../../utils/spinner.js", () => ({ startSpinner: vi.fn(), stopSpinner: vi.fn() }));

const client = new InstanceClient("token", "https://example.com/v2/tenant-1", "https://example.com/v2");
const listServers = vi.spyOn(client, "list");
const listActions = vi.spyOn(client, "listActions");

const server = (id: string, name: string): Server => ({
  id, name, status: "ACTIVE", addresses: {}, flavor: { id: "flavor-1" }, image: "",
  key_name: null, created: "2026-01-01T00:00:00Z", updated: "2026-01-01T00:00:00Z",
});

const action = (name: string, startTime: string, userId: string | null): InstanceAction => ({
  instance_uuid: "instance-1", request_id: `req-${name}`, action: name, start_time: startTime,
  user_id: userId, project_id: null, message: null,
});

// 일부러 시각 순이 아니게 둔다. reboot 는 KST 로 날짜가 넘어간다.
const actions = [
  action("create", "2026-12-19T01:00:00.000000", "user-1"),
  action("reboot", "2026-12-20T15:30:00.000000", null),
  action("resize", "2026-12-20T13:11:17.000000", "user-2"),
];

function program(): Command {
  return new Command("nhncloud").exitOverride().option("--json").option("--quiet").addCommand(actionsCommand);
}

async function run(...args: string[]): Promise<void> {
  // 같은 Command 객체를 다시 parse 하므로 이전 --name 값을 지운다.
  actionsCommand.setOptionValue("name", undefined);
  await program().parseAsync(["node", "nhncloud", ...args]);
}

describe("instance actions 명령", () => {
  let stdout: MockInstance<typeof process.stdout.write>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(resolveInstanceClient).mockResolvedValue({ client, profileName: "default" });
    listServers.mockResolvedValue([server("instance-1", "web"), server("instance-2", "db")]);
    listActions.mockResolvedValue(actions);
    stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });

  afterEach(() => {
    stdout.mockRestore();
  });

  function stdoutText(): string {
    return stdout.mock.calls.map((call) => String(call[0])).join("");
  }

  it("기본 출력은 최근 순이고 UTC 원문과 KST 를 보이며 null 은 빈 칸이다", async () => {
    await run("actions", "instance-1");

    expect(listActions).toHaveBeenCalledWith("instance-1");
    expect(listServers).not.toHaveBeenCalled();
    const lines = stdoutText()
      .replace(/\x1b\[[0-9;]*m/g, "")
      .split("\n")
      .filter((line) => line.startsWith("│"))
      .map((line) => line.split("│").slice(1, -1).map((cell) => cell.trim()));
    expect(lines).toEqual([
      ["action", "start_time", "KST", "request_id", "user_id"],
      ["reboot", "2026-12-20T15:30:00.000000", "2026-12-21 00:30:00", "req-reboot", ""],
      ["resize", "2026-12-20T13:11:17.000000", "2026-12-20 22:11:17", "req-resize", "user-2"],
      ["create", "2026-12-19T01:00:00.000000", "2026-12-19 10:00:00", "req-create", "user-1"],
    ]);
  });

  it("--json 은 응답 배열을 순서까지 그대로 낸다", async () => {
    await run("--json", "actions", "instance-1");

    expect(JSON.parse(stdoutText())).toEqual(actions);
  });

  it("--quiet 는 request_id 만 최근 순으로 한 줄씩 낸다", async () => {
    await run("--quiet", "actions", "instance-1");

    expect(stdoutText()).toBe("req-reboot\nreq-resize\nreq-create\n");
  });

  it("서버 문자열의 제어 문자를 table 과 quiet 에서 치환한다", async () => {
    listActions.mockResolvedValue([
      { ...actions[0], request_id: "req-\x1b[2J" },
    ]);

    await run("--quiet", "actions", "instance-1");

    expect(stdoutText()).toBe("req-?[2J\n");
  });

  it.each([
    ["기본", [], "결과 없음\n"],
    ["--json", ["--json"], "[]\n"],
    ["--quiet", ["--quiet"], ""],
  ])("빈 목록은 성공이다 (%s)", async (_label, flags, expected) => {
    listActions.mockResolvedValue([]);

    await run(...flags, "actions", "instance-1");

    expect(stdoutText()).toBe(expected);
  });

  it.each([
    ["둘 다 지정", ["instance-1", "--name", "web"]],
    ["둘 다 없음", []],
    ["빈 ID", [""]],
    ["빈 이름", ["--name", ""]],
  ])("대상이 %s 이면 요청 전에 종료 코드 3이다", async (_label, args) => {
    await expect(run("actions", ...args)).rejects.toMatchObject({ exitCode: EXIT_PARAM_ERROR });

    expect(resolveInstanceClient).not.toHaveBeenCalled();
    expect(listServers).not.toHaveBeenCalled();
    expect(listActions).not.toHaveBeenCalled();
  });

  it("--name 은 정확히 같은 이름의 인스턴스를 조회한다", async () => {
    await run("--quiet", "actions", "--name", "db");

    expect(listActions).toHaveBeenCalledWith("instance-2");
  });

  it.each(["we", "WEB", "instance-1"])(
    "--name %s 처럼 같은 이름이 없으면 종료 코드 3이고 UUID 로 해석하지 않는다",
    async (name) => {
      await expect(run("actions", "--name", name)).rejects.toMatchObject({
        exitCode: EXIT_PARAM_ERROR,
        message: `인스턴스을(를) 찾을 수 없습니다: ${JSON.stringify(name)}`,
      });
      expect(listActions).not.toHaveBeenCalled();
    },
  );

  it("--name 값이 다른 인스턴스의 UUID 와 같아도 이름이 같은 쪽을 고른다", async () => {
    listServers.mockResolvedValue([server("instance-1", "web"), server("instance-2", "instance-1")]);

    await run("--quiet", "actions", "--name", "instance-1");

    expect(listActions).toHaveBeenCalledWith("instance-2");
  });

  it("같은 이름이 여럿이면 고르지 않고 후보 UUID 를 알린다", async () => {
    listServers.mockResolvedValue([server("instance-b", "web"), server("instance-a", "web")]);

    await expect(run("actions", "--name", "web")).rejects.toMatchObject({
      exitCode: EXIT_PARAM_ERROR,
      message: '인스턴스 이름이 중복됩니다: "web" (후보 UUID: instance-a, instance-b)',
    });
    expect(listActions).not.toHaveBeenCalled();
  });

  it("조회 오류를 그대로 전파하고 stdout 에는 아무것도 쓰지 않는다", async () => {
    listActions.mockRejectedValue(new NhnCloudCliError("인스턴스를 찾지 못했습니다: none", EXIT_API_ERROR));

    await expect(run("actions", "none")).rejects.toMatchObject({ exitCode: EXIT_API_ERROR });
    expect(stdoutText()).toBe("");
  });

  it("--region 과 --profile 을 client 해석에 넘긴다", async () => {
    await run("--quiet", "actions", "instance-1", "--region", "kr2", "--profile", "other");

    expect(resolveInstanceClient).toHaveBeenCalledWith(
      expect.objectContaining({ region: "kr2", profile: "other" }),
    );
  });
});
