# 제품 요구사항: nhncloud-cli

## 제품 목적과 대상

nhncloud-cli 는 NHN Cloud 서비스를 AWS CLI 처럼 터미널과 AI 에이전트가 쉽게 호출하도록 돕는 통합 CLI다.

NHN Cloud 는 서비스별 REST API 와 일부 SDK 만 제공한다.
AWS CLI 같은 통합 명령줄 도구가 없어 매번 토큰·엔드포인트·헤더를 직접 다뤄야 한다.

대상은 둘이다.

- NHN Cloud 를 일상적으로 쓰는 개발자(Deploy, Log & Crash 등)
- 구조화된 `--json` 출력을 읽는 자동화 스크립트와 AI 에이전트

## 주요 사용자 시나리오

1. **처음 설정한다.** `nhncloud configure` 로 profile 을 만들고 `nhncloud doctor` 로 상태를 확인한다.
2. **CI 에서 배포하고 인프라를 다룬다.** 콘솔 없이 배포를 실행하고, 일회성 러너 인스턴스를 만들고 지운다. 성공과 실패는 종료 코드로 판단한다.
3. **장애를 조사한다.** Log & Crash 로그를 검색하고, 양이 많으면 파일로 추출한다.
4. **콘솔 작업을 명령으로 바꾼다.** 레코드, DB 사용자, 보안그룹 같은 설정을 확인 옵션이나 미리보기를 거쳐 바꾼다.
5. **에이전트에게 맡긴다.** 에이전트가 `nhncloud commands --json` 과 공개 스킬을 읽고 자연어 요청을 명령으로 바꾼다.

## 제품 범위와 성공 기준

### 핵심 가치

- 서비스마다 다른 인증과 엔드포인트를 하나의 profile(자격증명과 망을 묶은 설정) 뒤로 숨긴다.
- 데이터는 stdout, 진행 상황과 오류는 stderr 로 분리해 파이프라인에서 쓰기 쉽게 한다.
- AI 에이전트가 자연어를 명령으로 바꾸도록 [공개 스킬](../skills/nhncloud-cli/SKILL.md)을 제공한다.
- CLI 버전과 공개 스킬 문서가 맞는지 진단하고 안전하게 갱신한다.

### 범위

다루는 서비스는 Log & Crash, Deploy, Instance·Network·Block Storage·Floating IP, Load Balancer, Private DNS, DNS Plus, NHN Container Registry, NHN Kubernetes Service, NHN Container Service, API Gateway, Secure Key Manager, RDS for MySQL, Pipeline, CloudTrail 이다.
서비스마다 어디까지 하는지는 [흐름 문서](flow.md#상세-설계)가 가리키는 설계에 있다.

CLI 는 다음을 함께 지원한다.

- table, `--json`, `--quiet` 세 가지 출력
- `--profile` 로 profile 전환
- `--proxy` 와 `HTTPS_PROXY`·`HTTP_PROXY`·`NO_PROXY` 로 토큰 발급을 포함한 모든 HTTP 요청을 프록시로 보내기

일반망과 공공망(`environment: gov`)을 지원한다.
공공망 문서에 주소가 없는 서비스와 region 은 호출 전에 거부하며, 지원 범위는 [ADR-037](adr/037-gov-profile-endpoints.md)의 표가 갖는다.

### 성공 기준

- profile 을 설정하지 않은 사용자는 설정 방법 안내와 함께 설정 오류 종료 코드를 받는다.
- 필수 옵션을 빠뜨리면 검증 방식과 관계없이 입력 오류인 종료 코드 3으로 끝난다.
- 위치 인수를 옵션 이름으로 넘기면 오류가 그 위치 인수와 명령 사용법을 함께 안내하고, 종료 코드는 1을 유지한다.

서비스별 확인 기준은 각 설계에 둔다.

<!-- 문서 양식: prd -->
