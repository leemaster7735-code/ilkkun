<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1J-AIFfyKYY_d8AA_PHioRhlgGKok2fKN

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

---

## 모바일 ↔ PC관리자 메뉴/설정 동기화(선택)

이 프로젝트는 기본적으로 **localStorage**에 메뉴/설정을 저장합니다.

여러 기기/브라우저/포트에서도 동일하게 쓰려면 `config-server`를 켜고 아래 설정을 추가하세요.

1) 서버 실행
```bash
cd config-server
npm install
npm run dev
```

2) 루트 `.env.local`에 추가
```bash
VITE_CONFIG_API_BASE_URL=http://localhost:5174
```

3) 앱 실행
```bash
npm install
npm run dev
```

- 관리자에서 저장하면 모바일에서도 반영됩니다(SSE 동기화).
