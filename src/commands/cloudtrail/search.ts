import { Command } from "commander";
import { output, type OutputOptions } from "../../formatters/table.js";
import { NhnCloudCliError } from "../../utils/errors.js";
import { EXIT_PARAM_ERROR } from "../../utils/exit-codes.js";
import { startSpinner, stopSpinner } from "../../utils/spinner.js";
import { resolveTime, toUtcTimestamp } from "../../utils/time.js";
import type { CloudTrailSearchResponse } from "../../services/cloudtrail/types.js";
import { parseIntegerOption, parseNonNegativeIntegerOption } from "../parse-options.js";
import {
  eventIds,
  hasNextPage,
  parseMember,
  resolveCloudTrailClient,
  toEventRow,
} from "./helpers.js";

interface SearchOptions extends OutputOptions {
  from: string;
  to: string;
  eventId?: string;
  member?: string;
  limit: string;
  page: string;
  profile?: string;
}

export const searchCommand = new Command("search")
  .description("CloudTrail 이벤트 조회")
  .requiredOption("--from <time>", "조회 시작: 초·시간대 포함 ISO8601 또는 상대시간 (1h/30m/2d/now)")
  .requiredOption("--to <time>", "조회 끝: 초·시간대 포함 ISO8601 또는 상대시간")
  .option("--event-id <id>", "이벤트 ID 조건")
  .option("--member <value>", "이벤트를 일으킨 회원: 이메일, idNo(UUID) 또는 IAM userCode")
  .option("--limit <n>", "페이지 크기 (1~1000)", "20")
  .option("--page <n>", "페이지 번호 (첫 페이지는 0)", "0")
  .option("--profile <name>", "사용할 profile 이름")
  .action(async (_opts: unknown, cmd: Command) => {
    const opts = cmd.optsWithGlobals<SearchOptions>();

    // ── 1. 입력 검증 (설정 읽기와 요청 전) ──
    const limit = parseIntegerOption(opts.limit, "--limit", { min: 1, max: 1000 });
    const page = parseNonNegativeIntegerOption(opts.page, "--page");
    const eventId = opts.eventId?.trim();
    if (eventId === "") {
      throw new NhnCloudCliError("--event-id 값은 비어 있을 수 없습니다.", EXIT_PARAM_ERROR);
    }
    const member = opts.member === undefined ? undefined : parseMember(opts.member);
    const startDate = toUtcTimestamp(resolveTime(opts.from));
    const endDate = toUtcTimestamp(resolveTime(opts.to));
    if (Date.parse(startDate) > Date.parse(endDate)) {
      throw new NhnCloudCliError("from 이 to 보다 늦습니다.", EXIT_PARAM_ERROR);
    }

    // ── 2. appkey + 공통 UAK 해석 ──
    const client = await resolveCloudTrailClient(opts.profile);

    // ── 3. API 호출 ──
    startSpinner("이벤트 조회 중...");
    let response: CloudTrailSearchResponse;
    try {
      response = await client.searchEvents({
        startDate,
        endDate,
        ...(eventId !== undefined ? { eventId } : {}),
        ...(member !== undefined ? { member } : {}),
        page: { limit, page },
      });
    } catch (err) {
      stopSpinner(false);
      throw err;
    }
    stopSpinner(true);

    // ── 4. 출력 (--json 은 응답 전체, --quiet 는 이벤트 ID) ──
    const events = response.page.content;
    output(opts, {
      headers: ["시각(KST)", "이벤트 ID", "요청자 이름", "요청자 IP", "대상"],
      rows: events.map(toEventRow),
      raw: response,
      ids: eventIds(events),
    });

    if (hasNextPage(response.page, page)) {
      process.stderr.write(`안내: 다음 페이지가 있습니다. --page ${page + 1} 로 이어서 조회합니다.\n`);
    }
  });
