# NHN Kubernetes Service 설계

`nhncloud nks` 는 클러스터, 노드 그룹, 애드온, 지원 Kubernetes 버전과 작업 종류를 조회하고 바꾼다.

IaaS Keystone 토큰과 container-infra API 를 쓴다([ADR-019](../../adr/019-nks-container-infra-api.md)).
사용법은 [사용자 가이드](../../../skills/nhncloud-cli/references/nks.md)에 있다.

## 규칙

- 생성, 삭제, resize, upgrade, autoscale 같은 쓰기를 지원한다.
- 지원 버전과 리소스를 조회한 뒤 바꾼다.
- 복잡한 요청 본문은 JSON 파일 입력(`--file <json>`)이 기본이다. 파일 크기, JSON 형태, 경로 안전성을 확인한 뒤 요청한다.
  클러스터와 노드 그룹 생성, autoscale, control plane log 본문은 필드가 많고 중첩이라 모두 옵션으로 펼치지 않는다. 조회와 단순 변경만 옵션 중심으로 둔다.
- region 은 `kr1`, `kr2`, `kr3` 다. 공식 NKS API 문서가 endpoint 를 내놓은 region 이 이 셋뿐이다.
  `jp1` 은 다른 IaaS host 모양으로 짐작할 수 있지만, 실제 200 응답이나 공식 문서로 확인하기 전에는 더하지 않는다.
- kubeconfig 는 민감한 인증 정보를 담는다. 기본은 stdout 이고 `--output <file>` 을 주면 mode `0600` 으로 저장한다. 기존 kubeconfig 에 합치지 않는다.
