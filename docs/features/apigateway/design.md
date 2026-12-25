# API Gateway 설계

`nhncloud apigateway` 는 서비스, 리소스, 스테이지, 배포를 조회하고 스테이지 Swagger 를 내보낸다.

저장해 둔 Swagger 스펙이 실제 설정과 어긋나는지 CI 에서 주기적으로 대조하는 용도가 우선이다.

인증은 공통 UAK OAuth 토큰을 쓰고 appkey 는 요청 경로에 넣는다.
appkey 는 profile 로만 지정하고 명령 단위 오버라이딩을 두지 않는다([ADR-029](../../adr/029-appkey-profile-only.md)).
조회 API 의 결정은 [ADR-027](../../adr/027-apigateway-read-api.md), 사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/apigateway.md)에 있다.

## 쓰기

스테이지의 백엔드 엔드포인트와 설명을 바꾸고, 리소스 경로·메서드에 플러그인을 설정한다([ADR-028](../../adr/028-apigateway-write-api.md)).
콘솔 수작업이 비현실적인 규모에 플러그인을 한 번에 적용하는 것이 목적이다.

복잡한 요청 본문은 JSON 파일 입력을 쓰고, 파일 크기, JSON 형태, 경로 안전성을 확인한 뒤 요청한다.

## 배포

- 설정을 바꾼 뒤 resource 를 stage 에 반영하고 새 배포를 만든다. 배포 이력으로 되돌릴 수 있다([ADR-031](../../adr/031-apigateway-stage-deploy.md)).
- 배포는 결과가 따로 조회되는 구조다. 생성 응답만으로 완료를 단정하지 않고 배포 상태를 조회해 종료 코드로 알린다.
- rollback 도 새 상태 전이를 만들 수 있으므로 완료와 실패를 같은 방식으로 확인한다.
