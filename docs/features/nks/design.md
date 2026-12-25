# NHN Kubernetes Service 설계

`nhncloud nks` 는 클러스터, 노드 그룹, 애드온, 지원 Kubernetes 버전과 작업 종류를 조회하고 바꾼다.

IaaS Keystone 토큰과 container-infra API 를 쓴다([ADR-019](../../adr/019-nks-container-infra-api.md)).
사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/nks.md)에 있다.

## 규칙

- 생성, 삭제, resize, upgrade, autoscale 같은 쓰기를 지원한다.
- 지원 버전과 리소스를 조회한 뒤 바꾼다.
- 복잡한 요청 본문은 JSON 파일 입력이 기본이다. 파일 크기, JSON 형태, 경로 안전성을 확인한 뒤 요청한다.
