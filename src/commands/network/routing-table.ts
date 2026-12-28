import { Command } from "commander";
import { output, printTable, type OutputOptions } from "../../formatters/table.js";
import type { RelatedGateway, RoutingTableDetail, RoutingTableSummary } from "../../services/network/types.js";
import { NhnCloudCliError } from "../../utils/errors.js";
import { startSpinner, stopSpinner } from "../../utils/spinner.js";
import { sanitizeForTerminal } from "../../utils/terminal.js";
import { requireResourceInput } from "../resource-resolver.js";
import { resolveNetworkClient, withOptions } from "./helpers.js";

interface RoutingTableOpts extends OutputOptions {
  region?: string;
  profile?: string;
}

// 공식 VPC API 가이드의 gateways.type 표에 있는 값이다. 표에 없는 값은 원문을 보인다.
const GATEWAY_TYPE_LABELS = new Map([
  ["goblin:natgateway", "NAT Gateway"],
  ["goblin:transition", "Transit Gateway"],
  ["goblin:asterisk", "Transit Hub Attachment"],
  ["goblin:vpngateway", "VPN Gateway"],
  ["goblin:colocation_gateway", "Colocation Gateway"],
  ["goblin:peering", "Peering"],
  ["goblin:inter_project_peering", "Inter-Project Peering"],
  ["goblin:inter_region_peering", "Inter-Region Peering"],
]);

function cell(value: string | null | undefined): string {
  return value ? sanitizeForTerminal(value) : "-";
}

function listCell(values: string[]): string {
  return cell(values.join(","));
}

function routingType(distributed: boolean): string {
  return distributed ? "distributed" : "centralized";
}

const listCommand = withOptions(new Command("list")
  .description("라우팅 테이블 목록을 조회한다 (전체 필드는 --json)"))
  .action(async (_opts: unknown, cmd: Command) => {
    const opts = cmd.optsWithGlobals<RoutingTableOpts>();
    const { client } = await resolveNetworkClient(opts);
    startSpinner("라우팅 테이블 목록 조회 중...");
    let tables: RoutingTableSummary[];
    try {
      tables = await client.listRoutingTables();
    } catch (err) {
      stopSpinner(false);
      throw err;
    }
    stopSpinner(true);
    output(opts, {
      headers: ["id", "name", "default_table", "routing_type", "gateway_name", "vpcs", "subnets"],
      rows: tables.map((t) => [cell(t.id), cell(t.name), String(t.default_table), routingType(t.distributed),
        cell(t.gateway_name), listCell(t.vpcs.map((vpc) => vpc.name || vpc.id)),
        listCell(t.subnets.map((subnet) => subnet.name || subnet.id))]),
      raw: tables,
      ids: tables.map((t) => sanitizeForTerminal(t.id)),
    });
  });

const getCommand = withOptions(new Command("get")
  .description("라우팅 테이블과 경로, 연결된 게이트웨이를 조회한다")
  .argument("<id>", "라우팅 테이블 UUID"))
  .action(async (value: string, _opts: unknown, cmd: Command) => {
    const id = requireResourceInput(value, "라우팅 테이블");
    const opts = cmd.optsWithGlobals<RoutingTableOpts>();
    const { client } = await resolveNetworkClient(opts);
    startSpinner("라우팅 테이블 조회 중...");
    let table: RoutingTableDetail;
    let gateways: RelatedGateway[] | null = null;
    let warning: string | null = null;
    try {
      table = await client.getRoutingTable(id);
      // --quiet 는 id 만 내므로 게이트웨이를 조회하지 않는다. --json 이 함께 오면 JSON 을 낸다.
      if (opts.json || !opts.quiet) {
        try {
          gateways = await client.listRelatedGateways(id);
        } catch (err) {
          warning = err instanceof NhnCloudCliError ? err.message : "알 수 없는 오류";
        }
      }
    } catch (err) {
      stopSpinner(false);
      throw err;
    }
    stopSpinner(true);
    if (warning !== null) {
      process.stderr.write(`경고: 연결된 게이트웨이를 조회하지 못했습니다: ${sanitizeForTerminal(warning)}\n`);
    }
    output(opts, {
      headers: ["field", "value"],
      rows: [["id", cell(table.id)], ["name", cell(table.name)], ["default_table", String(table.default_table)],
        ["routing_type", routingType(table.distributed)], ["state", cell(table.state)],
        ["gateway_id", cell(table.gateway_id)], ["gateway_name", cell(table.gateway_name)],
        ["vpcs", listCell(table.vpcs)], ["subnets", listCell(table.subnets)],
        ["create_time", cell(table.create_time)]],
      raw: { ...table, related_gateways: gateways },
      ids: [sanitizeForTerminal(table.id)],
    });
    if (opts.json || opts.quiet) return;

    process.stdout.write("routes\n");
    printTable(["cidr", "gateway", "gateway_id", "description"],
      table.routes.map((route) => [cell(route.cidr), cell(route.gateway), cell(route.gateway_id),
        cell(route.description)]));
    process.stdout.write("related_gateways\n");
    if (gateways === null) {
      process.stdout.write("조회 실패\n");
      return;
    }
    printTable(["type", "name"],
      gateways.map((gateway) => [cell(GATEWAY_TYPE_LABELS.get(gateway.type) ?? gateway.type), cell(gateway.name)]));
  });

export const routingTableCommand = new Command("routing-table")
  .description("라우팅 테이블 조회")
  .addCommand(listCommand)
  .addCommand(getCommand);
