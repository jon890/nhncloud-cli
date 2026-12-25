# Pipeline 수동 실행 설계

요구사항과 API 근거는 [스펙](spec.md)에 있고, 이 문서는 지금 실행 흐름을 적는다.
사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/pipeline.md)에 있다.

## 흐름

profile 공통 UAK 의 OAuth 토큰(`X-NHN-Authorization`)과 `pipeline.appkey`(`X-NHN-APPKEY`)로 Pipeline 수동 실행 API v1.1 을 한 번 부른다.
망은 profile `environment`, region 은 `--region`(일반망 `kr1`·`kr3`, 공공망 `kr1`)으로 고른다.

검증 순서는 다음과 같다. 앞 단계에서 실패하면 진행 표시를 시작하지 않고 토큰도 발급하지 않으며 API 도 부르지 않는다.

1. 인수
2. `--yes` 나 `--dry-run`
3. profile 해석
4. region
5. appkey. `--dry-run` 이면 여기서 보낼 요청을 출력하고 끝낸다
6. UAK 확인
7. 진행 표시 시작, 토큰 발급, 호출

`--dry-run` 은 보낼 요청만 내고 appkey 와 토큰은 내지 않는다. `--json` 도 응답 `body` 에서 appkey 를 뺀다.

## 실패 처리

실행은 실제 배포를 일으키므로 재시도하지 않는다.

- HTTP 4xx 와 봉투 실패는 확정 실패다.
- HTTP 5xx(게이트웨이 뒤에서 접수됐을 수 있다), 요청 뒤 timeout·연결 끊김, 봉투가 아닌 응답, `lastExecutionId` 없는 성공 응답은 접수됐을 수 있다. 콘솔 실행 이력을 확인하기 전에 다시 실행하지 않도록 안내한다.

실행 상태 조회 API 가 없어 상태·이력 조회와 `--wait` 는 범위 밖이다. `--quiet` 의 실행 ID 로 콘솔 실행 이력에서 결과를 확인한다.
