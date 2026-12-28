import { Command } from "commander";
import { output, type OutputOptions } from "../../formatters/table.js";
import type { NatGateway } from "../../services/network/types.js";
import { startSpinner, stopSpinner } from "../../utils/spinner.js";
import { sanitizeForTerminal } from "../../utils/terminal.js";
import { requireResourceInput } from "../resource-resolver.js";
import { resolveNetworkClient, withOptions } from "./helpers.js";

interface NatGatewayOpts extends OutputOptions {
  region?: string;
  profile?: string;
}

function cell(value: string | null | undefined): string {
  return value ? sanitizeForTerminal(value) : "-";
}

const listCommand = withOptions(new Command("list")
  .description("NAT Gateway 목록을 조회한다 (전체 필드는 --json)"))
  .action(async (_opts: unknown, cmd: Command) => {
    const opts = cmd.optsWithGlobals<NatGatewayOpts>();
    const { client } = await resolveNetworkClient(opts);
    startSpinner("NAT Gateway 목록 조회 중...");
    let gateways: NatGateway[];
    try {
      gateways = await client.listNatGateways();
    } catch (err) {
      stopSpinner(false);
      throw err;
    }
    stopSpinner(true);
    output(opts, {
      headers: ["id", "name", "status", "floating_ip", "fixed_ip", "vpc_id"],
      rows: gateways.map((g) => [cell(g.id), cell(g.name), cell(g.status), cell(g.floating_ip),
        cell(g.fixed_ip), cell(g.vpc_id)]),
      raw: gateways,
      ids: gateways.map((g) => sanitizeForTerminal(g.id)),
    });
  });

const getCommand = withOptions(new Command("get")
  .description("NAT Gateway를 조회한다")
  .argument("<id>", "NAT Gateway UUID"))
  .action(async (value: string, _opts: unknown, cmd: Command) => {
    const id = requireResourceInput(value, "NAT Gateway");
    const opts = cmd.optsWithGlobals<NatGatewayOpts>();
    const { client } = await resolveNetworkClient(opts);
    startSpinner("NAT Gateway 조회 중...");
    let gateway: NatGateway;
    try {
      gateway = await client.getNatGateway(id);
    } catch (err) {
      stopSpinner(false);
      throw err;
    }
    stopSpinner(true);
    output(opts, {
      headers: ["field", "value"],
      rows: [["id", cell(gateway.id)], ["name", cell(gateway.name)], ["status", cell(gateway.status)],
        ["floating_ip", cell(gateway.floating_ip)], ["fixed_ip", cell(gateway.fixed_ip)],
        ["vpc_id", cell(gateway.vpc_id)], ["subnet_id", cell(gateway.subnet_id)],
        ["port_id", cell(gateway.port_id)], ["floatingips_id", cell(gateway.floatingips_id)],
        ["create_time", cell(gateway.create_time)], ["description", cell(gateway.description)]],
      raw: gateway,
      ids: [sanitizeForTerminal(gateway.id)],
    });
  });

export const natGatewayCommand = new Command("nat-gateway")
  .description("NAT Gateway 조회")
  .addCommand(listCommand)
  .addCommand(getCommand);
