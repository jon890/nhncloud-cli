import { Command } from "commander";
import { startSpinner, stopSpinner } from "../../utils/spinner.js";
import { output, type OutputOptions } from "../../formatters/table.js";
import { sanitizeForTerminal } from "../../utils/terminal.js";
import { NhnCloudCliError } from "../../utils/errors.js";
import { formatAttachedTo, resolveNetworkClient } from "../network/helpers.js";
import type { FloatingIp, NetworkPort } from "../../services/network/types.js";

interface ListGlobalOpts extends OutputOptions {
  region?: string;
  profile?: string;
}

export const listCommand = new Command("list")
  .description("Floating IP 목록과 연결된 자원의 종류를 조회한다")
  .option("--region <region>", "region override (기본: iaas 자격증명의 region)")
  .option("--profile <name>", "사용할 profile 이름")
  .action(async (_opts: unknown, cmd: Command) => {
    const opts = cmd.optsWithGlobals<ListGlobalOpts>();

    // ── 1. 자격증명 + token 획득 (spinner 시작 전) ──
    const { client } = await resolveNetworkClient(opts);

    // ── 2. API 호출 (spinner 내부) ──
    startSpinner("Floating IP 목록 조회 중...");

    // --quiet 는 id 만 내므로 포트를 조회하지 않는다. --json 이 함께 오면 JSON 을 낸다.
    const needsOwner = Boolean(opts.json) || !opts.quiet;
    let fips: FloatingIp[];
    let ports: NetworkPort[] = [];
    let portError: string | null = null;
    try {
      fips = await client.listFloatingIps();
      if (needsOwner && fips.some((f) => f.port_id !== null)) {
        try {
          ports = await client.listPorts();
        } catch (err) {
          portError = err instanceof NhnCloudCliError ? err.message : "알 수 없는 오류";
        }
      }
    } catch (err) {
      stopSpinner(false);
      throw err;
    }
    stopSpinner(true);

    // ── 3. 출력 ──
    // 연결된 IP 의 종류를 알 수 없으면 미연결(`-`)과 구분해 `unknown` 으로 낸다.
    const owners = new Map(ports.map((port) => [port.id, port.device_owner || null]));
    const items = fips.map((f) => ({
      ...f,
      device_owner: f.port_id === null ? null : owners.get(f.port_id) ?? null,
    }));

    if (portError !== null) {
      process.stderr.write(
        `경고: 포트를 조회하지 못해 연결된 자원의 종류를 unknown 으로 표시합니다: ${sanitizeForTerminal(portError)}\n`,
      );
    } else if (needsOwner) {
      const unknownCount = items.filter((f) => f.port_id !== null && f.device_owner === null).length;
      if (unknownCount > 0) {
        process.stderr.write(
          `경고: 공인 IP ${unknownCount}개는 포트에서 자원의 종류를 알 수 없어 unknown 으로 표시합니다. 미연결이 아닙니다.\n`,
        );
      }
    }

    output(opts, {
      headers: ["id", "floating_ip_address", "status", "port_id", "fixed_ip_address", "attached_to"],
      rows: items.map((f) => [
        f.id,
        f.floating_ip_address,
        f.status,
        f.port_id ?? "-",
        f.fixed_ip_address ?? "-",
        f.port_id === null ? "-"
          : f.device_owner === null ? "unknown" : sanitizeForTerminal(formatAttachedTo(f.device_owner)),
      ]),
      raw: items,
      ids: items.map((f) => f.id),
    });
  });
