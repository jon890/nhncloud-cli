import { Command } from "commander";
import { startSpinner, stopSpinner } from "../../utils/spinner.js";
import { output, type OutputOptions } from "../../formatters/table.js";
import { NhnCloudCliError } from "../../utils/errors.js";
import { EXIT_PARAM_ERROR } from "../../utils/exit-codes.js";
import { sanitizeForTerminal } from "../../utils/terminal.js";
import { utcToKst } from "../../utils/time.js";
import { requireResourceInput, resolveFromList } from "../resource-resolver.js";
import { resolveInstanceClient } from "./helpers.js";
import type { InstanceClient } from "../../services/instance/client.js";
import type { InstanceAction } from "../../services/instance/types.js";

interface ActionsGlobalOpts extends OutputOptions {
  name?: string;
  region?: string;
  profile?: string;
}

type ActionsTarget = { id: string } | { name: string };

function resolveTarget(id: string | undefined, name: string | undefined): ActionsTarget {
  if (id !== undefined && name === undefined) return { id: requireResourceInput(id, "인스턴스") };
  if (name !== undefined && id === undefined) return { name: requireResourceInput(name, "인스턴스") };
  throw new NhnCloudCliError(
    "<instance-id> 와 --name <instance-name> 가운데 하나만 지정해야 합니다.",
    EXIT_PARAM_ERROR,
  );
}

async function findIdByName(client: InstanceClient, name: string): Promise<string> {
  const servers = await client.list();
  // 이름이 같은 것만 넘겨, --name 값이 UUID 모양이어도 id 로 고르지 않게 한다.
  return resolveFromList(servers.filter((server) => server.name === name), name, "인스턴스");
}

/** 최근 순. start_time 은 같은 형식의 UTC 문자열이라 문자열 비교가 시각 비교다. */
function sortRecentFirst(actions: InstanceAction[]): InstanceAction[] {
  return [...actions].sort((a, b) =>
    a.start_time < b.start_time ? 1 : a.start_time > b.start_time ? -1 : 0,
  );
}

export const actionsCommand = new Command("actions")
  .description("인스턴스 작업 이력(reboot, resize, stop 등)을 최근 순으로 조회한다")
  .argument("[instance-id]", "인스턴스 ID (--name 과 둘 중 하나)")
  .option("--name <instance-name>", "이름이 정확히 같은 인스턴스를 대상으로 지정")
  .option("--region <region>", "region override (기본: iaas 자격증명의 region)")
  .option("--profile <name>", "사용할 profile 이름")
  .action(async (id: string | undefined, _opts: unknown, cmd: Command) => {
    const opts = cmd.optsWithGlobals<ActionsGlobalOpts>();

    // ── 1. 대상 옵션 검증 (요청 전) → 자격증명 + token 획득 ──
    const target = resolveTarget(id, opts.name);
    const { client } = await resolveInstanceClient(opts);

    // ── 2. API 호출 (spinner 내부) ──
    startSpinner("인스턴스 작업 이력 조회 중...");

    let actions: InstanceAction[];
    try {
      const serverId = "id" in target ? target.id : await findIdByName(client, target.name);
      actions = await client.listActions(serverId);
    } catch (err) {
      stopSpinner(false);
      throw err;
    }

    stopSpinner(true);

    // ── 3. 출력 (--json 은 응답 배열 그대로, table·quiet 는 최근 순) ──
    const sorted = sortRecentFirst(actions);

    output(opts, {
      headers: ["action", "start_time", "KST", "request_id", "user_id"],
      rows: sorted.map((a) =>
        [a.action, a.start_time, utcToKst(a.start_time), a.request_id, a.user_id ?? ""].map(
          sanitizeForTerminal,
        ),
      ),
      raw: actions,
      ids: sorted.map((a) => sanitizeForTerminal(a.request_id)),
    });
  });
