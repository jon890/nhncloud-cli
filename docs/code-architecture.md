# 코드 구조

새 파일을 어디에 두고 무엇을 import 할 수 있는지 적는다.
파일의 역할은 그 파일의 머리 주석이, 명령의 실제 경로와 옵션은 `nhncloud commands --json` 이 갖는다.

## 디렉터리 배치

| 폴더 | 넣는 것 | 넣지 않는 것 |
| --- | --- | --- |
| `src/` 바로 아래 | CLI 진입점과 버전 | 서비스 코드 |
| `src/commands/` | 인수·옵션 해석, 안전 확인, 출력과 서비스 호출 조합 | HTTP 요청 |
| `src/services/` | 서비스별 endpoint 호출, 요청·응답 타입과 가드 | 출력 형식, 명령 |
| `src/api/` | 토큰 교환, endpoint, 프록시, 공통 응답 봉투와 HTTP 오류 | 서비스 하나의 규칙 |
| `src/config/` | profile 선택, 자격증명과 일반 설정 읽기·쓰기 | 서비스 호출 |
| `src/cache/` | OAuth·IaaS 토큰의 파일 캐시 | 서비스 응답 캐시 |
| `src/formatters/` | table, JSON, quiet 출력 | 서비스 호출 |
| `src/skill/` | 공개 스킬 매니페스트, 상태 판정, 설치 수명주기 | 자격증명 처리 |
| `src/utils/` | 종료 코드, 오류, spinner, 입력 크기와 시간 처리 | 서비스 규칙 |
| `scripts/` | 커밋·CI·릴리스 전에 도는 검사 | CLI 실행 코드 |
| `skills/nhncloud-cli/` | npm 패키지에 담기는 공개 사용자 가이드 | 내부 개발 절차 |
| `.agents/skills/` | 내부 개발 워크플로 | 공개 가이드 |

## 새 파일을 둘 자리

1. 새 서비스는 먼저 기존 인증과 endpoint 조합으로 표현할 수 있는지 확인한다. 조합은 [흐름 문서](flow.md#인증과-endpoint)에 있다.
2. 서비스 API 는 `src/services/<service>/` 에, 명령은 `src/commands/<service>/` 에 둔다.
   `floatingip` 와 `volume` 명령은 network 와 blockstorage 서비스를 다시 쓴다.
3. 한 서비스의 명령만 쓰는 도우미는 그 서비스의 명령 폴더에 둔다.
4. 둘 이상의 서비스 명령이 함께 쓰는 확인, 입력 읽기, 이름 해석, appkey 검증은 `src/commands/` 바로 아래에 둔다.
5. 여러 서비스가 함께 쓰는 인증, endpoint, 응답 봉투, HTTP 오류는 `src/api/` 에 둔다. 오류 본문의 해석은 각 서비스가 맡는다.
6. 테스트는 대상 코드 옆에 둔다.
7. 기능 하나의 흐름과 규칙은 `docs/features/<기능>/` 에, 반복 함정은 `docs/pitfalls/` 에 패턴당 한 파일로 둔다.

## 의존 방향

- `src/commands/` 는 `src/services/`, `src/api/`, `src/config/`, `src/skill/`, `src/formatters/`, `src/utils/` 를 부른다.
- `src/services/` 는 `src/api/` 와 `src/utils/` 를 부르고, `src/config/` 는 타입만 가져온다.
- `src/api/` 는 `src/cache/`, `src/config/`, `src/utils/` 를 부른다.
- `src/skill/` 이 다루는 사용자 데이터는 `src/config/` 와 따로 둔다.
- `src/services/` 는 `src/commands/` 를 import 하지 않는다.
- 명령은 서비스 client 를 거치며 새 `ky` 인스턴스를 직접 만들지 않는다.
- 공통 인증, endpoint, 응답 봉투를 서비스마다 다시 구현하지 않는다.
- 출력 형식은 서비스 client 가 아니라 명령과 formatter 가 정한다.

## 이름 규칙

| 대상 | 규칙 |
| --- | --- |
| 서비스 폴더 | 이름은 `src/services/` 의 폴더 이름이다. `src/commands/` 도 가능한 한 같은 이름으로 짝을 이룬다. |
| 단위 테스트 | `*.test.ts` |
| 스크립트 테스트 | `*.test.mjs` |

<!-- 문서 양식: code-architecture -->
