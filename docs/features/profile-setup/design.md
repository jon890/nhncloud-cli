# profile 설정 설계

profile 은 자격증명과 망(일반망·공공망)을 묶어 이름을 붙인 설정이다.
`nhncloud configure` 가 새 profile 을 만들고 `--profile <name>` 으로 골라 쓴다.

저장 형식은 [저장 형식 목차](../../data-schema.md)가 가리키는 코드가 정의한다.

## 최초 설정

`nhncloud configure` 는 대화형 입력과 CI 용 flag 입력을 모두 지원한다.

- profile 을 정하고 공통 UAK(User Access Key)와 필요한 서비스 블록만 저장한다.
- 비대화형 flag 가 하나라도 있으면 prompt 를 열지 않는다.
- 새 profile 은 `--environment private|gov` 로 망을 정한다. 옵션 없이 대화형으로 만들면 「공공망(gov) profile 인가요?」를 한 번 묻는다(기본 일반망). `--environment` 만으로는 비대화형이 되지 않는다.
- 기존 profile 은 저장된 망을 쓴다. 다른 망을 주면 연결 테스트와 저장 전에 종료 코드 3으로 끝난다.
- 자격증명은 자격증명 파일에, 기본 profile 같은 일반 설정은 설정 파일에 둔다.

망 선택의 근거와 지원 범위는 [ADR-037](../../adr/037-gov-profile-endpoints.md)에 있다.

## 연결 테스트

기본 동작은 이번에 입력한 자격증명을 확인한다. `--no-verify` 를 주면 생략한다.

연결 테스트는 정한 망 주소로만 보내고, 공공망 profile 이면 `environment: "gov"` 를 함께 저장한다.

한계가 둘 있다.
NCR 과 NCS 는 region 입력이 없어 `kr1` 로 확인하고, Pipeline 은 부작용 없는 조회 API 가 없어 저장만 한다.

## 설정 오류

- 자격증명 파일이 손상됐거나 profile 이 없으면 원인을 그대로 표시하고 설정 오류 종료 코드로 끝난다. profile 이 설정되지 않은 사용자에게는 설정 방법을 안내한다.
- 서비스 자격증명 블록이나 필수 appkey 만 없을 때는 그 서비스의 `configure` 명령을 안내한다.
- 읽지 못하거나 형식이 맞지 않는 자격증명 파일은 덮어쓰지 않는다.

설정 뒤의 점검은 [설정 진단 설계](../setup-diagnosis/design.md)를 본다.
