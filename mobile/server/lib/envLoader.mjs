import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const ILKKUN_APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function loadIlkkunEnvFiles() {
  dotenv.config({ path: path.join(ILKKUN_APP_ROOT, '.env') });
  dotenv.config({ path: path.join(ILKKUN_APP_ROOT, '.env.aligo'), override: true });
  dotenv.config({ path: path.join(ILKKUN_APP_ROOT, '.env.sms'), override: true });
}
