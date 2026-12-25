/** 단일 네트워크 주소 항목 */
export interface ServerAddress {
  addr: string;
  version: number;
}

/** Compute 인스턴스 (OpenStack Nova v2 표준 필드 + NHN 확장) */
export interface Server {
  id: string;
  name: string;
  status: string;
  addresses: Record<string, ServerAddress[]>;
  flavor: { id: string };
  /** boot-from-volume 인스턴스는 image 가 빈 문자열("")로 온다 (객체 아님) */
  image: { id: string } | string;
  key_name: string | null;
  created: string;
  updated: string;
}

/** flavor 응답의 링크 항목 (self / bookmark) */
export interface FlavorLink {
  href: string;
  rel: string;
}

/** 인스턴스 타입(flavor) 요약 — `GET /flavors` (id·name·links 만 보장) */
export interface Flavor {
  id: string;
  name: string;
  links: FlavorLink[];
}

/**
 * 인스턴스 타입(flavor) 상세 — `GET /flavors/detail`.
 * 요약 필드에 스펙(ram·vcpus·disk 등)이 더해진다.
 */
export interface FlavorDetail extends Flavor {
  /** 메모리 크기(MB) */
  ram: number;
  /** 가상 CPU 수 */
  vcpus: number;
  /** root 블록 스토리지 크기(GB) */
  disk: number;
  swap: string | number;
  "OS-FLV-EXT-DATA:ephemeral": number;
  "OS-FLV-DISABLED:disabled": boolean;
  "os-flavor-access:is_public": boolean;
  rxtx_factor: number;
  extra_specs?: Record<string, unknown>;
}

/** 이미지 요약 — `GET /v2/images` (Glance v2). 보장 필드는 docs 예제 기준. */
export interface Image {
  id: string;
  /** Glance v2 스펙상 nullable (사용자 업로드 이미지에 이름이 없을 수 있음) */
  name: string | null;
  status: string;
  visibility: string;
  /** 바이트 크기 (없을 수 있음) */
  size?: number;
  owner?: string;
  created_at?: string;
}

/** 이미지 목록 조회 쿼리 파라미터 (`GET /v2/images`). docs 의 query 이름 그대로. */
export interface ImageListParams {
  limit?: number;
  marker?: string;
  name?: string;
  visibility?: string;
  owner?: string;
  status?: string;
}

/**
 * 이미지 목록 결과 — marker 페이지네이션.
 * `next` 는 다음 페이지 경로(있으면). 다음 페이지는 호출부가 marker 로 이어 받는다.
 */
export interface ImageListResult {
  images: Image[];
  next?: string;
}

/** flavor 목록 조회 쿼리 파라미터 (`GET /flavors`·`GET /flavors/detail` 공통) */
export interface FlavorListParams {
  /** 최소 블록 스토리지 크기(GB) 이상만 필터 */
  minDisk?: number;
  /** 최소 RAM 크기(MB) 이상만 필터 */
  minRam?: number;
}

/** 키페어 요약 — `GET /os-keypairs` 의 각 원소 keypair (name·public_key·fingerprint 보장) */
export interface Keypair {
  name: string;
  public_key: string;
  fingerprint: string;
}

/** 키페어 상세 — `GET /os-keypairs/{name}` (요약 + 메타데이터) */
export interface KeypairDetail extends Keypair {
  user_id: string;
  id: string;
  created_at: string;
}

/** `POST /os-keypairs` 요청 파라미터 */
export interface CreateKeypairParams {
  name: string;
  /** 등록할 기존 공개키. 정의 시에만 body 에 포함 (이때 private_key 응답 없음) */
  publicKey?: string;
}

/**
 * `POST /os-keypairs` 응답의 keypair.
 * public_key 미지정 생성이면 `private_key` 가 1회성으로 포함된다 (이후 재조회 불가).
 */
export interface CreateKeypairResult extends Keypair {
  user_id: string;
  /** NHN 이 생성한 경우에만 1회성으로 포함. 등록(public_key 지정) 시 없음 */
  private_key?: string;
}

/**
 * 가용성 영역(availability zone) — `GET /os-availability-zone`.
 * `available` 은 zoneState 하위의 boolean 이다 (한 단계 중첩).
 */
export interface AvailabilityZone {
  zoneName: string;
  zoneState: {
    available: boolean;
  };
}

/**
 * Nova os-volume_attachments 응답 항목 (compute endpoint).
 * Cinder 의 VolumeAttachment(server_id/volume_id snake)와 필드명이 달라 ServerVolumeAttachment 로 명명.
 * 실측 확정 (2026-06-11 GET 200): 모두 camelCase — device/id/serverId/volumeId.
 */
export interface ServerVolumeAttachment {
  /** 게스트에 노출되는 디바이스 경로 (예: /dev/vda) */
  device: string;
  /** attachment id (보통 volumeId 와 동일 — 실측 확인) */
  id: string;
  serverId: string;
  volumeId: string;
}

/**
 * 인스턴스 작업 이력 항목 — `GET /servers/{id}/os-instance-actions`.
 * NHN 문서에 없는 API 다. 필드는 2026-12-25 일반망 실측이다(docs/features/iaas/design.md).
 */
export interface InstanceAction {
  instance_uuid: string;
  request_id: string;
  /** `create`, `reboot`, `resize` 같은 작업 이름. 알려진 값으로 좁히지 않는다. */
  action: string;
  /** 시간대 표기가 없는 UTC */
  start_time: string;
  user_id: string | null;
  project_id: string | null;
  message: string | null;
}

/** `POST /servers` 요청 파라미터 */
export interface CreateServerParams {
  name: string;
  flavorRef: string;
  imageRef: string;
  /** 연결할 네트워크 UUID 목록 */
  networks: string[];
  keyName?: string;
  securityGroups?: string[];
  /**
   * boot-from-volume root 볼륨 크기(GB). 정의 시 imageRef 대신
   * block_device_mapping_v2(image→volume)로 발급한다.
   * NHN Cloud 의 GPU(g2) 등 일부 flavor 는 boot-from-volume 이 필수다 ([[adr-010]]).
   */
  bootVolumeSize?: number;
  /** NHN 확장: 임시 디스크 크기(GB). 정의 시에만 payload 에 포함 */
  ephemeralDiskSize?: number;
  /** NHN 확장: 삭제 방지 여부. 정의 시에만 payload 에 포함 */
  protect?: boolean;
  /**
   * base64 인코딩된 cloud-init user-data. 정의 시에만 payload 의 `user_data` 로 포함.
   * 파일 읽기·인코딩·65535 한도 검증은 command 단에서 끝낸다.
   */
  userDataBase64?: string;
}
