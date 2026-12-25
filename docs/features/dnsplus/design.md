# DNS Plus 설계

`nhncloud dnsplus` 는 DNS Plus 의 존과 레코드 세트를 조회하고, 레코드 세트(A, CNAME, TXT)를 만들고 지운다.

Load Balancer 로 공개한 서비스의 레코드를 콘솔 대신 CLI 로 더하는 것이 목적이다. 일반망과 공공망 profile 을 모두 지원한다.

인증은 `dnsplus.appkey` 하나이고 요청 경로에 넣는다. 인증 헤더, UAK, region 이 없고 망은 profile `environment` 로 고른다([ADR-049](../../adr/049-dnsplus-appkey-path-and-write-safety.md)).
존 생성·수정·삭제와 레코드 세트 수정은 범위 밖이다. 존 삭제는 레코드 세트까지 비동기로 지우는 되돌리기 어려운 쓰기다.
AAAA·MX 같은 다른 타입과 대량 생성·삭제도 없다. 사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/dnsplus.md)에 있다.

`nhncloud configure --dnsplus-appkey` 는 UAK 없이 profile 의 망 주소로 존 목록을 조회해 앱키를 확인한다. `doctor --check-connection` 은 dnsplus 를 확인하지 않는다.

API 근거는 [DNS Plus API 가이드](https://docs.nhncloud.com/ko/Network/DNS%20Plus/ko/api-guide/)와 [공공망 API 가이드](https://docs.gov-nhncloud.com/ko/Network/DNS%20Plus/ko/api-guide/)다. 두 문서는 경로와 본문이 같고 host 만 다르다.
2026-10-27 가짜 앱키로 두 host 에 `GET /zones` 를 보내 HTTP 200 과 `resultCode 4010001 Invalid appKey.` 를 확인했다.
성공 응답과 쓰기는 실호출로 확인하지 못해 응답 필드는 공식 예시를 따랐고, TXT 따옴표와 `recordContent` 만 보내는 본문은 단위 테스트로만 검증했다.

## 앱키 노출 방지

요청 URL 이 앱키를 담으므로 오류 메시지에 URL 을 싣지 않고, 그 밖의 오류 메시지와 `--dry-run` 의 경로에서도 앱키를 `<appkey>` 로 가린다.

## 조회

`dnsplus zone list` 로 존 이름이나 ID 를 찾아 레코드 세트 명령의 `--zone` 에 넘긴다.
존과 레코드 세트는 ID(UUID)나 이름으로 받는다. 이름은 끝 점을 붙인 소문자 FQDN 으로 맞춰 정확히 같은 하나만 고른다. DNS 이름은 대소문자를 구분하지 않기 때문이다.
공식 API 에 존 단건 조회가 없어 `zone get` 은 목록을 `zoneIdList` 나 `searchZoneName` 으로 좁혀 읽는다. 목록은 `limit 3000` 으로 `totalCount` 를 채울 때까지 페이지를 읽는다.

## 쓰기

`recordset create` 와 `recordset delete` 는 `--yes` 나 `--dry-run` 중 하나가 있어야 실행하며 같은 흐름을 따른다.
[Load Balancer 쓰기](../loadbalancer/design.md#리스너풀l7-쓰기)와 같은 규칙이다. 같은 사용자가 함께 쓰므로 방식을 맞춘다.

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
- 생성 타입은 `A`, `CNAME`, `TXT` 만 받는다. `A` 는 IPv4 만, `CNAME` 은 끝 점이 있는 FQDN 값 하나를 받는다. TTL 은 10~2147483647 이고 기본 300 이다.
  `TXT` 는 CLI 가 큰따옴표로 감싸 `recordContent` 에 보낸다. 공식 SPF 예시와 길이 제한이 따옴표를 값에 넣어 세기 때문이다.
- `delete` 는 찾은 레코드 세트 하나만 지운다. 같은 이름에 타입이 여럿이면 `--type` 이나 ID 를 요구하고 SOA 는 지우지 않는다.
- `create` 는 같은 이름이 타입과 관계없이 있으면 덮지 않고 멈춘다. 운영 중인 레코드를 조용히 바꾸지 않으려는 것이고, CNAME 은 같은 이름의 다른 타입과 함께 둘 수 없으며, 서버 오류에 맡기면 보낼 요청을 미리 볼 수 없다. 바꾸려면 지우고 다시 만든다.
  `create` 는 쓰기 결과를 모르는 실패(시간 초과, 연결 오류) 뒤에는 `recordset list` 로 반영 여부를 확인한 다음 다시 실행한다.
- `--quiet` 는 `recordsetId` 만 낸다. 미리보기는 stdout 에 요청을 내고 `--quiet` 에는 아무것도 내지 않는다.

| 고르지 않은 안 | 까닭 |
|---|---|
| 같은 이름을 덮어쓰기 | 운영 중인 레코드를 조용히 바꾼다 |
| 같은 이름 검사를 같은 타입으로 한정 | CNAME 충돌을 놓친다 |
| 확인 플래그 없이 미리보기를 기본으로 | Load Balancer 쓰기와 방식이 갈린다 |
| 앱키를 `--appkey` 옵션으로도 받기 | 서비스 자격증명을 옵션으로 받지 않는 [ADR-029](../../adr/029-appkey-profile-only.md)와 어긋난다 |
