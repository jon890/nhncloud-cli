import { NhnCloudCliError } from "../../utils/errors.js";
import { EXIT_API_ERROR } from "../../utils/exit-codes.js";
import { sanitizeForTerminal } from "../../utils/terminal.js";

/** 이벤트 조회에 필요한 권한. */
export const CLOUDTRAIL_PERMISSION = "CloudTrail:EventLog.List";

/** 잘못된 앱키에 오는 결과 코드. 가짜 앱키로 두 망에서 확인했다(docs/features/cloudtrail/design.md). */
const INVALID_APPKEY_CODE = "40001";

export const PERMISSION_HINT = `${CLOUDTRAIL_PERMISSION} 권한이 있는지 확인하세요.`;

/**
 * 봉투 header 의 실패를 사용자 오류로 바꾼다. 종료 코드는 1 이다.
 * 권한 오류의 결과 코드는 문서에 없어 코드를 추측해 나누지 않고, 앱키 오류가 아니면 필요한 권한을 함께 알린다.
 * resultCode 와 resultMessage 는 호출부가 비밀값을 가린 뒤 넘긴다.
 */
export function cloudTrailEnvelopeError(
  resultCode: string,
  resultMessage: string,
  eventIdOmitted: boolean,
): NhnCloudCliError {
  const code = sanitizeForTerminal(resultCode);
  const lines = [`CloudTrail API 오류: ${sanitizeForTerminal(resultMessage)} (resultCode ${code})`];

  if (code === INVALID_APPKEY_CODE) {
    lines.push("profile 의 cloudtrail appkey 를 확인하세요 (nhncloud configure --cloudtrail-appkey <key>).");
  } else {
    lines.push(PERMISSION_HINT);
    if (eventIdOmitted) {
      lines.push("eventId 는 API 문서에서 필수 값입니다. --event-id <id> 를 넣어 다시 실행해 보세요.");
    }
  }

  return new NhnCloudCliError(lines.join("\n"), EXIT_API_ERROR);
}
