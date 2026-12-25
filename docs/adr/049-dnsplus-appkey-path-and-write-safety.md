# ADR-049: DNS Plus 는 앱키를 요청 경로에 넣어 호출한다

- **status**: `accepted`
- **결정**:
  - DNS Plus API v1.0 은 `https://dnsplus.api.nhncloudservice.com/dnsplus/v1.0/appkeys/{appkey}` (공공망은 `dnsplus.api.gov-nhncloudservice.com`)로 호출한다. 인증 헤더와 UAK 토큰은 없고 앱키가 경로에 든다. 앱키는 profile 의 `dnsplus.appkey` 로만 지정한다([[adr-029]]).
  - API 는 항상 HTTP 200 을 돌려주고 성공 여부는 본문 `header.isSuccessful` 로 가른다. 잘못된 앱키는 `resultCode 4010001` 이며 종료 코드 2로 끝낸다.
  - 앱키 노출 방지와 레코드 세트 쓰기 규칙은 [DNS Plus 설계](../features/dnsplus/design.md)가 갖는다.
- **맥락**:
  - 공용망과 공공망 API 가이드는 같은 경로와 본문을 쓰고 host 만 다르다. 2026-10-27 가짜 앱키로 두 host 에 `GET /zones` 를 보내 둘 다 HTTP 200 과 `resultCode 4010001 Invalid appKey.` 를 확인했다.
  - 공식 문서: [DNS Plus API 가이드](https://docs.nhncloud.com/ko/Network/DNS%20Plus/ko/api-guide/), [공공망 API 가이드](https://docs.gov-nhncloud.com/ko/Network/DNS%20Plus/ko/api-guide/).
- **대안 기각**:
  - 앱키를 `--appkey` 옵션으로도 받기: [[adr-029]] 가 이미 막은 경로다.
- **결과**:
  - 얻는 것: UAK 없이 앱키 하나로 DNS Plus 를 쓴다.
  - 감당할 것: 요청 URL 이 앱키를 담아, 오류와 미리보기에서 URL 과 앱키를 가려야 한다.
- **적용 범위**: `dnsplus` 명령군과 `configure --dnsplus-appkey`. 공공망 endpoint 선택은 [[adr-037]] 을 따른다.
