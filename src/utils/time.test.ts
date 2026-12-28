import { describe, expect, it } from "vitest";
import { EXIT_PARAM_ERROR } from "./exit-codes.js";
import { MIN_SPLIT_WINDOW_MS, resolveTime, splitTimeRange, toUtcTimestamp, utcToKst } from "./time.js";

describe("splitTimeRange", () => {
  it("인접 창이 같은 경계를 공유하고 마지막 창은 원래 끝에서 끝난다", () => {
    const windows = splitTimeRange(
      "2026-08-03T00:00:00+09:00",
      "2026-08-03T05:00:00+09:00",
      2 * 60 * 60 * 1000,
    );

    expect(windows).toEqual([
      { from: "2026-08-03T00:00:00+09:00", to: "2026-08-03T02:00:00+09:00" },
      { from: "2026-08-03T02:00:00+09:00", to: "2026-08-03T04:00:00+09:00" },
      { from: "2026-08-03T04:00:00+09:00", to: "2026-08-03T05:00:00+09:00" },
    ]);
    expect(windows[0]?.to).toBe(windows[1]?.from);
    expect(windows[1]?.to).toBe(windows[2]?.from);
    expect(windows.at(-1)?.to).toBe("2026-08-03T05:00:00+09:00");
  });

  it("창이 전체 범위 이상이면 입력 범위 하나를 그대로 반환한다", () => {
    expect(
      splitTimeRange(
        "2026-08-03T00:00:00Z",
        "2026-08-04T00:00:00Z",
        24 * 60 * 60 * 1000,
      ),
    ).toEqual([{ from: "2026-08-03T00:00:00Z", to: "2026-08-04T00:00:00Z" }]);
  });

  it("최소 창보다 작으면 파라미터 오류로 거부한다", () => {
    expect(() =>
      splitTimeRange(
        "2026-08-03T00:00:00Z",
        "2026-08-03T01:00:00Z",
        MIN_SPLIT_WINDOW_MS - 1,
      ),
    ).toThrowError(expect.objectContaining({ exitCode: EXIT_PARAM_ERROR }));
  });

  it("오프셋 입력과 밀리초 단위 창 크기에서도 파싱 가능한 초 단위 경계를 만든다", () => {
    const windows = splitTimeRange(
      "2026-08-03T00:00:00+09:00",
      "2026-08-03T00:20:01+09:00",
      600_500,
    );

    expect(windows[0]?.to).toBe("2026-08-03T00:10:00+09:00");
    expect(windows.flatMap(({ from, to }) => [from, to]).every(
      (boundary) => Number.isFinite(new Date(boundary).getTime()),
    )).toBe(true);
  });

  // splitTimeRange 는 순수 함수라 어떤 표기가 들어와도 양 끝을 보존해야 한다.
  // CLI 경로에서는 resolveTime 이 date-only 를 먼저 거부하므로 이 입력은 도달하지 않는다.
  it("date-only 입력에서도 첫 창 from 과 마지막 창 to 가 입력 원본과 같다", () => {
    const windows = splitTimeRange(
      "2026-08-03",
      "2026-08-04",
      12 * 60 * 60 * 1000,
    );

    expect(windows[0]?.from).toBe("2026-08-03");
    expect(windows.at(-1)?.to).toBe("2026-08-04");
  });
});

describe("resolveTime", () => {
  it("초나 시간대가 빠진 값은 거부한다", () => {
    // 아래 셋 모두 서버가 "invalid datetime format" 400 으로 거부하는 것을 실측했다
    for (const partial of ["2026-08-03", "2026-08-03T00:00", "2026-08-03T00:00:00"]) {
      expect(() => resolveTime(partial)).toThrow("초와 시간대까지 지정해야 합니다");
      expect(() => resolveTime(partial)).toThrowError(
        expect.objectContaining({ exitCode: EXIT_PARAM_ERROR }),
      );
    }
  });

  it("초와 시간대를 갖춘 ISO8601 만 그대로 통과시킨다", () => {
    expect(resolveTime("2026-08-03T00:00:00+09:00")).toBe("2026-08-03T00:00:00+09:00");
    expect(resolveTime("2026-08-03T00:00:00Z")).toBe("2026-08-03T00:00:00Z");
  });
});

describe("utcToKst", () => {
  it.each([
    ["2026-12-20T13:11:17.000000", "2026-12-20 22:11:17"],
    ["2026-12-20T14:59:59.999999", "2026-12-20 23:59:59"],
    ["2026-12-20T15:00:00.000000", "2026-12-21 00:00:00"],
    ["2026-12-31T15:00:00", "2027-01-01 00:00:00"],
    ["2026-12-20T13:11:17Z", "2026-12-20 22:11:17"],
    ["2026-12-20T22:11:17+09:00", "2026-12-20 22:11:17"],
  ])("%s → %s", (input, expected) => {
    expect(utcToKst(input)).toBe(expected);
  });

  it.each(["", "2026-12-20", "not-a-time", "2026-13-01T00:00:00"])("읽을 수 없는 %j 는 빈 문자열이다", (input) => {
    expect(utcToKst(input)).toBe("");
  });
});

describe("utcToKst 의 콜론 없는 시간대", () => {
  it("CloudTrail 의 +0000 표기를 UTC 로 읽는다", () => {
    expect(utcToKst("2019-11-01T10:31:49.348+0000")).toBe("2019-11-01 19:31:49");
  });

  it("콜론 없는 다른 오프셋도 적용한다", () => {
    expect(utcToKst("2019-11-01T10:31:49+0900")).toBe("2019-11-01 10:31:49");
  });
});

describe("toUtcTimestamp", () => {
  it("오프셋 시각을 밀리초까지 있는 UTC 로 바꾼다", () => {
    expect(toUtcTimestamp("2019-09-01T11:00:00+09:00")).toBe("2019-09-01T02:00:00.000Z");
  });

  it.each(["2019-02-30T00:00:00Z", "2019-13-01T00:00:00Z", "2019-09-01T25:00:00Z"])(
    "없는 날짜나 시각 %s 은 다른 날로 넘기지 않고 거절한다",
    (value) => {
      expect(() => toUtcTimestamp(value)).toThrow(expect.objectContaining({ exitCode: EXIT_PARAM_ERROR }));
    },
  );
});
