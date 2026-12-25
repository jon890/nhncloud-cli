# ADR-020: NCS API — Deploy OAuth 토큰 재사용, appkey 경로, region host

- **결정**: NCS(NHN Container Service)는 Deploy 와 같은 UAK OAuth Bearer 토큰을 재사용한다.
  endpoint 는 region 별 `{region}-ncs.api.nhncloudservice.com` 의 `/ncs/v1.0` 이고 appkey 를 경로에 포함한다.
  명령의 입력·대기·목록 규칙은 [NCS 설계](../features/ncs/design.md#규칙)가 갖는다.
  - `endpoints.ts` 에 `NCS_HOST` 맵과 `ncsHost(region)` 를 추가한다.
    공식 docs 가 제시한 region 은 판교(`kr1`)·광주(`kr3`)뿐이다 — `kr2`·`jp1` 은 없다.
  - 인증 헤더는 `x-nhn-authorization: Bearer <token>` 이다.
    Deploy 는 대문자 `X-NHN-AUTHORIZATION` 표기지만 HTTP 헤더는 대소문자 무시라 실질 동일하다.
  - appkey 는 profile 의 `ncs` 자격증명 블록(`ServiceCredential.appkey`)에서만 읽어([[adr-029]])
    모든 경로 `/ncs/v1.0/appkeys/{appKey}/...` 에 넣는다(NCR·logncrash 와 동일).
  - NCS 응답은 NHN 공통 봉투이고 `header.resultCode` 는 숫자다(Log & Crash 형).
    성공·실패는 `header` 로만 판별한다 — 모든 API 가 HTTP 200 으로 응답하고 HTTP status 로 에러 분기하지 않는다([[adr-006]]).
    데이터는 `body` 가 아니라 NCR(`src/services/ncr/client.ts`)처럼 named 필드로 와 `unwrapHeader` 와 필드 가드를 쓴다.
- **맥락**: NCS 는 Container 카테고리지만 NKS(Keystone `X-Auth-Token`)·NCR(정적 UAK 헤더 / Harbor Basic Auth)와 또 다른 인증이다.
  Deploy 와 같은 공통 IAM OAuth(`oauth.api.nhncloudservice.com`)로 발급한 Bearer 토큰을 쓴다([[adr-007]]).
  UAK OAuth 토큰은 서비스가 아니라 계정 단위(`client_credentials`)라 Deploy 와 같은 profile 토큰 캐시를 그대로 공유한다.
- **대안 기각**:
  - **NKS·NCR 인증 재사용**: NCS 는 Keystone `X-Auth-Token` 도, NCR 정적 헤더도 아니다.
    UAK OAuth Bearer 토큰이므로 Deploy 계열(`api/oauth.ts`)로 붙인다.
