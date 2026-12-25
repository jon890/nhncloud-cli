# ADR-027: API Gateway 는 공통 UAK OAuth 토큰을 X-NHN-Authorization 헤더로 보낸다

- **결정**: API Gateway 를 `X-NHN-Authorization: Bearer <token>` 과 region 별 host 로 호출한다.
  - 인증은 공통 UAK OAuth 토큰을 재사용한다([[adr-007]]). 새 토큰 교환 경로를 만들지 않는다.
  - host 는 `https://{region}-apigateway.api.nhncloudservice.com` 이고 region 은 kr1·kr2·kr3 이다.
    appKey 는 경로 파라미터로 넣는다.
  - 응답은 공통 봉투를 쓴다([[adr-006]]).
  - pagination, nullable 필드, 쓰기 흐름은 [API Gateway 설계](../features/apigateway/design.md)가 갖는다.
- **맥락**: 공식 문서가 인증을 "User Access Key 토큰, Bearer 타입" 으로만 적고
  헤더 이름을 명시하지 않는다.
  - 표준 `Authorization: Bearer` 로 호출하면 유효한 토큰이어도 `403100000 Permission denied` 가 온다.
    실측으로 `X-NHN-Authorization` 이어야 통과함을 확인했고 소문자 표기도 동작한다.
  - 토큰은 발급 프로젝트 경계를 넘지 못한다.
    다른 프로젝트 UAK 로 발급한 토큰은 같은 region 에서도 같은 403 을 받는다.
    그래서 403 을 region 문제로 오진하기 쉽다.
- **대안 기각**:
  - 표준 `Authorization` 헤더 사용 — 실측에서 403 이다.
    문서에 헤더 이름이 없어 추측했다가 원인 파악에 시간을 썼다.
  - 서비스 전용 토큰 교환 계층 추가 — 기존 UAK OAuth 토큰이 그대로 통과하므로
    계층을 늘릴 이유가 없다.
