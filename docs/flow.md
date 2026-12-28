# 주요 흐름

여러 기능에 걸친 흐름과 실패 경계를 적는다. 기능 하나의 규칙은 「상세 설계」가 가리키는 문서에 있다.

전체 명령, 인수와 옵션은 `nhncloud --help` 와 `nhncloud commands --json` 에서 확인한다.

## 주요 상호작용

### 명령 실행

```mermaid
flowchart TD
  A[인수와 옵션 파싱] -->|문법 오류| E1[CLI 입력 오류]
  A --> B[값의 범위와 위험한 작업 확인]
  B -->|형식 오류, 확인 옵션 없음| E3[종료 코드 3]
  B --> C[profile 과 자격증명 해석]
  C -->|설정 없음| E4[종료 코드 4]
  C --> D[서비스 client 가 인증과 HTTP 요청]
  D --> F[응답 검사와 공통 봉투 판정]
  F -->|실패| E[사용자 오류로 바꿔 stderr 에 출력]
  F -->|성공| G[데이터는 stdout 에 출력]
```

- 검증과 자격증명 해석 전에는 진행 표시(spinner)나 외부 요청을 시작하지 않는다.
- 자동화할 수 있는 명령은 대화형 입력을 기다리지 않는다.
- 데이터는 stdout, 진행 상황·경고·오류는 stderr 로 낸다.
- `--json` 은 구조화한 전체 결과를, `--quiet` 는 다음 명령에 넘길 핵심 값만 낸다.

파싱 단계의 오류 처리는 [CLI 입력 오류 설계](features/cli-input-errors/design.md)에, 프록시 지정은 [HTTP 프록시 설계](features/http-proxy/design.md)에 있다.

### 인증과 endpoint

서비스마다 인증 방식이 다르고, 사용자는 profile 하나만 고른다.
망(일반망·공공망)은 profile 의 `environment` 가 정한다([ADR-037](adr/037-gov-profile-endpoints.md)).

| 인증 | 쓰는 서비스 |
|---|---|
| 공통 UAK 로 받은 OAuth 토큰 | 토큰 캐시를 공유하는 OAuth 서비스. 목록은 [token-store](../src/cache/token-store.ts) 머리 주석이 갖는다. |
| Keystone(OpenStack 인증 서비스) 토큰 | IaaS 계열. 서비스마다 region 별 endpoint 가 다르다. |
| 공통 UAK 정적 헤더 | NCR Management API |
| UAK Basic Auth | NCR Harbor. registry 응답에서 검증한 host 로만 보낸다. |
| 요청 경로의 appkey | DNS Plus. 헤더와 토큰이 없고, 오류 메시지의 appkey 는 가린다. |
| OAuth 토큰과 appkey 헤더 | Pipeline. 실행은 재시도하지 않는다. |
| 공통 UAK 정적 헤더와 요청 경로의 appkey | CloudTrail. 오류 메시지의 appkey 는 가린다. |
| 요청 본문의 appkey | Log & Crash 로그 전송 |

- Load Balancer 인증서의 key-manager 주소는 캐시하지 않고 region 과 망으로 만든다.
- Private DNS 는 network endpoint 를 쓴다.
- 서비스별 헤더와 응답 봉투는 그 서비스의 client 가 책임진다.

서비스별 규칙은 각 기능 설계에 있고, 인증 방식을 고른 근거는 [ADR Index](adr/INDEX.md)에서 골라 읽는다.

### 명령 탐색

사람은 help 를 단계별로 좁혀 가며 찾는다.

```bash
nhncloud --help
nhncloud instance --help
nhncloud instance create --help
```

에이전트와 스크립트는 `nhncloud commands --json` 에서 경로, 인수와 옵션 메타데이터를 읽는다.
이 명령은 외부 API 와 자격증명을 쓰지 않는다.

### 조회와 페이지 이동

- 조회 명령은 가능하면 table 을 기본으로 하고 JSON 과 quiet 출력을 함께 제공한다.
- 목록 API 의 cursor 나 paging 은 응답에 있을 때만 다음 요청에 쓴다.
- 빈 결과는 성공이며 데이터 출력으로 표현한다.

### 쓰기 명령 공통 흐름

1. 리소스 ID 와 입력 파일을 로컬에서 검증한다.
2. 위험한 변경은 API 호출 전에 `--yes` 나 명시적 확인을 요구한다.
3. API 가 비동기 작업을 돌려주면 기본 동작과 `--wait` 의 차이를 help 에 드러낸다.
4. 여러 하위 작업 가운데 일부만 실패하면 성공·실패 대상을 구조화해 돌려준다.
5. 다시 실행하면 중복 생성이나 상태 역전이 생길 수 있는지 오류에 설명한다.

## 상세 설계

| 영역 | 설계 | 사용자 가이드 |
|---|---|---|
| 최초 설정과 profile | [profile 설정](features/profile-setup/design.md) | [common](../skills/nhncloud-cli/references/common.md) |
| `doctor` | [설정 진단](features/setup-diagnosis/design.md) | [common](../skills/nhncloud-cli/references/common.md#설정-진단) |
| 잘못된 호출 | [CLI 입력 오류](features/cli-input-errors/design.md) | [troubleshooting](../skills/nhncloud-cli/references/troubleshooting.md) |
| 프록시 | [HTTP 프록시](features/http-proxy/design.md) | [common](../skills/nhncloud-cli/references/common.md) |
| `skills` | [공개 스킬 관리](features/managed-skill/design.md) | [common](../skills/nhncloud-cli/references/common.md) |
| Log & Crash | [Log & Crash](features/logncrash/design.md) | [logncrash](../skills/nhncloud-cli/references/logncrash.md) |
| Deploy | [Deploy](features/deploy/design.md) | [deploy](../skills/nhncloud-cli/references/deploy.md) |
| Instance·Network·Volume·Floating IP | [IaaS 리소스](features/iaas/design.md) | [iaas](../skills/nhncloud-cli/references/iaas.md) |
| 보안그룹 | [보안그룹](features/security-group/design.md) | [iaas](../skills/nhncloud-cli/references/iaas.md) |
| Load Balancer | [Load Balancer](features/loadbalancer/design.md) | [loadbalancer](../skills/nhncloud-cli/references/loadbalancer.md) |
| Private DNS | [Private DNS](features/privatedns/design.md) | [privatedns](../skills/nhncloud-cli/references/privatedns.md) |
| NCR | [NHN Container Registry](features/ncr/design.md) | [ncr](../skills/nhncloud-cli/references/ncr.md) |
| NKS | [NHN Kubernetes Service](features/nks/design.md) | [nks](../skills/nhncloud-cli/references/nks.md) |
| NCS | [NHN Container Service](features/ncs/design.md) | [ncs](../skills/nhncloud-cli/references/ncs.md) |
| API Gateway | [API Gateway](features/apigateway/design.md) | [apigateway](../skills/nhncloud-cli/references/apigateway.md) |
| Secure Key Manager | [Secure Key Manager](features/skm/design.md) | [skm](../skills/nhncloud-cli/references/skm.md) |
| RDS for MySQL | [RDS for MySQL](features/rds-mysql/design.md) | [rds-mysql](../skills/nhncloud-cli/references/rds-mysql.md) |
| DNS Plus | [DNS Plus](features/dnsplus/design.md) | [dnsplus](../skills/nhncloud-cli/references/dnsplus.md) |
| Pipeline | [Pipeline 수동 실행](features/pipeline-execute/design.md) | [pipeline](../skills/nhncloud-cli/references/pipeline.md) |
| CloudTrail | [CloudTrail](features/cloudtrail/design.md) | [cloudtrail](../skills/nhncloud-cli/references/cloudtrail.md) |

## 공통 상태와 실패 처리

| 종료 코드 | 뜻 |
|---|---|
| 0 | 성공 |
| 1 | API 오류. 알 수 없는 옵션 같은 Commander 문법 오류도 1이다. |
| 2 | 인증 오류 |
| 3 | 인수·옵션 입력 오류 |
| 4 | 설정 오류 |

- JSON 모드에서도 경고와 오류를 stdout 에 섞지 않는다.
- 자동화 흐름은 prompt 를 기다리지 않고, 같은 입력에 같은 출력과 종료 코드를 낸다.
- 자격증명 파일 손상, 없는 profile, 빠진 서비스 블록의 안내는 [profile 설정 설계](features/profile-setup/design.md#설정-오류)에 있다.

문제 해결 순서는 [troubleshooting](../skills/nhncloud-cli/references/troubleshooting.md)를 따른다.

<!-- 문서 양식: flow -->
