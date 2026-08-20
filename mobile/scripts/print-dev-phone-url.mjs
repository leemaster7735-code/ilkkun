/**
 * 개발 서버를 `npm run dev` / `dev:alt` 등으로 띄운 뒤 실행하면
 * 같은 Wi-Fi의 휴대폰에서 열 수 있는 http://<PC-LAN-IP>:포트 주소를 안내합니다.
 *
 * 사용: npm run phone-url
 *       (기본 포트 5180 — dev:alt 와 맞춤. 바꾸려면: PHONE_DEV_PORT=5173 npm run phone-url)
 */
import os from 'os';

const port = process.env.PHONE_DEV_PORT || process.env.VITE_DEV_PORT || '5180';

const nets = os.networkInterfaces();
const ips = [];
for (const name of Object.keys(nets)) {
  for (const net of nets[name] ?? []) {
    if (String(net.family) === 'IPv4' && !net.internal) {
      ips.push(net.address);
    }
  }
}

console.log('');
console.log('  [일꾼] 휴대폰에서 UI 미리보기 (같은 Wi-Fi)');
console.log('  ─────────────────────────────────────────');
console.log('  1) PC에서 프론트 실행:  npm run dev:alt  (또는 npm run dev)');
console.log('  2) API가 필요하면 같은 PC에서:  npm run server');
console.log('');
if (ips.length === 0) {
  console.log('  LAN IP를 찾지 못했습니다. Wi-Fi에 연결돼 있는지 확인하세요.');
} else {
  console.log('  휴대폰 브라우저(Chrome 등) 주소창에 입력:');
  for (const ip of ips) {
    console.log('');
    console.log(`     http://${ip}:${port}`);
  }
}
console.log('');
console.log('  ※ PC 방화벽이 해당 포트를 막으면 접속이 안 될 수 있습니다.');
console.log('  ※ "앱처럼 설치"는 Chrome 메뉴 → 홈 화면에 추가(PWA)로 가능합니다.');
console.log('');
