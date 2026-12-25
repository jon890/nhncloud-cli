# HTTP 프록시 설계

프록시를 거쳐야 하는 환경은 전역 옵션 `--proxy <url>` 이나 `HTTPS_PROXY`·`HTTP_PROXY` 를 준다([ADR-044](../../adr/044-http-proxy-global-dispatcher.md)).

CLI 는 명령 실행 전에 값을 검증하고, 토큰 발급과 연결 확인을 포함한 모든 HTTP 요청에 같은 프록시를 쓴다.
서비스 client 와 인증 모듈은 프록시를 몰라도 된다.

## 규칙

- `--proxy` 가 환경변수보다 우선하고, `NO_PROXY` 에 맞는 host 는 `--proxy` 를 줘도 직접 연결한다.
- 환경변수는 소문자(`https_proxy`)를 대문자보다 먼저 읽는다. `HTTPS_PROXY` 가 없으면 HTTPS 요청에도 `HTTP_PROXY` 를 쓴다(undici 동작).
- 프록시 값이 하나도 없으면 dispatcher 를 바꾸지 않는다.
- URL 의 사용자 정보는 `Proxy-Authorization` 헤더가 된다.
- 값이 `http:` 나 `https:` URL 이 아니면 자격증명을 읽기 전에 종료 코드 3으로 끝난다. 오류에는 값 대신 옵션이나 환경변수 이름만 나온다.
  검사는 모든 명령 앞의 전역 훅에서 해, `skills`, `commands`, `configure`, `doctor` 처럼 HTTP 요청이 없는 명령도 같이 끝난다.
  숨은 프록시 설정이 조용히 무시되는 것보다 바로 알리는 편이 낫다.
- 프록시 연결이 실패하면 API 오류(종료 코드 1)로 끝나고, 오류 문구에 연결 실패 원인을 덧붙인다.
