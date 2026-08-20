import {
  Hammer,
  Truck,
  Utensils,
  Store,
  Calculator,
  GraduationCap,
  Laptop,
  Briefcase,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/** 모바일 SignUpView 의 EMAIL_DOMAINS 와 동일 */
export const SIGNUP_EMAIL_DOMAINS = [
  { value: 'naver.com', label: 'naver.com' },
  { value: 'gmail.com', label: 'gmail.com' },
  { value: 'daum.net', label: 'daum.net' },
  { value: 'kakao.com', label: 'kakao.com' },
  { value: 'nate.com', label: 'nate.com' },
] as const;

/** 모바일 SignUpView 의 JOB_CATEGORIES 와 동일 */
export const SIGNUP_JOB_CATEGORIES: { value: string; label: string; icon: LucideIcon }[] = [
  { value: 'construction', label: '건설·현장', icon: Hammer },
  { value: 'delivery', label: '운송·배달', icon: Truck },
  { value: 'food', label: '요식업', icon: Utensils },
  { value: 'retail', label: '유통·판매', icon: Store },
  { value: 'office_acc', label: '사무·회계', icon: Calculator },
  { value: 'education', label: '교육·강사', icon: GraduationCap },
  { value: 'it_design', label: 'IT·디자인', icon: Laptop },
  { value: 'other', label: '기타', icon: Briefcase },
];
