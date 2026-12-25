# ADR Index: nhncloud-cli 기술 결정 기록

ADR-NNN 내용은 `docs/adr/NNN-*.md` 로 찾는다(번호 glob: slug 몰라도 매칭).
아래 목록 링크 또는 번호로 직접 파일을 읽는다.
전체 통독 대신 필요한 ADR 만 읽는다.

ADR 에는 기술이나 구조를 고른 기록만 둔다. 명령의 동작, 입력 한도, 출력 형식, 쓰기 명령의 확인 동작은 [기능 설계](../features/)에 둔다.

예시: `ADR-007` 내용이 필요하면 `docs/adr/007-*.md` glob 으로 파일을 열면 된다.

## ADR 목록

- [ADR-001](001-typescript-commander-tsup.md): TypeScript, Commander.js, tsup
- [ADR-002](002-ky-http-client.md): ky (HTTP 클라이언트)
- [ADR-003](003-profile-credentials-json.md): profile 기반 자격증명: JSON 과 credentials/config 분리
- [ADR-004](004-profile-service-credentials.md): profile 안 서비스별 자격증명 블록
- [ADR-005](005-endpoint-hardcoded-map.md): 엔드포인트 하드코딩 맵 (gov 제외). gov 제외는 ADR-037로 대체
- [ADR-006](006-nhn-response-envelope.md): NHN 공통 응답 봉투 정규화
- [ADR-007](007-deploy-oauth-token-cache.md): 공통 UAK OAuth client_credentials 토큰 교환과 단기 캐시
- [ADR-010](010-iaas-keystone-token-auth.md): IaaS Keystone 토큰 인증과 region 별 compute endpoint 캐시
- [ADR-013](013-iaas-multi-service-endpoint.md): IaaS 멀티 서비스 endpoint 해석: image·network·blockstorage catalog host 맵 추가 (정적 맵 유지)
- [ADR-016](016-ncr-management-api.md): NCR Management API: 공통 UAK 정적 헤더 인증과 region 별 host (OAuth 교환 불요)
- [ADR-017](017-ncr-images-harbor-rest.md): NCR 이미지/태그 조회: Harbor REST /api/v2.0 우회와 UAK Basic Auth (Docker v2 _catalog 기각)
- [ADR-019](019-nks-container-infra-api.md): NKS API: Keystone 토큰과 container-infra endpoint
- [ADR-020](020-ncs-container-service-api.md): NCS API: Deploy OAuth 토큰 재사용, appkey 경로, region host(kr1/kr3)
- [ADR-021](021-token-cache-credential-fingerprint.md): 토큰 캐시 자격 지문 비교: 자격 변경 시 stale 토큰 무효화와 OAuth 캐시 파일명 정정
- [ADR-024](024-logncrash-search-v3.md): Log & Crash Search v3: 공통 UAK OAuth 인증, 커서 페이지 이동, v3 scroll
- [ADR-025](025-managed-skill-lifecycle.md): 공개 스킬 명시 갱신과 버전·콘텐츠 해시별 관리 저장소
- [ADR-026](026-request-timeout-global-control.md): HTTP 요청 타임아웃 전역 제어
- [ADR-027](027-apigateway-read-api.md): API Gateway 는 공통 UAK OAuth 토큰을 X-NHN-Authorization 헤더로 보낸다
- [ADR-029](029-appkey-profile-only.md): appkey 는 profile 로만 지정: 명령 단위 오버라이딩 제거와 서비스별 적용 시점
- [ADR-033](033-deploy-appkey-and-coordinates.md): deploy 의 appkey 는 자격증명: 좌표에서 분리하고 named target 폐지
- [ADR-037](037-gov-profile-endpoints.md): 공공망 profile의 endpoint 선택과 서비스별 조사 표 (OAuth, Deploy, NCR, IaaS, NKS, SKM, RDS for MySQL, Log & Crash, NCS, API Gateway, Pipeline)
- [ADR-039](039-skm-client-auth-and-secret-output.md): Secure Key Manager 클라이언트 인증은 IPv4 와 MAC 만 지원한다
- [ADR-044](044-http-proxy-global-dispatcher.md): HTTP 프록시는 undici `EnvHttpProxyAgent` 를 전역 dispatcher 로 설치해 모든 요청에 적용한다
- [ADR-048](048-loadbalancer-listener-write-and-certificate.md): Load Balancer TLS 인증서는 key-manager 시크릿 컨테이너로 다룬다
- [ADR-049](049-dnsplus-appkey-path-and-write-safety.md): DNS Plus 는 앱키를 요청 경로에 넣어 호출한다
- [ADR-051](051-rds-mysql-v4-uak-token.md): RDS for MySQL 은 API v4.0 과 UAK 토큰으로 호출한다
- [ADR-055](055-privatedns-write-merge-and-protection.md): Private DNS 는 IaaS Keystone 토큰과 network endpoint 를 쓴다
- [ADR-056](056-release-publish-trusted-publishing.md): npm 게시는 태그 push 워크플로가 Trusted Publishing 으로 한다

## 대체된 기록

결정 전체가 바뀐 기록은 `superseded/` 에 당시 내용대로 둔다.

- [ADR-041](superseded/041-release-publish-local-ci-verify.md): npm 게시는 로컬에서 사람이 하고 태그 push 워크플로는 검증만 한다. [ADR-056](056-release-publish-trusted-publishing.md)으로 대체

## 지운 번호

아래 기록은 ADR 기준(기술이나 구조를 고른 기록)에 맞지 않아, 남겨야 할 규칙과 이유를 옮기고 지웠다. 지운 번호는 다시 쓰지 않는다.
지운 기록은 커밋 `d1f60bd` 에서 마지막으로 볼 수 있다. `git show d1f60bd:docs/adr/<파일>` 로 연다.

| 번호 | 파일 | 옮긴 자리 |
|---|---|---|
| 008 | `008-deploy-named-target-config.md` | [Deploy 설계](../features/deploy/design.md), 좌표 결정은 033 |
| 009 | `009-configure-wizard.md` | [profile 설정 설계](../features/profile-setup/design.md) |
| 011 | `011-instance-create-boot-volume.md` | [IaaS 리소스 설계](../features/iaas/design.md) |
| 012 | `012-instance-userdata-base64.md` | [IaaS 리소스 설계](../features/iaas/design.md) |
| 014 | `014-logncrash-collector-host.md` | [Log & Crash 설계](../features/logncrash/design.md) |
| 015 | `015-deploy-binary-transfer.md` | [Deploy 설계](../features/deploy/design.md) |
| 018 | `018-harness-docs-directory.md` | [pitfalls INDEX](../pitfalls/INDEX.md) |
| 022 | `022-loadbalancer-ipacl-safety.md` | [Load Balancer 설계](../features/loadbalancer/design.md) |
| 023 | `023-ncs-workload-time-filter-utc.md` | [NCS 설계](../features/ncs/design.md) |
| 028 | `028-apigateway-write-api.md` | [API Gateway 설계](../features/apigateway/design.md) |
| 030 | `030-logncrash-search-range-adaptive-split.md` | [Log & Crash 설계](../features/logncrash/design.md) |
| 031 | `031-apigateway-stage-deploy.md` | [API Gateway 설계](../features/apigateway/design.md) |
| 032 | `032-logncrash-rate-limit.md` | [Log & Crash 설계](../features/logncrash/design.md) |
| 034 | `034-logncrash-export-completed-result-preservation.md` | [Log & Crash 설계](../features/logncrash/design.md) |
| 035 | `035-required-option-exit-code.md` | [CLI 입력 오류 설계](../features/cli-input-errors/design.md) |
| 036 | `036-logncrash-available-token-preflight.md` | [Log & Crash 설계](../features/logncrash/design.md) |
| 038 | `038-security-group-write-safety.md` | [보안그룹 설계](../features/security-group/design.md) |
| 040 | `040-skm-write-commands.md` | [Secure Key Manager 설계](../features/skm/design.md) |
| 042 | `042-doctor-offline-default-and-exit-code.md` | [설정 진단 설계](../features/setup-diagnosis/design.md) |
| 043 | `043-codex-skill-path-shared-repository.md` | [공개 스킬 관리 설계](../features/managed-skill/design.md) |
| 045 | `045-skm-secret-field-patch.md` | [Secure Key Manager 설계](../features/skm/design.md) |
| 046 | `046-rds-mysql-v3-static-auth.md` | [RDS for MySQL 설계](../features/rds-mysql/design.md), 인증 결정은 051 |
| 047 | `047-rds-mysql-write-preview-and-job-wait.md` | [RDS for MySQL 설계](../features/rds-mysql/design.md) |
| 050 | `050-deploy-result-and-history-query.md` | [Deploy 설계](../features/deploy/design.md) |
| 052 | `052-rds-mysql-instance-lifecycle.md` | [RDS for MySQL 설계](../features/rds-mysql/design.md) |
| 053 | `053-rds-mysql-backup-restore.md` | [RDS for MySQL 설계](../features/rds-mysql/design.md) |
| 054 | `054-rds-mysql-groups-monitoring.md` | [RDS for MySQL 설계](../features/rds-mysql/design.md) |
