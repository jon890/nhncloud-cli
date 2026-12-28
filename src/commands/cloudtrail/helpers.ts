import {
  getProfileEnvironment,
  getUserAccessKey,
  resolveProfileName,
} from "../../config/credentials.js";
import { CloudTrailClient } from "../../services/cloudtrail/client.js";
import type { CloudTrailMemberCondition } from "../../services/cloudtrail/types.js";
import { NhnCloudCliError } from "../../utils/errors.js";
import { EXIT_PARAM_ERROR } from "../../utils/exit-codes.js";
import { sanitizeForTerminal } from "../../utils/terminal.js";
import { utcToKst } from "../../utils/time.js";
import { resolveServiceAppKey } from "../service-appkey.js";

/** profile → cloudtrail appkey → 망 → 공통 UAK 순서로 client 를 만든다. 설정이 없으면 요청 전에 끝난다. */
export async function resolveCloudTrailClient(profile?: string): Promise<CloudTrailClient> {
  const profileName = await resolveProfileName(profile);
  const appKey = await resolveServiceAppKey(
    "cloudtrail",
    profileName,
    "CloudTrail appkey가 없습니다. nhncloud configure --cloudtrail-appkey <key>로 설정하세요.",
  );
  const environment = await getProfileEnvironment(profileName);
  const uak = await getUserAccessKey(profileName);
  return new CloudTrailClient(uak.id, uak.secret, appKey, environment);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `--member` 값의 모양으로 요청의 member 조건을 정한다. 이메일, UUID(idNo), 그 밖은 IAM userCode 다. */
export function parseMember(value: string): CloudTrailMemberCondition {
  const member = value.trim();
  if (!member) {
    throw new NhnCloudCliError("--member 값은 비어 있을 수 없습니다.", EXIT_PARAM_ERROR);
  }
  if (EMAIL_PATTERN.test(member)) return { memberType: "TOAST", emailAddress: member };
  if (UUID_PATTERN.test(member)) return { idNo: member };
  return { memberType: "IAM", userCode: member };
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function cell(value: unknown): string {
  return typeof value === "string" && value !== "" ? sanitizeForTerminal(value) : "-";
}

/** 대상 회원 이름. 문서 표는 객체, 예제는 배열이라 둘 다 받는다. */
function targetNames(eventTarget: unknown): string {
  const members: unknown = asRecord(eventTarget)["targetMembers"];
  const names = (Array.isArray(members) ? members : [members])
    .map((member) => asRecord(member)["name"])
    .filter((name): name is string => typeof name === "string" && name !== "");
  return names.length > 0 ? sanitizeForTerminal(names.join(", ")) : "-";
}

/** 표 한 줄. 값이 없거나 타입이 다른 칸은 `-` 로 두고 조회를 실패시키지 않는다. */
export function toEventRow(event: unknown): string[] {
  const record = asRecord(event);
  const eventTime = record["eventTime"];
  const kst = typeof eventTime === "string" ? utcToKst(eventTime) : "";
  return [
    kst || cell(eventTime),
    cell(record["eventId"]),
    cell(record["userName"]),
    cell(record["userIp"]),
    targetNames(record["eventTarget"]),
  ];
}

/** `--quiet` 로 낼 이벤트 ID. 없는 항목은 뺀다. */
export function eventIds(events: unknown[]): string[] {
  return events
    .map((event) => asRecord(event)["eventId"])
    .filter((id): id is string => typeof id === "string" && id !== "")
    .map(sanitizeForTerminal);
}

/** 응답의 페이지 정보로 다음 페이지가 있는지 본다. `last` 가 없으면 totalPages 로 판단한다. */
export function hasNextPage(page: Record<string, unknown>, requestedPage: number): boolean {
  if (typeof page["last"] === "boolean") return !page["last"];
  const totalPages = page["totalPages"];
  return typeof totalPages === "number" && requestedPage + 1 < totalPages;
}
