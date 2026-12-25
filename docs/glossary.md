# 용어집

## profile 과 인증

**profile**:
이름을 붙인 자격증명 묶음. 공통 UAK, 서비스 블록, 망을 함께 담고 `--profile` 로 고른다.

**공통 UAK**:
profile 의 `userAccessKey`(User Access Key ID 와 Secret). 여러 서비스가 함께 쓴다.

**서비스 블록**:
profile 안에서 서비스 하나의 appkey 나 자격증명을 담는 객체.

**일반망**:
`environment` 가 없거나 `real` 인 profile 이 쓰는 NHN Cloud 망. `configure` 옵션에서는 `private` 라고 쓴다.
_Avoid_: 민간망, 실환경

**공공망**:
`environment: "gov"` 인 profile 이 쓰는 공공기관용 NHN Cloud 망.
_Avoid_: gov 환경

## 공개 스킬

**공개 스킬**:
npm 패키지에 담아 AI 에이전트에게 배포하는 `nhncloud` 사용 가이드. 저장소 안에서만 쓰는 개발 워크플로우 스킬과 다르다.

**관리 저장소**:
CLI 가 버전과 콘텐츠 해시별로 공개 스킬 사본을 두는 폴더. git 저장소가 아니다.

**활성 링크**:
에이전트가 스킬을 읽는 자리에서 관리 저장소의 한 사본을 가리키는 심볼릭 링크.

## 쓰기

**미리보기**:
쓰기 요청을 보내지 않고 무엇을 할지만 보여 주는 실행. 명령에 따라 `--dry-run` 이거나 `--yes` 를 뺀 실행이다.

<!-- 문서 양식: glossary -->
