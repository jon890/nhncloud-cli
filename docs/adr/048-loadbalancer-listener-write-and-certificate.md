# ADR-048: Load Balancer TLS 인증서는 key-manager 시크릿 컨테이너로 다룬다

- **status**: `accepted`
- **결정**:
  - TLS 인증서는 key-manager(OpenStack Barbican) 의 시크릿과 `certificate` 타입 시크릿 컨테이너로 다룬다. 공용망과 공공망이 같은 API 를 쓰고 host 만 다르다(`{region}-api-key-manager-infrastructure.nhncloudservice.com`, 공공망은 `gov-nhncloudservice.com`). key-manager 주소는 Keystone 토큰 캐시에 넣지 않고 region 과 망에서 바로 만든다.
  - 업로드 순서와 실패 처리, 리스너·L7·풀·헬스 모니터 쓰기의 확인 규칙은 [Load Balancer 설계](../features/loadbalancer/design.md)가 갖는다.
- **맥락**:
  - 리스너 프로토콜이 `TERMINATED_HTTPS` 면 `default_tls_container_ref` 와 `sni_container_refs` 에 key-manager 컨테이너 주소를 넣는다. 콘솔에서 「Certificate Manager 사용 안 함」 으로 올린 인증서도 같은 경로로 저장된다.
  - key-manager 시크릿 컨테이너는 시크릿을 먼저 만들고 그 주소를 묶는 두 단계 생성이다. 컨테이너가 없는 시크릿은 Load Balancer 가 쓰지 못하고 개인 키만 남는다.
  - 공식 문서: [Load Balancer API v2 가이드](https://docs.nhncloud.com/ko/Network/Load%20Balancer/ko/public-api/), [공공망 API v2 가이드](https://docs.gov-nhncloud.com/ko/Network/Load%20Balancer/ko/public-api-gov/), [콘솔 가이드](https://docs.nhncloud.com/ko/Network/Load%20Balancer/ko/console-guide/).
- **대안 기각**:
  - Certificate Manager 서비스 API 로 인증서 등록: 리스너가 받는 값은 key-manager 컨테이너 주소다. Certificate Manager 는 별도 서비스와 appkey 가 필요하고 이번 범위의 리스너 생성과 바로 이어지지 않는다.
  - key-manager 주소를 Keystone 토큰 캐시에 추가: 캐시 스키마가 바뀌고 기존 캐시에 그 칸이 없다. 주소는 region 과 망만으로 정해진다.
- **결과**:
  - 얻는 것: 새 도메인을 Load Balancer 에 붙일 때 리스너가 받는 컨테이너 주소를 CLI 로 만들어 바로 넘긴다.
  - 감당할 것: key-manager 조회와 쓰기에는 IAM 계정의 별도 권한이 필요하다.
