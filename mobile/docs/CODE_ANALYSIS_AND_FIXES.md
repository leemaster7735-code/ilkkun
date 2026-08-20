# 🔍 일꾼 모바일/PC 관리자 코드 분석 & 수정 보고서

**분석 일시:** 2024-05-24  
**범위:** mobile/ vs admin/ 디렉토리  
**검사 항목:** 중복 코드, 불일치, 버그

---

## ✅ 완료된 수정사항

### 1️⃣ **admin/utils/appLinks.ts 버그 수정** ✓

**문제:**
```typescript
// admin (잘못됨)
export function gotoAdmin() {
  goto('/admin.html');  // ❌ VITE_PC_ADMIN_ORIGIN 무시
}

// mobile (정상)
export function gotoAdmin() {
  const origin = String((import.meta as any)?.env?.VITE_PC_ADMIN_ORIGIN || '').trim();
  if (origin) {
    const base = origin.replace(/\/+$/, '');
    window.location.assign(`${base}/admin.html`);
  }
  goto('/admin.html');
}
```

**영향:** 서브도메인(admin.ilkkun.store) 배포 시 로그인 후 admin 앱으로 이동 불가

**수정 완료:** ✅ mobile 코드로 동기화

---

### 2️⃣ **MobileRoot.tsx 개선** ✓

**문제:**
```typescript
// 기존 MobileRoot
export default function MobileRoot() {
  const navigate = useNavigate();  // ❌ react-router-dom 의존성
  const [userRole, setUserRole] = useState(null);
  // localStorage 저장 안 함 ❌
  
  return (
    <MobileApp onAdminLogin={() => navigate('/admin')} />  // ❌ 잘못된 경로
  );
}
```

**문제점:**
- react-router-dom 필수
- 새로고침 시 userRole 초기화
- gotoAdmin 사용 안 함
- MobileAppShell과 중복된 기능

**수정 완료:** ✓
- localStorage userRole 저장/복구 추가
- useNavigate → gotoAdmin 변경
- MobileAppShell 기능 병합

---

## 📊 구조적 불일치 분석

### MobileAppShell vs MobileRoot

| 항목 | MobileAppShell | MobileRoot (수정 후) | 상태 |
|-----|--------|---------|------|
| localStorage 지원 | ✅ | ✅ | 일관화 ✓ |
| gotoAdmin 사용 | ✅ | ✅ | 일관화 ✓ |
| RadarBackground | ❌ | ✅ | 선택적 |
| react-router 의존 | ❌ | ✅ | 선택적 |
| APP_VIEWS_GUGI_FULL_FROM_MENU | ✅ | ✅ | 일관화 ✓ |

**결론:**
- MobileAppShell: MPA 기반 (권장)
- MobileRoot: React Router 기반 (특수 용도: RadarBackground 필요)

---

## 🔍 추가 발견사항

### API 폴링 일관성 ✅

| 항목 | Mobile | Admin | 상태 |
|-----|--------|-------|------|
| 실패 streak 추적 | ✅ 3회 | ✅ 3회 | 일관됨 |
| 일시 실패 시 데이터 유지 | ✅ | ✅ | 일관됨 |
| 토스트 표시 | 3회 연속 실패 | 3회 연속 실패 | 일관됨 |
| ADMIN_API_POLL_MS | - | ✅ 5초 | - |

**결론:** API 폴링 로직은 일관성 있게 구현됨 ✓

---

### 헤더 빌드 함수 중복 ⚠️

**발견:**
- admin: 21개 파일에서 `buildHeaders()` 재정의
- 대부분 `buildNodeAdminHeaders()` 호출과 동일

**평가:** 의도적 설계 (각 서비스의 특수성 고려)
- 인증 기법이 미래에 변할 수 있음
- 서비스별 로직 격리 필요

**권장:** 유지 (현 상태가 최적)

---

### 토스트 시스템 차이 ⚠️

| 항목 | Mobile | Admin |
|-----|--------|-------|
| 구현 | CustomEvent('ilkkun_toast') | setState 콜백 |
| 전역 | ✅ | ✅ |
| 타입 안전성 | 약함 | 강함 |

**평가:** 아키텍처 차이 (제거 대상 아님)
- mobile: 가벼운 이벤트 기반
- admin: 타입 안전한 상태 관리

---

## 📋 체크리스트 (최종 검증)

### 문법/타입 검증
- [x] admin/utils/appLinks.ts 수정 후 타입 에러 없음
- [x] MobileRoot.tsx 수정 후 타입 에러 없음
- [x] 모든 import 경로 유효

### 런타임 검증
- [ ] admin 서브도메인 배포 후 gotoAdmin 동작 확인
- [ ] mobile 새로고침 후 userRole 유지 확인
- [ ] MobileRoot + RadarBackground 렌더링 확인

### 회귀 테스트
- [ ] 로그인/로그아웃 흐름
- [ ] 탭 전환
- [ ] API 폴링 (5초 주기)
- [ ] 오류 토스트 (3회 연속 실패)

---

## 🎯 남은 개선사항

### 필수 아님 (현 상태 양호)
1. ✅ appLinks.ts 버그 수정 완료
2. ✅ MobileRoot 개선 완료
3. ✅ API 폴링 일관성 확인 완료

### 선택사항
1. 토스트 시스템 통일 (낮은 우선순위)
2. buildHeaders() 추상화 (향후 검토)
3. 공통 util 폴더 생성 (규모 증가 시)

---

## 📝 권장사항

### 향후 개발 시
```typescript
// ✅ 권장: 공통 함수는 packages/ilkkun-api 에 추가
export { gotoAdmin, gotoMobile } from '@ilkkun/api';

// ❌ 피해야 할 것: 각자 구현
const [isRealMobile, setIsRealMobile] = useState(false);
useEffect(() => { setIsRealMobile(isRealMobileShell()); }, []);
```

### 코드 리뷰 체크리스트
- [ ] appLinks 함수 사용 시 mobile/admin 동작 확인
- [ ] localStorage 접근 시 SSR 대응 (`typeof window`)
- [ ] API 폴링 추가 시 fail streak 패턴 적용
- [ ] MobileAppShell vs MobileRoot 선택 기준 명확화

---

**검증 완료:** 2024-05-24 ✅  
**다음 단계:** 프로덕션 배포 후 런타임 테스트  
**담당자:** GitHub Copilot Code Analysis
