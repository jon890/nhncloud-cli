import { getOptionalServiceCredential } from "../config/credentials.js";
import { NhnCloudCliError } from "../utils/errors.js";
import { EXIT_CONFIG_ERROR } from "../utils/exit-codes.js";

/**
 * 여러 서비스 명령이 함께 쓰는 appkey 필수값 검증. 서비스 블록이나 appkey 가 없을 때만 그 서비스의 configure 안내(missingMessage)와
 * EXIT_CONFIG_ERROR 로 바꾼다. 파일 오류와 없는 profile 오류는 config 가 낸 원인 그대로 전달한다.
 */
export async function resolveServiceAppKey(
  service: string,
  profileName: string,
  missingMessage: string,
): Promise<string> {
  const credential = await getOptionalServiceCredential(service, profileName);
  if (!credential?.appkey) {
    throw new NhnCloudCliError(missingMessage, EXIT_CONFIG_ERROR);
  }

  return credential.appkey;
}
