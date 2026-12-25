// HTTP 요청 타임아웃의 전역 값. 우선순위는 전역 옵션 `--request-timeout <sec>`, `NHNCLOUD_REQUEST_TIMEOUT`, 기본 30초 순이다.
// 허용 범위 1~3600초는 src/index.ts 가 검사하고, 빈 환경변수는 지정하지 않은 것으로 본다.
// deploy 의 긴 전송 상한(600초)은 max(전역 값, 600초)라 커지기만 한다. 전역 값을 낮춰도 바이너리 업로드·다운로드가 끊기지 않는다.
// 타임아웃 오류는 현재 상한과 조정 옵션을 알린다(src/api/httpError.ts).
// 상태 폴링 대기(`--timeout`)와는 다른 축이다. 전역 값 방식을 고른 근거: docs/adr/026-request-timeout-global-control.md
const SYNC_FLOOR_MS = 600_000;

export let DEFAULT_TIMEOUT_MS = 30_000;
export let SYNC_TIMEOUT_MS = SYNC_FLOOR_MS;

export function setRequestTimeoutMs(ms: number): void {
  // export 된 setter 라 호출부가 preAction 하나로 한정되지 않는다.
  // NaN 이면 이후 모든 요청이 즉시 끊기고 음수면 ky 동작이 정의되지 않으므로 진입점에서 막는다.
  if (!Number.isInteger(ms) || ms < 1) {
    throw new Error(`setRequestTimeoutMs: 1 이상의 정수여야 합니다 (입력: ${String(ms)}).`);
  }
  DEFAULT_TIMEOUT_MS = ms;
  // 긴 바이너리 전송의 기존 상한은 전역 값을 낮춰도 줄이지 않는다.
  SYNC_TIMEOUT_MS = Math.max(ms, SYNC_FLOOR_MS);
}

export function getRequestTimeoutMs(): number {
  return DEFAULT_TIMEOUT_MS;
}
