import { describe, expect, it } from "vitest";
import { EXIT_PARAM_ERROR } from "../../utils/exit-codes.js";
import { eventIds, hasNextPage, parseMember, toEventRow } from "./helpers.js";

describe("--member 값 해석", () => {
  it("이메일은 NHN Cloud 회원 조건으로 보낸다", () => {
    expect(parseMember(" user@example.com ")).toEqual({ memberType: "TOAST", emailAddress: "user@example.com" });
  });

  it("UUID 는 idNo 조건으로 보낸다", () => {
    expect(parseMember("00000000-1111-2222-3333-444444444444")).toEqual({
      idNo: "00000000-1111-2222-3333-444444444444",
    });
  });

  it("그 밖의 값은 IAM 회원의 userCode 로 보낸다", () => {
    expect(parseMember("iam-user")).toEqual({ memberType: "IAM", userCode: "iam-user" });
  });

  it.each(["", "   "])("빈 값 %j 은 거절한다", (value) => {
    expect(() => parseMember(value)).toThrow(expect.objectContaining({ exitCode: EXIT_PARAM_ERROR }));
  });
});

describe("이벤트 표 한 줄", () => {
  const event = {
    eventTime: "2019-11-01T10:31:49.348+0000",
    eventId: "event_id.sample",
    userName: "홍길동",
    userIp: "192.0.2.10",
    eventTarget: { targetMembers: [{ name: "홍길동" }, { name: "김예시" }] },
  };

  it("콜론 없는 시간대의 eventTime 을 KST 로 보이고 대상 이름을 잇는다", () => {
    expect(toEventRow(event)).toEqual([
      "2019-11-01 19:31:49",
      "event_id.sample",
      "홍길동",
      "192.0.2.10",
      "홍길동, 김예시",
    ]);
  });

  it("targetMembers 가 객체 하나여도 이름을 읽는다", () => {
    expect(toEventRow({ ...event, eventTarget: { targetMembers: { name: "홍길동", userCode: 1 } } })[4]).toBe("홍길동");
  });

  it.each([
    ["빈 객체", {}],
    ["null 항목", null],
    ["타입이 다른 값", { eventTime: 1, eventId: null, userName: {}, userIp: 2, eventTarget: { targetMembers: [null, "x"] } }],
  ])("%s 은 모든 칸을 - 로 둔다", (_name, value) => {
    expect(toEventRow(value)).toEqual(["-", "-", "-", "-", "-"]);
  });

  it("읽을 수 없는 eventTime 은 원문을 보인다", () => {
    expect(toEventRow({ eventTime: "어제" })[0]).toBe("어제");
  });

  it("서버 문자열의 제어 문자를 그대로 내지 않는다", () => {
    expect(toEventRow({ userName: "a\u001b[31m", eventTarget: { targetMembers: { name: "b\n" } } })).toEqual([
      "-", "-", "a?[31m", "-", "b?",
    ]);
  });

  it("quiet 용 ID 는 eventId 가 있는 항목만 담는다", () => {
    expect(eventIds([event, {}, null, { eventId: "" }, event])).toEqual(["event_id.sample", "event_id.sample"]);
  });
});

describe("다음 페이지 판단", () => {
  it.each([
    [{ last: false }, 0, true],
    [{ last: true, totalPages: 5 }, 0, false],
    [{ totalPages: 3 }, 1, true],
    [{ totalPages: 3 }, 2, false],
    [{}, 0, false],
  ])("page %j 의 %i 쪽은 %s", (page, requested, expected) => {
    expect(hasNextPage(page, requested)).toBe(expected);
  });
});
