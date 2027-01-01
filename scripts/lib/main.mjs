import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 심볼릭 링크로 실행돼도 진입 파일인지 맞게 판정하려고 실제 경로끼리 비교한다
export function isMain(metaUrl) {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(metaUrl));
  } catch {
    return false;
  }
}
