# ADR-017: NCR 이미지/태그 조회 — Harbor REST /api/v2.0 우회와 UAK Basic Auth (Docker v2 _catalog 기각)

- **결정**: NCR 이미지(repository)·태그(artifact) 목록은 Management API([[adr-016]])에 endpoint 가 없어 레지스트리 데이터플레인 host 의 **Harbor REST API v2.0** 을 직접 호출한다.
  - 인증: **UAK id/secret 을 Basic Auth** (Username=UAK id, Password=UAK secret) — docker login 자격과 동일. Management API 의 X-TC 정적 헤더와 다른 모델. Bearer 토큰 교환 불요.
  - 응답은 NHN 봉투가 **아니다** — Harbor 표준 평면 JSON 배열. `unwrap`/`unwrapHeader` 미적용([[adr-006]] 미적용). 성공/실패는 HTTP status(ky `throwHttpErrors`)로 판정하고 `toNhnCloudCliError` 로 매핑.
  - host, 경로, pagination 규칙은 [NCR 설계](../features/ncr/design.md#이미지와-태그-조회)가 갖는다.
- **맥락**: 당초에는 Docker Registry HTTP API v2(`/v2/_catalog`, `/v2/{repo}/tags/list`)를 우회로 가정했으나, 2026-06-12 실측에서 `/v2/_catalog` 는 Harbor 시스템 admin 전용이라 일반 UAK 토큰으로 **401**(catalog scope Bearer 토큰을 발급받아도 권한 없음). 반면 Harbor REST `/api/v2.0/projects/{project}/repositories` 와 `/artifacts` 는 UAK Basic Auth 로 **200**. Docker v2 의 Bearer 토큰 교환(`/service/token`)보다 단순하고 권한도 통과한다.
- **대안 기각**:
  - Docker Registry v2 `/v2/_catalog` — admin 전용 401. repository 열거 우회 불가(실측 확정).
  - Docker v2 Bearer 토큰 flow(`/service/token` 교환 후 `/v2/{repo}/tags/list`) — 토큰 교환 단계가 추가되고 catalog 권한은 여전히 막혀 repository 열거가 안 돼 반쪽. tags 만 되고 images 가 안 됨.
  - Management API 확장 대기 — 공식 repository/artifact endpoint 부재로 불가.
- **트레이드오프**: 데이터플레인 host(Management API 와 다른 도메인)에 별도 Basic Auth 로 호출하는 인증 모델이 하나 더 는다. 단 docker login 자격과 동일한 UAK 라 사용자 추가 설정은 없다.
