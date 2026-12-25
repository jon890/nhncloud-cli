import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { createHash, randomBytes } from "node:crypto";

// 토큰 캐시. ~/.nhncloud/cache/ 아래에 mode 0600 으로 두고 만료 전에는 재사용한다.
//
// - user-access-token-<profile>.json: OAuth access_token. 계정 단위 토큰이라 deploy, ncs, logncrash 검색,
//   apigateway, skm, rds-mysql, pipeline 이 함께 쓴다(ADR-007).
// - iaas-token-<profile>-<region>.json: Keystone token 과 region 별 compute·image·network·blockStorage·nks endpoint.
//   instance, network, volume, floatingip, loadbalancer, nks, privatedns 가 함께 쓴다(ADR-010, ADR-013, ADR-019).
//
// 토큰 말고는 캐시하지 않는다. 서비스 응답, 검색 결과, SKM 비밀값과 키 원문, DB 사용자 비밀번호,
// Load Balancer 인증서의 key-manager 주소와 시크릿 내용은 파일에 쓰지 않는다. NCR 은 정적 헤더 인증이라 토큰이 없다.
//
// credentialHash 는 발급에 쓴 값 배열을 JSON.stringify 한 것의 SHA-256 이다.
// OAuth 는 [environment, uakId, uakSecret], IaaS 는 [environment, tenantId, username, password] 다.
// 지금 값과 다르면 캐시를 버리고 다시 발급한다(ADR-021, ADR-037).
const CACHE_DIR = join(homedir(), ".nhncloud", "cache");

/** 발급 자격의 SHA-256 지문. 캐시 무효화 비교용 — 자격 평문을 저장하지 않는다 (ADR-021). */
export function credentialFingerprint(material: string): string {
  return createHash("sha256").update(material).digest("hex");
}

// ── iaas token cache ──────────────────────────────────────────────────────────

function iaasCachePath(profile: string, region: string): string {
  return join(CACHE_DIR, `iaas-token-${profile}-${region}.json`);
}

interface IaasTokenCache {
  tokenId: string;
  expiresAt: string; // ISO 8601
  credentialHash: string;
  computeEndpoint: string;
  imageEndpoint: string;
  networkEndpoint: string;
  blockStorageEndpoint: string;
  nksEndpoint: string;
}

// 하위호환: 구버전 캐시는 endpoint/credentialHash 필드가 없어 가드 실패 → readIaasToken 이 null 반환 → 토큰 재발급으로 자연 복구.
function isIaasTokenCache(val: unknown): val is IaasTokenCache {
  if (typeof val !== "object" || val === null) return false;
  const obj = val as Record<string, unknown>;
  return (
    typeof obj["tokenId"] === "string" &&
    typeof obj["expiresAt"] === "string" &&
    typeof obj["credentialHash"] === "string" &&
    typeof obj["computeEndpoint"] === "string" &&
    typeof obj["imageEndpoint"] === "string" &&
    typeof obj["networkEndpoint"] === "string" &&
    typeof obj["blockStorageEndpoint"] === "string" &&
    typeof obj["nksEndpoint"] === "string"
  );
}

/**
 * 저장된 iaas 토큰 캐시를 읽어 반환한다.
 * 파일 없음 / 파싱 실패 / 만료(60초 여유) / 자격 지문 불일치(자격 변경) 시 null 반환.
 */
export async function readIaasToken(
  profile: string,
  region: string,
  credentialHash: string,
): Promise<{ tokenId: string; expiresAt: string; computeEndpoint: string; imageEndpoint: string; networkEndpoint: string; blockStorageEndpoint: string; nksEndpoint: string } | null> {
  const filePath = iaasCachePath(profile, region);
  try {
    const raw = await readFile(filePath, "utf-8");
    const parsed: unknown = JSON.parse(raw);
    if (!isIaasTokenCache(parsed)) return null;

    const expiresAt = new Date(parsed.expiresAt).getTime();
    const BUFFER_MS = 60_000;
    if (expiresAt - Date.now() < BUFFER_MS) return null;

    if (parsed.credentialHash !== credentialHash) return null;

    return {
      tokenId: parsed.tokenId,
      expiresAt: parsed.expiresAt,
      computeEndpoint: parsed.computeEndpoint,
      imageEndpoint: parsed.imageEndpoint,
      networkEndpoint: parsed.networkEndpoint,
      blockStorageEndpoint: parsed.blockStorageEndpoint,
      nksEndpoint: parsed.nksEndpoint,
    };
  } catch {
    return null;
  }
}

/**
 * iaas 토큰을 캐시 파일에 저장한다 (temp + rename atomic, mode 0o600).
 */
export async function writeIaasToken(
  profile: string,
  region: string,
  data: { tokenId: string; expiresAt: string; credentialHash: string; computeEndpoint: string; imageEndpoint: string; networkEndpoint: string; blockStorageEndpoint: string; nksEndpoint: string },
): Promise<void> {
  const filePath = iaasCachePath(profile, region);
  await mkdir(dirname(filePath), { recursive: true });

  const cache: IaasTokenCache = {
    tokenId: data.tokenId,
    expiresAt: data.expiresAt,
    credentialHash: data.credentialHash,
    computeEndpoint: data.computeEndpoint,
    imageEndpoint: data.imageEndpoint,
    networkEndpoint: data.networkEndpoint,
    blockStorageEndpoint: data.blockStorageEndpoint,
    nksEndpoint: data.nksEndpoint,
  };

  const tmp = filePath + "." + randomBytes(4).toString("hex") + ".tmp";
  await writeFile(tmp, JSON.stringify(cache, null, 2), { encoding: "utf-8", mode: 0o600 });
  await rename(tmp, filePath);
}

function tokenCachePath(profile: string): string {
  return join(CACHE_DIR, `user-access-token-${profile}.json`);
}

interface TokenCache {
  accessToken: string;
  expiresAt: string; // ISO 8601
  credentialHash: string;
}

function isTokenCache(val: unknown): val is TokenCache {
  if (typeof val !== "object" || val === null) return false;
  const obj = val as Record<string, unknown>;
  return (
    typeof obj["accessToken"] === "string" &&
    typeof obj["expiresAt"] === "string" &&
    typeof obj["credentialHash"] === "string"
  );
}

/**
 * 저장된 토큰을 읽어 반환한다.
 * 파일 없음 / 파싱 실패 / 만료(60초 여유 포함) / 자격 지문 불일치(자격 변경) 시 null 반환.
 */
export async function readToken(
  profile: string,
  credentialHash: string,
): Promise<{ accessToken: string; expiresAt: string } | null> {
  const filePath = tokenCachePath(profile);
  try {
    const raw = await readFile(filePath, "utf-8");
    const parsed: unknown = JSON.parse(raw);
    if (!isTokenCache(parsed)) return null;

    const expiresAt = new Date(parsed.expiresAt).getTime();
    const now = Date.now();
    const BUFFER_MS = 60_000; // 만료 60초 전부터 갱신
    if (expiresAt - now < BUFFER_MS) return null;

    if (parsed.credentialHash !== credentialHash) return null;

    return { accessToken: parsed.accessToken, expiresAt: parsed.expiresAt };
  } catch {
    return null;
  }
}

/**
 * 토큰을 캐시 파일에 저장한다.
 * 파일은 owner-only 권한(0o600)으로 생성한다.
 */
export async function writeToken(
  profile: string,
  accessToken: string,
  expiresAt: Date,
  credentialHash: string,
): Promise<void> {
  const filePath = tokenCachePath(profile);
  await mkdir(dirname(filePath), { recursive: true });

  const data: TokenCache = {
    accessToken,
    expiresAt: expiresAt.toISOString(),
    credentialHash,
  };

  // 비원자 쓰기 방지: temp 파일에 먼저 쓴 뒤 rename 으로 원자적 교체
  const tmp = filePath + "." + randomBytes(4).toString("hex") + ".tmp";
  await writeFile(tmp, JSON.stringify(data, null, 2), { encoding: "utf-8", mode: 0o600 });
  await rename(tmp, filePath);
}
