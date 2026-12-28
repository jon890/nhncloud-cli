import Table from "cli-table3";

export interface OutputOptions {
  json?: boolean;
  quiet?: boolean;
}

export function truncate(text: string, maxLen = 50): string {
  const oneLine = text.replace(/[\r\n]+/g, " ").trim();
  return oneLine.length > maxLen ? oneLine.slice(0, maxLen) + "…" : oneLine;
}

export function printTable(headers: string[], rows: string[][]): void {
  if (rows.length === 0) {
    process.stdout.write("결과 없음\n");
    return;
  }
  const table = new Table({ head: headers });
  for (const row of rows) {
    table.push(row);
  }
  process.stdout.write(table.toString() + "\n");
}

/**
 * JSON.stringify 는 DEL 과 C1 제어 문자(U+007F~U+009F)를 그대로 두므로 `\u` 표기로 바꾼다.
 * 파싱한 값은 바뀌지 않는다.
 */
export function printJson(data: unknown): void {
  const json = `${JSON.stringify(data, null, 2)}\n`;
  process.stdout.write(
    json.replace(/[\x7F-\x9F]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`),
  );
}

export function printQuiet(ids: string[]): void {
  if (ids.length === 0) return;
  process.stdout.write(ids.join("\n") + "\n");
}

export function output(
  opts: OutputOptions,
  data: {
    headers: string[];
    rows: string[][];
    raw: unknown;
    ids: string[];
  },
): void {
  if (opts.json) {
    printJson(data.raw);
  } else if (opts.quiet) {
    printQuiet(data.ids);
  } else {
    printTable(data.headers, data.rows);
  }
}
