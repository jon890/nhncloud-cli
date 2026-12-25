# ADR-039: Secure Key Manager 클라이언트 인증은 IPv4 와 MAC 만 지원한다

- **status**: `accepted`
- **결정**: Secure Key Manager(SKM) API v1.3 을 쓴다.
  - 인증은 URL의 profile `skm.appkey`와 공통 UAK OAuth 토큰(`X-NHN-Authorization: Bearer`)이다. 망은 profile `environment`로 일반망과 공공망 host를 고르며 API 경로는 같다.
  - 키 저장소의 클라이언트 인증은 IPv4와 MAC 주소만 지원한다. MAC 인증은 명령 옵션 `--mac-address`로 받은 콜론 구분 값을 소문자로 바꿔 `X-TOAST-CLIENT-MAC-ADDR` 헤더로 보낸다. 클라이언트 인증서(mTLS) 인증은 지원하지 않는다.
  - 비밀값 출력, 서명 검증의 종료 코드, 쓰기 규칙은 [Secure Key Manager 설계](../features/skm/design.md)가 갖는다.
- **맥락**:
  - SKM은 키 저장소마다 IPv4, MAC, 인증서 인증을 켤 수 있고, 데이터 API는 호출 클라이언트가 이 인증을 통과해야 응답한다. 같은 appkey와 토큰이어도 실행 위치에 따라 실패할 수 있다.
  - 인증서 인증은 TLS 핸드셰이크에서 클라이언트 인증서를 보내야 한다. `ky`가 쓰는 Node 기본 fetch는 요청 단위로 클라이언트 인증서를 넣을 공개 API가 없어 `undici` 의존을 추가해야 한다([[adr-002]]).
- **대안 기각**:
  - 인증서 인증을 함께 지원: `undici`와 p12 파일·비밀번호 입력 경로를 추가해야 한다. 요구가 확인될 때 별도 결정으로 다룬다.
- **결과**:
  - 얻는 것: 기존 OAuth 토큰 캐시, 응답 봉투 처리, appkey 해석을 그대로 쓴다. 새 의존성이 없다.
  - 감당할 것: 인증서 인증만 켠 키 저장소의 데이터 API는 이 CLI로 호출할 수 없다.
