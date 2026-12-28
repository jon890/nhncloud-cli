// credentials.json 과 config.json 의 저장 형식.
// credentials.json 은 비밀이고 config.json 은 비밀이 아니라서 두 파일로 나눈다(AWS 방식, ADR-003).

/**
 * profile 공통 개인 UAK. 계정 단위라 OAuth 를 쓰는 서비스가 함께 쓴다(ADR-004).
 * OAuth 로 교환한 access_token 을 서비스 요청의 Bearer 토큰으로 쓴다(ADR-007).
 */
export interface UserAccessKey {
  id: string;
  secret: string;
}

export type CloudEnvironment = "real" | "gov";

/**
 * 서비스별 블록. 프로젝트 appkey 처럼 그 서비스 고유의 값만 둔다. UAK 는 여기에 복제하지 않는다.
 *
 * - deploy: appkey 만. 배포 좌표(artifactId 등)는 자격증명이 아니라 명령 옵션으로 받는다(ADR-033).
 * - logncrash: appkey 만(요청 경로). 옛 파일의 secret 은 읽지 않는다(docs/features/logncrash/design.md).
 * - ncr: Management API 경로에 넣을 appkey 만. 인증은 UAK 정적 헤더이고 OAuth 로 교환하지 않는다(ADR-016).
 * - ncs, apigateway, skm: appkey 만(요청 경로). SKM 키 저장소의 MAC 인증 값은 저장하지 않고 명령 옵션으로 받는다(ADR-039).
 * - rds-mysql: appkey 만(X-TC-APP-KEY 헤더. 프로젝트 통합 appkey 도 된다). DB 사용자 비밀번호는 저장하지 않는다.
 * - dnsplus: appkey 만(요청 경로). UAK 와 region 은 쓰지 않는다(ADR-049).
 * - pipeline: appkey 만(X-NHN-APPKEY 헤더).
 * - cloudtrail: appkey 만(요청 경로). 인증은 공통 UAK 정적 헤더다(docs/features/cloudtrail/design.md).
 *
 * rds-mysql 과 pipeline 의 region 은 저장하지 않고 명령의 --region 으로 받는다.
 */
export interface ServiceCredential {
  appkey?: string;
  secret?: string;
}

/**
 * OpenStack Keystone 자격증명. instance, network 같은 IaaS 서비스가 함께 쓴다(ADR-010).
 */
export interface IaasCredential {
  tenantId: string;
  username: string;
  /** NHN Cloud 콘솔 IAM 에서 따로 발급하는 API 비밀번호다. 로그인 비밀번호가 아니다. */
  password: string;
  /** 일반망은 kr1·kr2·kr3·jp1(NKS 는 jp1 제외), 공공망은 kr1·kr2. 명령의 --region 이 이 값보다 우선한다. */
  region: string;
}

/**
 * profile 블록. 예약 키는 userAccessKey 와 environment 이고, 그 밖의 키는 서비스 이름이며 값은 그 서비스의 블록이다.
 */
export interface ProfileCredentials {
  /**
   * 공공망 profile 에만 "gov" 를 적는다. 생략하면 일반망이고 일반망 값은 저장하지 않는다.
   * 새 profile 은 configure 의 --environment gov 나 대화형 망 질문으로 정한다. 지원 서비스와 region 은 ADR-037 이 갖는다.
   */
  environment?: "gov";
  userAccessKey?: UserAccessKey;
  [service: string]: UserAccessKey | ServiceCredential | IaasCredential | CloudEnvironment | undefined;
}

export interface Credentials {
  version: 1;
  profiles: Record<string, ProfileCredentials>;
}

/**
 * config.json. CLI 동작 설정만 둔다. 자격증명은 credentials.json 에, 배포 좌표는 명령 옵션에 둔다.
 * 폐지한 deploy.targets 가 남아 있으면 읽지 않고 옮기는 방법을 경고한다(ADR-033).
 */
export interface Config {
  version: 1;
  /** --profile 과 NHNCLOUD_PROFILE 이 없을 때 쓰는 profile */
  defaultProfile?: string;
}
