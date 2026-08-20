
import { Hammer, Truck, Utensils, Store, Calculator, GraduationCap, Laptop, Briefcase } from 'lucide-react';

export const CARRIERS = [
  { value: 'SKT', label: 'SKT' },
  { value: 'KT', label: 'KT' },
  { value: 'LGU+', label: 'LG U+' },
  { value: 'SKT_MVNO', label: 'SKT 알뜰폰' },
  { value: 'KT_MVNO', label: 'KT 알뜰폰' },
  { value: 'LGU_MVNO', label: 'LG U+ 알뜰폰' },
];

export const EMAIL_DOMAINS = [
    { value: 'naver.com', label: 'naver.com' },
    { value: 'gmail.com', label: 'gmail.com' },
    { value: 'daum.net', label: 'daum.net' },
    { value: 'kakao.com', label: 'kakao.com' },
    { value: 'nate.com', label: 'nate.com' },
];

export const JOB_CATEGORIES = [
    { value: 'construction', label: '건설·생산', icon: Hammer },
    { value: 'delivery', label: '운전·배달', icon: Truck },
    { value: 'food', label: '요식업', icon: Utensils },
    { value: 'retail', label: '유통·판매', icon: Store },
    { value: 'office_acc', label: '사무·회계', icon: Calculator },
    { value: 'education', label: '교육·강사', icon: GraduationCap },
    { value: 'it_design', label: 'IT·디자인', icon: Laptop },
    { value: 'other', label: '기타', icon: Briefcase },
];
