/**
 * Windows — npm 빌드·postbuild 로그 한글 깨짐 방지 (콘솔 코드 페이지 65001).
 * 동일 Node 프로세스에서 stdout/stderr 인코딩을 UTF-8 로 맞춘다.
 */
import { spawnSync } from 'node:child_process';

if (process.platform === 'win32') {
  try {
    spawnSync('cmd.exe', ['/d', '/s', '/c', 'chcp', '65001', '>nul'], {
      stdio: 'ignore',
      windowsHide: true,
    });
  } catch {
    /* ignore */
  }
  try {
    if (typeof process.stdout?.setDefaultEncoding === 'function') {
      process.stdout.setDefaultEncoding('utf8');
    }
    if (typeof process.stderr?.setDefaultEncoding === 'function') {
      process.stderr.setDefaultEncoding('utf8');
    }
  } catch {
    /* ignore */
  }
}
