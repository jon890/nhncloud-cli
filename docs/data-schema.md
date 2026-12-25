# 저장 형식

CLI 가 사용자 컴퓨터에 남기는 파일의 형식은 아래 목차의 코드가 정의한다.
파일 위치, 필드의 뜻, 주의할 점은 그 코드의 주석에 있다.

## 관리 원칙

- 자격증명 파일(비밀)과 설정 파일(비밀 아님)은 나눈다. 비밀 파일과 토큰 캐시는 소유자만 읽는 `0600` 으로 쓴다.
- 형식을 바꾸면 타입 정의, 타입 가드, 그 주석을 같은 PR 에서 고친다.
- 마이그레이션 도구가 없다. 이미 저장된 파일을 새 코드가 계속 읽을 수 있게 한다.
  토큰 캐시처럼 다시 만들 수 있는 파일은 가드에 실패하면 버리고 다시 발급한다.
- 읽지 못하거나 JSON·형식이 맞지 않는 자격증명 파일은 덮어쓰지 않는다. 덮어쓰면 기존 UAK 와 다른 서비스 블록이 사라진다.

## 저장 형식 목차

| 담는 것 | 정의 |
| --- | --- |
| profile 과 서비스별 자격증명 블록, 일반 설정 | [types](../src/config/types.ts) |
| 자격증명·설정 파일의 위치, 읽기와 쓰기, profile 해석 순서 | [credentials](../src/config/credentials.ts) |
| OAuth 와 IaaS 토큰 캐시, 함께 쓰는 서비스 | [token-store](../src/cache/token-store.ts) |
| 공개 스킬 매니페스트와 콘텐츠 해시 | [manifest](../src/skill/manifest.ts) |
| 공개 스킬 관리 저장소와 활성 링크 | [manager](../src/skill/manager.ts), [context](../src/skill/context.ts) |

<!-- 문서 양식: data-schema -->
