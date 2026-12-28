import { afterEach, describe, expect, it, vi } from "vitest";
import { printJson } from "./table.js";

describe("printJson", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function print(data: unknown): string {
    const write = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    printJson(data);
    return write.mock.calls.map((call) => String(call[0])).join("");
  }

  it("DEL 과 C1 제어 문자를 \\u 표기로 내고 파싱한 값은 그대로다", () => {
    const data = { name: [0x7f, 0x85, 0x9b].map((code) => String.fromCharCode(code)).join("") };

    const text = print(data);

    expect(text).toContain("\\u007f\\u0085\\u009b");
    expect(JSON.parse(text)).toEqual(data);
  });

  it("한글과 일반 문자는 바꾸지 않는다", () => {
    expect(print({ name: "홍길동 \u00a0" })).toBe('{\n  "name": "홍길동 \u00a0"\n}\n');
  });
});
