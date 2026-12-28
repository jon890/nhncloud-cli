# profile 설정 설계

profile 은 자격증명과 망(일반망·공공망)을 묶어 이름을 붙인 설정이다.
`nhncloud configure` 가 새 profile 을 만들고 `--profile <name>` 으로 골라 쓴다.

저장 형식은 [저장 형식 목차](../../data-schema.md)가 가리키는 코드가 정의한다.

## 최초 설정

`nhncloud configure` 는 대화형 입력과 CI 용 flag 입력을 모두 지원한다.

- profile 을 정하고 공통 UAK(User Access Key)와 필요한 서비스 블록만 저장한다. 대화형은 profile, UAK, 서비스별 appkey·secret 순으로 묻는다.
- 비대화형 flag 가 하나라도 있으면 prompt 를 열지 않는다.
- 대화형 입력은 `@inquirer/prompts` 를 쓰고 dooray-cli 저장소의 setup 마법사 패턴을 따른다. 첫 설정이 쉬워지는 이득이 의존성 하나를 더하는 비용보다 크다.
- 기존 값과 합쳐 한 번에 저장한다(all-or-nothing). 자격증명 파일 권한은 `0600` 이다.
- 새 profile 은 `--environment private|gov` 로 망을 정한다. 옵션 없이 대화형으로 만들면 「공공망(gov) profile 인가요?」를 한 번 묻는다(기본 일반망). `--environment` 만으로는 비대화형이 되지 않는다.
  사용자에게는 일반망을 `private` 로 보이고 내부 값 `real` 은 옵션으로 받지 않는다.
- 기존 profile 은 저장된 망을 쓴다. 다른 망을 주면 연결 테스트와 저장 전에 종료 코드 3으로 끝난다.
  망을 옮기면 저장된 서비스 블록이 다른 망 키와 섞이므로 다른 망은 새 profile 로 만든다(2026-11-05 변경. 이전에는 망을 묻지 않아 자격증명 파일에 `environment` 를 손으로 넣어야 했다).
- 자격증명은 자격증명 파일에, 기본 profile 같은 일반 설정은 설정 파일에 둔다.

공공망 주소를 고르는 근거와 서비스별 지원 범위는 [ADR-037](../../adr/037-gov-profile-endpoints.md)에 있다.

| 고르지 않은 안 | 까닭 |
|---|---|
| 대화형만 | 자동화할 수 없다 |
| flag 만 | 첫 설정이 불편하다 |
| 검증 없이 저장 | 잘못된 키를 실제 명령에서야 발견한다 |

## 연결 테스트

기본 동작은 이번에 입력한 자격증명을 확인한다. `--no-verify` 를 주면 생략한다.

UAK 는 OAuth 토큰 발급으로, Log & Crash 는 최소 검색으로 확인한다.
연결 테스트는 토큰 캐시를 거치지 않는다. 캐시에 남은 토큰 때문에 틀린 키가 통과하지 않게 하려는 것이다.

연결 테스트는 정한 망 주소로만 보내고, 공공망 profile 이면 `environment: "gov"` 를 함께 저장한다.
대화형 `configure` 의 UAK 재사용 후보도 같은 망의 profile 로 한정한다.
IaaS 검증은 저장할 region 이 그 망의 IaaS region 이 아니면 요청 전에 거부한다.

한계가 있다.
NCR 과 NCS 는 region 입력이 없어 `kr1` 로 확인하고(공공망 문서도 두 서비스의 `kr1` 주소를 둔다), Pipeline 은 부작용 없는 조회 API 가 없어 저장만 한다.
CloudTrail 도 저장만 한다. 정상 응답을 실호출로 확인하지 못해 연결 판정의 기준이 없다([CloudTrail 설계](../cloudtrail/design.md#설정과-진단)).

## 설정 오류

- 자격증명 파일이 손상됐거나 profile 이 없으면 원인을 그대로 표시하고 설정 오류 종료 코드로 끝난다. profile 이 설정되지 않은 사용자에게는 설정 방법을 안내한다.
- 서비스 자격증명 블록이나 필수 appkey 만 없을 때는 그 서비스의 `configure` 명령을 안내한다.
- 읽지 못하거나 형식이 맞지 않는 자격증명 파일은 덮어쓰지 않는다.

설정 뒤의 점검은 [설정 진단 설계](../setup-diagnosis/design.md)를 본다.
