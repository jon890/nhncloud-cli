# DNS Plus 설계

`nhncloud dnsplus` 는 DNS Plus 의 존과 레코드 세트를 조회하고, 레코드 세트(A, CNAME, TXT)를 만들고 지운다.

Load Balancer 로 공개한 서비스의 레코드를 콘솔 대신 CLI 로 더하는 것이 목적이다. 일반망과 공공망 profile 을 모두 지원한다.

인증은 `dnsplus.appkey` 하나이고 요청 경로에 넣는다. 인증 헤더, UAK, region 이 없고 망은 profile `environment` 로 고른다([ADR-049](../../adr/049-dnsplus-appkey-path-and-write-safety.md)).
존 생성·삭제와 레코드 세트 수정은 범위 밖이다. 사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/dnsplus.md)에 있다.

## 조회

`dnsplus zone list` 로 존 이름이나 ID 를 찾아 레코드 세트 명령의 `--zone` 에 넘긴다. 존 이름은 끝 점과 대소문자를 맞춰 비교한다.
공식 API 에 존 단건 조회가 없어 `zone get` 은 목록을 좁혀 읽는다.

## 쓰기

`recordset create` 와 `recordset delete` 는 같은 흐름을 따른다.

```mermaid
flowchart TD
  A[인수 검증] -->|형식 오류, TTL 범위 밖| E3[종료 코드 3, 요청 없음]
  A --> W{--yes 나 --dry-run 인가}
  W -->|둘 다 없다| E3w[종료 코드 3, 요청 없음]
  W --> B[profile, appkey, 망 해석]
  B -->|설정 없음| E4[종료 코드 4]
  B --> C[존 해석]
  C -->|없거나 이름이 같은 존이 여럿| E3z[종료 코드 3, 쓰기 없음]
  C --> D[레코드 세트 목록 조회]
  D -->|create 인데 같은 이름이 있다, delete 인데 대상이 없거나 여럿이다| E3b[종료 코드 3, 쓰기 없음]
  D -->|delete 대상이 SOA| E3s[종료 코드 3, 쓰기 없음]
  D --> F{--dry-run 인가}
  F -->|그렇다| P[보낼 요청 출력, 앱키는 가림, 종료 코드 0]
  F -->|아니다| G[쓰기 요청]
  G -->|봉투 실패| K[서버 메시지로 종료, 종료 코드 1, 앱키 오류는 2]
  G --> OK[결과 출력, 종료 코드 0]
```

- 이름 비교는 끝 점을 붙인 소문자 FQDN 으로 한다. `create` 의 `--name` 이 존 밖이면 종료 코드 3이다.
- `create` 는 같은 이름이 타입과 관계없이 있으면 덮지 않고 멈춘다. 쓰기 결과를 모르는 실패(시간 초과, 연결 오류) 뒤에는 `recordset list` 로 반영 여부를 확인한 다음 다시 실행한다.
- `--quiet` 는 `recordsetId` 만 낸다. 미리보기는 stdout 에 요청을 내고 `--quiet` 에는 아무것도 내지 않는다.
