import type { NhnEnvelope } from "../../api/envelope.js";

/**
 * 이벤트를 일으킨 회원 조건. NHN Cloud 회원은 emailAddress 만, IAM 회원은 userCode 만 보낸다.
 * idNo 는 서버가 다른 회원 조건보다 먼저 적용한다.
 * `TOAST` 는 공식 요청 예제의 값이며 실호출로 확인하지 못했다(docs/features/cloudtrail/design.md).
 */
export type CloudTrailMemberCondition =
  | { memberType: "TOAST"; emailAddress: string }
  | { memberType: "IAM"; userCode: string }
  | { idNo: string };

export interface CloudTrailSearchRequest {
  /** UTC `2019-09-01T02:00:00.000Z` */
  startDate: string;
  endDate: string;
  /** 문서 표에서는 필수지만 없이 조회할 수 있는지 확인하지 못했다. 사용자가 주지 않으면 뺀다. */
  eventId?: string;
  member?: CloudTrailMemberCondition;
  /** page 는 0 부터다. */
  page: { limit: number; page: number };
}

/**
 * v2.0 이벤트 조회 응답. `body` 가 아니라 `header` 와 나란히 `page` 가 온다.
 * 공식 문서의 표와 예제가 이벤트 안의 필드 타입에서 서로 어긋나고 정상 응답을 실호출로 확인하지 못해,
 * content 항목은 타입을 단언하지 않고 쓰는 쪽에서 값마다 확인한다.
 */
export interface CloudTrailSearchResponse {
  header: NhnEnvelope<unknown>["header"];
  page: { content: unknown[]; [key: string]: unknown };
  [key: string]: unknown;
}
