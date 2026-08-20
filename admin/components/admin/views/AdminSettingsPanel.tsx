import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardCopy, Image as ImageIcon, MapPin, Pencil, Search, ServerCog, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import AdminBankDepositSettingsCard from './AdminBankDepositSettingsCard';
import { adminAlert } from '../../../utils/adminDialog';
import AdminAccessPermissionSection from './AdminAccessPermissionSection';
import { digitsOnly, formatKoreanPhoneInput, formatResidentRegistrationInput } from '../../../utils/koreanIdPhoneFormat';
import { getRegistrationApiBase } from '../../../services/registrations/registrationApiBase';
import { getDoc, setDoc } from '../../../services/config/configStore';
import type { ConfigEnvelope } from '../../../services/config/configTypes';
import { AdminGrade } from '../../../types';
import { AdminAction, hasAdminPermission } from '../../../services/auth/authGuard';

/** PC 관리자(관리자등록) 전용 — 모바일 회원 프로필 키와 분리 */
const STORAGE_KEY = 'ilkkun_pc_admin_registered_v1';
const STORAGE_KEY_LEGACY = 'ilkkun_admin_registered_v1';
/** DB(admin_config_docs) 별도 저장: `admin.settings.*` */
const DOC_ID_ADMIN_REGISTERED = 'admin.settings.registered-admins';

const EMAIL_DOMAIN_OPTIONS = ['gmail.com', 'naver.com', 'daum.net', 'hanmail.net', 'nate.com', 'kakao.com'] as const;
const POSTCODE_SCRIPT = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
const OPS_COMMANDS = [
  {
    key: 'ops-check',
    label: '점검 즉시 실행',
    command:
      'cd /var/www/ilkkun-api && sudo APP_ROOT=/var/www/ilkkun-api BACKUP_ROOT=/var/backups/ilkkun bash deploy/db-ops-check.sh',
  },
  {
    key: 'cron-install',
    label: '백업 크론 등록',
    command: 'cd /var/www/ilkkun-api && sudo bash deploy/install-ilkkun-backup-cron.sh',
  },
  {
    key: 'cron-ops-10m',
    label: '점검 크론(10분) 등록',
    command:
      "(sudo crontab -l 2>/dev/null; echo '*/10 * * * * cd /var/www/ilkkun-api && /usr/bin/env APP_ROOT=/var/www/ilkkun-api BACKUP_ROOT=/var/backups/ilkkun /bin/bash deploy/db-ops-check.sh >>/var/log/ilkkun-db-ops.log 2>>/var/log/ilkkun-db-ops-fail.log') | sudo crontab -",
  },
  {
    key: 'cron-ops-30m',
    label: '점검 크론(30분) 등록',
    command:
      "(sudo crontab -l 2>/dev/null; echo '*/30 * * * * cd /var/www/ilkkun-api && /usr/bin/env APP_ROOT=/var/www/ilkkun-api BACKUP_ROOT=/var/backups/ilkkun /bin/bash deploy/db-ops-check.sh >>/var/log/ilkkun-db-ops.log 2>>/var/log/ilkkun-db-ops-fail.log') | sudo crontab -",
  },
  {
    key: 'cron-ops-1h',
    label: '점검 크론(1시간) 등록',
    command:
      "(sudo crontab -l 2>/dev/null; echo '5 * * * * cd /var/www/ilkkun-api && /usr/bin/env APP_ROOT=/var/www/ilkkun-api BACKUP_ROOT=/var/backups/ilkkun /bin/bash deploy/db-ops-check.sh >>/var/log/ilkkun-db-ops.log 2>>/var/log/ilkkun-db-ops-fail.log') | sudo crontab -",
  },
  {
    key: 'cron-remove',
    label: '점검 크론 제거',
    command: "sudo crontab -l 2>/dev/null | grep -v 'deploy/db-ops-check.sh' | sudo crontab -",
  },
] as const;

const ADMIN_REGISTER_CARRIERS = ['SKT', 'KT', 'LGU+', 'SKT 알뜰폰', 'KT 알뜰폰', 'LGU+ 알뜰폰', '기타'] as const;

export type AdminRegisterGrade = 'A' | 'B' | 'C';

export interface RegisteredAdminRow {
  id: string;
  /** 로그인 아이디 — 본인 인증 후 등록(비밀번호는 서버 연동 시 별도 저장, 로컬에 평문 저장 안 함) */
  loginId: string;
  no: number;
  grade: AdminRegisterGrade;
  adminNumber: string;
  name: string;
  residentId: string;
  /** 본인 인증 시 선택한 통신사 */
  carrier: string;
  phone: string;
  /** 이메일 인증 등에 사용(선택) */
  email: string;
  /** 우편번호(다음 주소 API zonecode 등) */
  postcode: string;
  /** 우편번호 검색으로 채워지는 도로명·지번 한 줄 */
  addressRoad: string;
  /** 상세(동·호 등) */
  addressExtra: string;
  /** 검색·표시용 전체 주소 */
  address: string;
  photoDataUrl: string | null;
  registeredAt: string;
}

function migrateRow(raw: Record<string, unknown>): RegisteredAdminRow {
  const id = String(raw.id ?? '');
  const addressFull = String(raw.address ?? '');
  const road = String(raw.addressRoad ?? '');
  const extra = String(raw.addressExtra ?? '');
  return {
    id,
    loginId: String(raw.loginId ?? ''),
    no: Number(raw.no) || 0,
    grade: (raw.grade as AdminRegisterGrade) ?? 'C',
    adminNumber: String(raw.adminNumber ?? ''),
    name: String(raw.name ?? ''),
    residentId: String(raw.residentId ?? ''),
    carrier: String(raw.carrier ?? ''),
    phone: String(raw.phone ?? ''),
    email: String(raw.email ?? ''),
    postcode: String(raw.postcode ?? ''),
    addressRoad: road || addressFull,
    addressExtra: extra,
    address: [road || addressFull, extra].filter(Boolean).join(' ').trim() || addressFull,
    photoDataUrl: (raw.photoDataUrl as string | null) ?? null,
    registeredAt: String(raw.registeredAt ?? new Date().toISOString()),
  };
}

function loadStored(): RegisteredAdminRow[] {
  // 1) DB(remote-config) 캐시(localStorage cfg) 우선
  const env = getDoc<{ rows: RegisteredAdminRow[] }>(DOC_ID_ADMIN_REGISTERED);
  if (env?.data?.rows && Array.isArray(env.data.rows)) {
    return env.data.rows.map((x) => migrateRow(x as unknown as Record<string, unknown>));
  }

  // 2) 레거시 localStorage → 1회 마이그레이션 후 DB 문서로 저장
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      raw = localStorage.getItem(STORAGE_KEY_LEGACY);
      if (raw) {
        localStorage.setItem(STORAGE_KEY, raw);
        localStorage.removeItem(STORAGE_KEY_LEGACY);
      }
    }
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown[];
    const rows = Array.isArray(parsed) ? parsed.map((x) => migrateRow(x as Record<string, unknown>)) : [];
    const now = Date.now();
    const next: ConfigEnvelope<{ rows: RegisteredAdminRow[] }> = {
      id: DOC_ID_ADMIN_REGISTERED,
      version: 1,
      updatedAt: now,
      data: { rows },
    };
    setDoc(DOC_ID_ADMIN_REGISTERED, next);
    return rows;
  } catch {
    return [];
  }
}

function saveStored(rows: RegisteredAdminRow[]) {
  // 레거시 키는 유지(사용자 백업/내보내기 용)하되, 운영 저장소는 DB(remote-config) 문서가 기준
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
  const prev = getDoc<{ rows: RegisteredAdminRow[] }>(DOC_ID_ADMIN_REGISTERED);
  const nextVersion = (prev?.version || 0) + 1;
  const env: ConfigEnvelope<{ rows: RegisteredAdminRow[] }> = {
    id: DOC_ID_ADMIN_REGISTERED,
    version: nextVersion,
    updatedAt: Date.now(),
    data: { rows },
  };
  setDoc(DOC_ID_ADMIN_REGISTERED, env);
}

function padDatePart(n: number) {
  return String(n).padStart(2, '0');
}

function yyyymmdd(d: Date) {
  return `${d.getFullYear()}${padDatePart(d.getMonth() + 1)}${padDatePart(d.getDate())}`;
}

function randomSixDigits(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function buildAdminNumber(grade: AdminRegisterGrade, at: Date, used: Set<string>): string {
  const prefix = `${grade}-${yyyymmdd(at)}-`;
  for (let i = 0; i < 20; i++) {
    const n = randomSixDigits();
    const full = `${prefix}${n}`;
    if (!used.has(full)) return full;
  }
  return `${prefix}${Date.now().toString().slice(-6)}`;
}

function maskResidentId(v: string): string {
  const s = v.replace(/\D/g, '');
  if (s.length < 7) return '—';
  return `${s.slice(0, 6)}-*******`;
}

declare global {
  interface Window {
    daum?: {
      Postcode: new (opts: {
        oncomplete: (data: {
          address: string;
          roadAddress?: string;
          buildingName?: string;
          zonecode?: string;
        }) => void;
      }) => {
        open: () => void;
      };
    };
  }
}

export type AdminSettingsPanelProps = {
  /** 현재 로그인 관리자 등급 — 등록·삭제·서버 OPS UI 제한에 사용 */
  adminGrade?: AdminGrade;
};

export default function AdminSettingsPanel({ adminGrade = AdminGrade.A }: AdminSettingsPanelProps) {
  const canRegisterAdmin = hasAdminPermission(adminGrade ?? null, AdminAction.EDIT);
  const canDeleteAdmin = hasAdminPermission(adminGrade ?? null, AdminAction.DELETE);
  const canUseServerOps = hasAdminPermission(adminGrade ?? null, AdminAction.SYSTEM_CONFIG);

  const [rows, setRows] = useState<RegisteredAdminRow[]>(() => loadStored());
  const [grade, setGrade] = useState<AdminRegisterGrade>('A');
  const [name, setName] = useState('');
  const [residentId, setResidentId] = useState('');
  const [carrier, setCarrier] = useState<string>(ADMIN_REGISTER_CARRIERS[0]);
  const [phone, setPhone] = useState('');
  const [identityVerified, setIdentityVerified] = useState(false);
  const [regAuthSent, setRegAuthSent] = useState(false);
  const [regAuthCode, setRegAuthCode] = useState('');
  const [registerLoginId, setRegisterLoginId] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerPassword2, setRegisterPassword2] = useState('');
  const [postcode, setPostcode] = useState('');
  const [email, setEmail] = useState('');
  /** 이메일: 직접 입력 | 도메인 선택 */
  const [emailInputMode, setEmailInputMode] = useState<'direct' | 'select'>('direct');
  const [emailLocal, setEmailLocal] = useState('');
  const [emailDomain, setEmailDomain] = useState('gmail.com');
  const [addressRoad, setAddressRoad] = useState('');
  const [addressExtra, setAddressExtra] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [infoSearch, setInfoSearch] = useState('');
  const scriptLoadedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailDraft, setDetailDraft] = useState<RegisteredAdminRow | null>(null);
  const [detailEditing, setDetailEditing] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<RegisteredAdminRow | null>(null);

  /** 상세 — 핸드폰 변경: sms | email */
  const [phoneChangeTab, setPhoneChangeTab] = useState<'sms' | 'email'>('sms');
  const [smsNewPhone, setSmsNewPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [smsSent, setSmsSent] = useState(false);
  const [emailForVerify, setEmailForVerify] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [emailNewPhone, setEmailNewPhone] = useState('');

  useEffect(() => {
    saveStored(rows);
  }, [rows]);

  const nextNo = useMemo(() => (rows.length === 0 ? 1 : Math.max(...rows.map((r) => r.no)) + 1), [rows]);

  const adminNumberPreview = useMemo(() => {
    const d = new Date();
    return `${grade}-${yyyymmdd(d)}-###### (등록 시 6자리 자동부여)`;
  }, [grade]);

  const loadPostcodeScript = useCallback((): Promise<void> => {
    if (typeof window === 'undefined') return Promise.resolve();
    if (window.daum?.Postcode) return Promise.resolve();
    if (scriptLoadedRef.current) {
      return new Promise((resolve, reject) => {
        const t = setInterval(() => {
          if (window.daum?.Postcode) {
            clearInterval(t);
            resolve();
          }
        }, 50);
        setTimeout(() => {
          clearInterval(t);
          reject(new Error('postcode timeout'));
        }, 8000);
      });
    }
    scriptLoadedRef.current = true;
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = POSTCODE_SCRIPT;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('postcode script'));
      document.head.appendChild(s);
    });
  }, []);

  const openAddressSearch = async (which: 'register' | 'detail') => {
    try {
      await loadPostcodeScript();
      if (!window.daum?.Postcode) {
        await adminAlert('주소 검색 스크립트를 불러오지 못했습니다. 네트워크를 확인해 주세요.', 'error');
        return;
      }
      new window.daum.Postcode({
        oncomplete(data: { address: string; roadAddress?: string; buildingName?: string; zonecode?: string }) {
          const zone = String(data.zonecode || '').trim();
          const road = (data.roadAddress || data.address || '').trim();
          const extra = data.buildingName ? ` (${data.buildingName})` : '';
          const line = `${road}${extra}`;
          if (which === 'register') {
            setPostcode(zone);
            setAddressRoad(line);
          } else {
            setDetailDraft((prev) => (prev ? { ...prev, postcode: zone, addressRoad: line } : null));
          }
        },
      }).open();
    } catch {
      await adminAlert('주소 검색을 열 수 없습니다.', 'error');
    }
  };

  const onPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      await adminAlert('이미지 파일만 첨부할 수 있습니다.', 'error');
      return;
    }
    if (f.size > 4 * 1024 * 1024) {
      await adminAlert('4MB 이하 이미지를 선택해 주세요.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(f);
  };

  const resetForm = () => {
    setName('');
    setResidentId('');
    setCarrier(ADMIN_REGISTER_CARRIERS[0]);
    setPhone('');
    setIdentityVerified(false);
    setRegAuthSent(false);
    setRegAuthCode('');
    setRegisterLoginId('');
    setRegisterPassword('');
    setRegisterPassword2('');
    setPostcode('');
    setEmail('');
    setEmailInputMode('direct');
    setEmailLocal('');
    setEmailDomain('gmail.com');
    setAddressRoad('');
    setAddressExtra('');
    setPhotoDataUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const sendRegisterIdentityAuth = async () => {
    const ph = digitsOnly(phone);
    if (ph.length < 10 || ph.length > 11) {
      await adminAlert('본인 인증용 핸드폰 번호를 올바르게 입력해 주세요.', 'error');
      return;
    }
    if (!name.trim()) {
      await adminAlert('성명을 입력해 주세요.', 'error');
      return;
    }
    const rid = digitsOnly(residentId);
    if (rid.length !== 13) {
      await adminAlert('주민번호 13자리를 입력해 주세요.', 'error');
      return;
    }
    const base = getRegistrationApiBase();
    try {
      const res = await fetch(`${base}/registrations/phone/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          phone: ph,
          name: name.trim(),
          purpose: 'admin_register',
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { message?: string; ok?: boolean };
      if (!res.ok) {
        await adminAlert(j.message || `인증번호 발송에 실패했습니다. (${res.status})`, 'error');
        return;
      }
      setRegAuthSent(true);
      await adminAlert(j.message || '인증번호가 발송되었습니다. 문자를 확인해 주세요.', 'success');
    } catch (e) {
      await adminAlert(e instanceof Error ? e.message : '네트워크 오류로 발송에 실패했습니다.', 'error');
    }
  };

  const completeRegisterIdentityAuth = async () => {
    if (!regAuthSent) {
      await adminAlert('먼저 「인증번호 받기」를 눌러 주세요.', 'error');
      return;
    }
    if (!/^\d{6}$/.test(regAuthCode.trim())) {
      await adminAlert('인증번호 6자리를 입력해 주세요.', 'error');
      return;
    }
    const ph = digitsOnly(phone);
    const base = getRegistrationApiBase();
    try {
      const res = await fetch(`${base}/registrations/phone/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ phone: ph, code: regAuthCode.trim() }),
      });
      const j = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        await adminAlert(j.message || '인증번호를 확인해 주세요.', 'error');
        return;
      }
      setIdentityVerified(true);
      await adminAlert('본인 인증이 완료되었습니다. 아이디·비밀번호·핸드폰(등록용)을 입력할 수 있습니다.', 'success');
    } catch (e) {
      await adminAlert(e instanceof Error ? e.message : '네트워크 오류로 확인에 실패했습니다.', 'error');
    }
  };

  const combineAddress = (road: string, extra: string) =>
    [road.trim(), extra.trim()].filter(Boolean).join(' ').trim();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRegisterAdmin) {
      await adminAlert('현재 등급에서는 관리자를 등록할 수 없습니다.', 'error');
      return;
    }
    if (!identityVerified) {
      await adminAlert('본인 인증을 완료한 뒤 등록할 수 있습니다.', 'error');
      return;
    }
    if (!name.trim()) {
      await adminAlert('성명을 입력해 주세요.', 'error');
      return;
    }
    const rid = digitsOnly(residentId);
    if (rid.length !== 13) {
      await adminAlert('주민번호 13자리를 모두 입력해 주세요.', 'error');
      return;
    }
    const ph = digitsOnly(phone);
    if (ph.length < 10 || ph.length > 11) {
      await adminAlert('핸드폰 번호를 올바르게 입력해 주세요. (10~11자리)', 'error');
      return;
    }
    const lid = registerLoginId.trim();
    if (!lid || !/^[a-zA-Z0-9._-]{4,32}$/.test(lid)) {
      await adminAlert('로그인 아이디는 4~32자 영문·숫자·._- 만 사용할 수 있습니다.', 'error');
      return;
    }
    if (rows.some((r) => r.loginId && r.loginId.toLowerCase() === lid.toLowerCase())) {
      await adminAlert('이미 사용 중인 아이디입니다.', 'error');
      return;
    }
    if (registerPassword.length < 8) {
      await adminAlert('비밀번호는 8자 이상으로 입력해 주세요.', 'error');
      return;
    }
    if (registerPassword !== registerPassword2) {
      await adminAlert('비밀번호와 비밀번호 확인이 일치하지 않습니다.', 'error');
      return;
    }
    if (!addressRoad.trim()) {
      await adminAlert('주소검색으로 주소를 등록해 주세요.', 'error');
      return;
    }
    if (!photoDataUrl) {
      await adminAlert('사진을 등록해 주세요.', 'error');
      return;
    }
    const loc = emailLocal.trim();
    const em =
      emailInputMode === 'direct' ? email.trim() : loc ? `${loc}@${emailDomain}` : '';
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
      await adminAlert('이메일 형식을 확인해 주세요.', 'error');
      return;
    }
    const used = new Set(rows.map((r) => r.adminNumber));
    const at = new Date();
    const adminNumber = buildAdminNumber(grade, at, used);
    const fullAddr = combineAddress(addressRoad, addressExtra);
    const row: RegisteredAdminRow = {
      id: `adm_${at.getTime()}_${Math.random().toString(36).slice(2, 9)}`,
      loginId: lid,
      no: nextNo,
      grade,
      adminNumber,
      name: name.trim(),
      residentId: `${rid.slice(0, 6)}-${rid.slice(6)}`,
      carrier: carrier.trim() || ADMIN_REGISTER_CARRIERS[0],
      phone: phone.trim(),
      email: em,
      postcode: postcode.trim(),
      addressRoad: addressRoad.trim(),
      addressExtra: addressExtra.trim(),
      address: [postcode.trim(), fullAddr].filter(Boolean).join(' ').trim() || fullAddr,
      photoDataUrl,
      registeredAt: at.toISOString(),
    };
    setRows((prev) => [...prev, row]);
    resetForm();
    await adminAlert(
      `등록되었습니다.\n관리자번호: ${adminNumber}\n로그인 아이디: ${lid}\n※ 비밀번호는 브라우저에 저장하지 않습니다. 운영 시 Node 관리자 API로 해시 저장하세요.`,
      'success',
    );
  };

  const openDetail = (r: RegisteredAdminRow) => {
    setDetailId(r.id);
    setDetailDraft({ ...r });
    setDetailEditing(false);
    setPhoneChangeTab('sms');
    setSmsNewPhone('');
    setSmsCode('');
    setSmsSent(false);
    setEmailForVerify('');
    setEmailCode('');
    setEmailSent(false);
    setEmailNewPhone('');
  };

  const closeDetail = () => {
    setDetailId(null);
    setDetailDraft(null);
    setDetailEditing(false);
  };

  const saveDetail = () => {
    if (!detailDraft) return;
    const roadExtra = combineAddress(detailDraft.addressRoad, detailDraft.addressExtra);
    const pc = detailDraft.postcode?.trim();
    const full = [pc, roadExtra].filter(Boolean).join(' ').trim() || roadExtra;
    const updated = { ...detailDraft, address: full };
    setRows((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    setDetailDraft(updated);
    setDetailEditing(false);
    alert('저장되었습니다.');
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (!canDeleteAdmin) {
      alert('현재 등급에서는 삭제할 수 없습니다.');
      return;
    }
    setRows((prev) => prev.filter((x) => x.id !== deleteTarget.id));
    if (detailId === deleteTarget.id) closeDetail();
    setDeleteTarget(null);
  };

  const sendSmsDemo = () => {
    if (!smsNewPhone.trim()) {
      alert('새 핸드폰 번호를 입력해 주세요.');
      return;
    }
    setSmsSent(true);
    alert(`인증번호가 발송되었습니다.\n(데모: 아무 숫자 입력 후 확인 시 반영)`);
  };

  const applySmsPhoneChange = () => {
    if (!detailDraft) return;
    if (!smsSent) {
      alert('먼저 인증번호를 발송해 주세요.');
      return;
    }
    if (!smsCode.trim()) {
      alert('인증번호를 입력해 주세요.');
      return;
    }
    setDetailDraft({ ...detailDraft, phone: smsNewPhone.trim() });
    setSmsCode('');
    setSmsSent(false);
    alert('핸드폰 번호가 변경되었습니다. 하단 저장으로 목록에 반영하세요.');
  };

  const sendEmailDemo = () => {
    if (!emailForVerify.trim()) {
      alert('이메일을 입력해 주세요.');
      return;
    }
    setEmailSent(true);
    alert('이메일로 인증번호가 발송되었습니다.\n(데모)');
  };

  const applyEmailPhoneChange = () => {
    if (!detailDraft) return;
    if (!emailSent) {
      alert('먼저 이메일 인증번호를 발송해 주세요.');
      return;
    }
    if (!emailCode.trim()) {
      alert('이메일 인증번호를 입력해 주세요.');
      return;
    }
    if (!emailNewPhone.trim()) {
      alert('변경할 핸드폰 번호를 입력해 주세요.');
      return;
    }
    setDetailDraft({
      ...detailDraft,
      email: emailForVerify.trim(),
      phone: emailNewPhone.trim(),
    });
    setEmailCode('');
    setEmailSent(false);
    alert('이메일 인증 후 핸드폰이 변경되었습니다. 하단 저장으로 반영하세요.');
  };

  const filteredRows = useMemo(() => {
    const q = infoSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.loginId && r.loginId.toLowerCase().includes(q)) ||
        r.adminNumber.toLowerCase().includes(q) ||
        r.phone.replace(/\s/g, '').includes(q.replace(/\s/g, '')) ||
        r.address.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (r.carrier && r.carrier.toLowerCase().includes(q)) ||
        (r.postcode && r.postcode.includes(q)) ||
        String(r.no).includes(q) ||
        r.grade.toLowerCase().includes(q),
    );
  }, [rows, infoSearch]);

  const fieldClass =
    'w-full min-w-0 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-cyan-500';
  const labelClass = 'mb-1 ml-0.5 block text-sm font-bold uppercase tracking-wide text-white/50';
  const req = <span className="text-rose-400">*</span>;

  const copyCommand = useCallback(async (cmd: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(cmd);
      } else {
        const ta = document.createElement('textarea');
        ta.value = cmd;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      alert('명령이 복사되었습니다. 서버 SSH 창에 붙여넣어 실행하세요.');
    } catch {
      alert('복사에 실패했습니다. 버튼 아래 명령을 직접 복사해 주세요.');
    }
  }, []);

  return (
    <div className="animate-[fadeIn_0.5s_ease-out] space-y-8 pb-24">
      <div className="rounded-2xl border border-indigo-400/35 bg-gradient-to-r from-indigo-950/50 via-slate-900/60 to-slate-900/40 px-4 py-3.5 shadow-[0_12px_40px_rgba(0,0,0,0.35)] sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 text-sm leading-relaxed text-white/85">
            <span className="font-black text-indigo-200">관리자 접속 권한</span>
            <span className="text-white/50"> 등록·목록은 이 화면 </span>
            <span className="font-bold text-cyan-200/95">아래</span>
            <span className="text-white/50"> 에 있습니다. (서버 운영 블록 다음)</span>
          </p>
          <button
            type="button"
            onClick={() =>
              document.getElementById('ilkkun-admin-access-permission')?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              })
            }
            className="shrink-0 rounded-xl border border-indigo-400/45 bg-indigo-500/25 px-4 py-2 text-xs font-black uppercase tracking-wide text-indigo-50 shadow-[0_0_20px_rgba(99,102,241,0.25)] transition hover:bg-indigo-500/35"
          >
            접속 권한으로 이동
          </button>
        </div>
      </div>

      <section className="w-full rounded-2xl border border-white/10 bg-slate-900/50 p-6 shadow-xl sm:p-8">
        <div className="mb-6 flex flex-col gap-4 border-b border-white/5 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <h3 className="flex items-center gap-3 text-3xl font-bold text-white">
            <UserPlus size={28} className="text-cyan-400" />
            관리자등록
          </h3>
          <p className="max-w-2xl text-sm leading-relaxed text-white/55">
            등급별 권한은 상단 배지와 동일합니다. 로그인 정보는{' '}
            <span className="font-semibold text-amber-200/90">본인 인증 완료 후</span>에만 입력됩니다.
          </p>
        </div>

        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-sm leading-relaxed text-amber-50/95">
            <p className="mb-1.5 text-base font-bold text-amber-200">A등급</p>
            <p className="text-white/75">모든 메뉴·기능 사용, 등록·수정·삭제 포함</p>
          </div>
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-4 text-sm leading-relaxed text-cyan-50/95">
            <p className="mb-1.5 text-base font-bold text-cyan-200">B등급</p>
            <p className="text-white/75">조회·등록·수정 가능. 모든 화면에서 삭제 불가</p>
          </div>
          <div className="rounded-xl border border-slate-500/30 bg-slate-800/60 p-4 text-sm leading-relaxed text-slate-100/90">
            <p className="mb-1.5 text-base font-bold text-slate-200">C등급</p>
            <p className="text-white/75">조회만 가능. 관리자 등록·삭제 불가</p>
          </div>
        </div>

        {!canRegisterAdmin ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-6 text-center text-sm font-semibold text-rose-100">
            현재 로그인 등급(C)에서는 신규 관리자를 등록할 수 없습니다.
          </div>
        ) : (
          <form onSubmit={handleRegister} className="space-y-5">
            <div className="grid w-full min-w-0 gap-8 lg:grid-cols-[14rem_1fr]">
              <div className="flex flex-col gap-2">
                <span className={labelClass}>프로필 사진 {req}</span>
                <div className="relative mx-auto h-44 w-44 overflow-hidden rounded-2xl border border-white/10 bg-black/30 shadow-inner lg:mx-0">
                  {photoDataUrl ? (
                    <img src={photoDataUrl} alt="미리보기" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-white/30">
                      <ImageIcon size={36} />
                      <span className="px-2 text-center text-xs">첨부</span>
                    </div>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="w-full max-w-[11rem] text-[11px] text-white/55 file:mr-2 file:rounded-lg file:border-0 file:bg-cyan-600/80 file:px-2 file:py-1.5 file:text-[11px] file:font-bold file:text-white"
                  onChange={onPhotoChange}
                />
              </div>

              <div className="min-w-0 w-full space-y-5">
                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-white/40">배정 정보</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className={labelClass}>No.</label>
                      <input type="text" readOnly value={String(nextNo)} className={`${fieldClass} cursor-not-allowed bg-black/40 text-sm text-white/60`} />
                    </div>
                    <div>
                      <label className={labelClass}>관리자등급 {req}</label>
                      <select
                        value={grade}
                        onChange={(e) => setGrade(e.target.value as AdminRegisterGrade)}
                        className={`${fieldClass} cursor-pointer appearance-none text-sm`}
                      >
                        <option value="A" className="bg-slate-900">
                          A등급
                        </option>
                        <option value="B" className="bg-slate-900">
                          B등급
                        </option>
                        <option value="C" className="bg-slate-900">
                          C등급
                        </option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>관리자번호</label>
                      <input
                        type="text"
                        readOnly
                        value={adminNumberPreview}
                        className={`${fieldClass} cursor-not-allowed bg-black/40 text-[10px] leading-snug text-cyan-200/90`}
                      />
                    </div>
                  </div>
                </div>

                <div
                  className={`rounded-2xl border p-4 ${identityVerified ? 'border-emerald-500/35 bg-emerald-500/5' : 'border-amber-500/35 bg-amber-500/5'}`}
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200/90">① 본인 인증</p>
                    {identityVerified ? (
                      <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">인증 완료</span>
                    ) : (
                      <span className="text-[10px] text-white/45">아이디·비밀번호·핸드폰(등록) 입력 전 필수</span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4">
                    <div className="min-w-0 sm:max-w-[14rem]">
                      <label className={labelClass}>성명 {req}</label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        disabled={identityVerified}
                        className={`${fieldClass} text-sm disabled:opacity-50`}
                        placeholder="실명"
                      />
                    </div>
                    <div className="min-w-0 sm:max-w-[15rem]">
                      <label className={labelClass}>주민번호 {req}</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={residentId}
                        onChange={(e) => setResidentId(formatResidentRegistrationInput(e.target.value))}
                        disabled={identityVerified}
                        className={`${fieldClass} text-sm disabled:opacity-50`}
                        placeholder="13자리"
                        autoComplete="off"
                        maxLength={14}
                      />
                    </div>
                    <div className="min-w-0 sm:max-w-[12rem]">
                      <label className={labelClass}>통신사 {req}</label>
                      <select
                        value={carrier}
                        onChange={(e) => setCarrier(e.target.value)}
                        disabled={identityVerified}
                        className={`${fieldClass} cursor-pointer appearance-none text-sm disabled:opacity-50`}
                      >
                        {ADMIN_REGISTER_CARRIERS.map((c) => (
                          <option key={c} value={c} className="bg-slate-900">
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0 sm:max-w-[14rem]">
                      <label className={labelClass}>핸드폰(인증) {req}</label>
                      <input
                        type="tel"
                        inputMode="tel"
                        value={phone}
                        onChange={(e) => setPhone(formatKoreanPhoneInput(e.target.value))}
                        readOnly={identityVerified}
                        className={`${fieldClass} text-sm read-only:bg-black/35`}
                        placeholder="010-0000-0000"
                        maxLength={13}
                      />
                    </div>
                  </div>
                  {!identityVerified ? (
                    <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-white/10 pt-3">
                      <button
                        type="button"
                        onClick={() => void sendRegisterIdentityAuth()}
                        className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/25"
                      >
                        인증번호 받기
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={regAuthCode}
                        onChange={(e) => setRegAuthCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className="w-28 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-center text-sm tracking-widest text-white outline-none focus:border-amber-500/50"
                        placeholder="6자리"
                        maxLength={6}
                      />
                      <button
                        type="button"
                        onClick={() => void completeRegisterIdentityAuth()}
                        className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500"
                      >
                        본인 인증 완료
                      </button>
                    </div>
                  ) : null}
                </div>

                <div
                  className={`rounded-2xl border p-4 transition-opacity ${identityVerified ? 'border-cyan-500/35 bg-cyan-500/5 opacity-100' : 'border-white/10 bg-black/15 opacity-50'}`}
                >
                  <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-cyan-200/80">② 로그인 정보 (본인 인증 후)</p>
                  <div className="grid gap-3 md:grid-cols-3">
                    <div>
                      <label className={labelClass}>아이디 {req}</label>
                      <input
                        type="text"
                        autoComplete="off"
                        value={registerLoginId}
                        onChange={(e) => setRegisterLoginId(e.target.value.replace(/[^a-zA-Z0-9._-]/g, ''))}
                        disabled={!identityVerified}
                        className={`${fieldClass} text-sm disabled:cursor-not-allowed`}
                        placeholder="4~32자 영문·숫자"
                        maxLength={32}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>비밀번호 {req}</label>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={registerPassword}
                        onChange={(e) => setRegisterPassword(e.target.value)}
                        disabled={!identityVerified}
                        className={`${fieldClass} text-sm disabled:cursor-not-allowed`}
                        placeholder="8자 이상"
                      />
                    </div>
                    <div>
                      <label className={labelClass}>비밀번호 확인 {req}</label>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={registerPassword2}
                        onChange={(e) => setRegisterPassword2(e.target.value)}
                        disabled={!identityVerified}
                        className={`${fieldClass} text-sm disabled:cursor-not-allowed`}
                        placeholder="재입력"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-white/40">③ 이메일 · 주소</p>
                  <div className="mb-3">
                    <span className="mb-1.5 block text-[10px] font-bold text-white/45">이메일 (선택)</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex shrink-0 rounded-lg border border-white/10 bg-black/30 p-0.5">
                        <button
                          type="button"
                          onClick={() => setEmailInputMode('direct')}
                          className={`rounded-md px-2 py-1 text-[10px] font-bold ${emailInputMode === 'direct' ? 'bg-cyan-600 text-white' : 'text-white/55'}`}
                        >
                          직접
                        </button>
                        <button
                          type="button"
                          onClick={() => setEmailInputMode('select')}
                          className={`rounded-md px-2 py-1 text-[10px] font-bold ${emailInputMode === 'select' ? 'bg-cyan-600 text-white' : 'text-white/55'}`}
                        >
                          선택
                        </button>
                      </div>
                      {emailInputMode === 'direct' ? (
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className={`min-h-[40px] min-w-[12rem] flex-1 ${fieldClass} text-sm`}
                          autoComplete="email"
                        />
                      ) : (
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                          <input
                            type="text"
                            value={emailLocal}
                            onChange={(e) => setEmailLocal(e.target.value)}
                            className="min-h-[40px] min-w-[8rem] flex-1 rounded-xl border border-white/10 bg-black/20 px-2 text-sm text-white outline-none focus:border-cyan-500"
                            autoComplete="off"
                          />
                          <span className="text-white/40">@</span>
                          <select
                            value={emailDomain}
                            onChange={(e) => setEmailDomain(e.target.value)}
                            className="min-h-[40px] rounded-xl border border-white/10 bg-black/20 px-2 text-sm text-white outline-none focus:border-cyan-500"
                          >
                            {EMAIL_DOMAIN_OPTIONS.map((d) => (
                              <option key={d} value={d} className="bg-slate-900">
                                {d}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[7rem_1fr]">
                    <div>
                      <label className={labelClass}>우편번호</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={postcode}
                        onChange={(e) => setPostcode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                        className={`${fieldClass} text-sm`}
                        placeholder="5자리 · 검색 시 자동"
                        maxLength={5}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={labelClass}>도로명·지번 주소 {req}</label>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openAddressSearch('register')}
                          className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 text-[11px] font-bold text-cyan-200"
                        >
                          <MapPin size={14} />
                          주소검색
                        </button>
                        <span
                          className={`min-h-10 min-w-0 flex-1 truncate rounded-xl border border-white/10 px-2 py-2 text-left text-xs ${
                            addressRoad.trim() ? 'bg-black/25 text-white/75' : 'bg-black/15 text-white/30'
                          }`}
                        >
                          {addressRoad.trim() ? addressRoad : '다음 우편번호 검색으로 입력'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3">
                    <label className={labelClass}>나머지 주소 (상세)</label>
                    <input
                      type="text"
                      value={addressExtra}
                      onChange={(e) => setAddressExtra(e.target.value)}
                      className={`${fieldClass} text-sm`}
                      placeholder="동·호수, 건물명 등"
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-white/10 pt-2">
                  <button
                    type="submit"
                    className="rounded-xl bg-cyan-600 px-10 py-3 text-sm font-bold text-white shadow-lg shadow-cyan-500/25 hover:bg-cyan-500"
                  >
                    관리자 등록
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </section>

      <AdminBankDepositSettingsCard adminGrade={adminGrade} />

      <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-6 shadow-xl">
        <div className="mb-4 flex flex-col gap-4 border-b border-white/5 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="flex items-center gap-2 text-lg font-bold text-white">
            <ShieldCheck size={22} className="text-violet-400" />
            관리자정보
          </h3>
          <div className="relative w-full sm:max-w-xs">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              type="search"
              value={infoSearch}
              onChange={(e) => setInfoSearch(e.target.value)}
              placeholder="이름, 아이디, 번호, 관리자번호, 우편번호, 주소…"
              className="w-full rounded-xl border border-white/10 bg-black/20 py-2.5 pl-9 pr-3 text-xs text-white outline-none placeholder:text-white/25 focus:border-cyan-500/50"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/5">
          <table className="w-full min-w-[960px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-black/20 text-[10px] font-bold uppercase tracking-wide text-white/50">
                <th className="px-2 py-3">No.</th>
                <th className="px-2 py-3">등급</th>
                <th className="px-2 py-3">아이디</th>
                <th className="px-2 py-3">관리자번호</th>
                <th className="px-2 py-3">성명</th>
                <th className="px-2 py-3">통신사</th>
                <th className="px-2 py-3">주민번호</th>
                <th className="px-2 py-3">핸드폰</th>
                <th className="px-2 py-3">우편</th>
                <th className="px-2 py-3">주소</th>
                <th className="px-2 py-3">사진</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-white/35">
                    {rows.length === 0 ? '등록된 관리자가 없습니다. 위에서 등록해 주세요.' : '검색 결과가 없습니다.'}
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => (
                  <tr
                    key={r.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openDetail(r)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') openDetail(r);
                    }}
                    className="cursor-pointer border-b border-white/5 text-white/85 hover:bg-cyan-500/10"
                  >
                    <td className="px-2 py-3 text-white/60">{r.no}</td>
                    <td className="px-2 py-3">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          r.grade === 'A'
                            ? 'bg-amber-500/20 text-amber-200'
                            : r.grade === 'B'
                              ? 'bg-cyan-500/20 text-cyan-200'
                              : 'bg-slate-500/25 text-slate-200'
                        }`}
                      >
                        {r.grade}등급
                      </span>
                    </td>
                    <td className="max-w-[72px] truncate px-2 py-3 text-[10px] text-white/90" title={r.loginId || ''}>
                      {r.loginId || '—'}
                    </td>
                    <td className="max-w-[120px] truncate px-2 py-3 text-[10px] text-cyan-200/90" title={r.adminNumber}>
                      {r.adminNumber}
                    </td>
                    <td className="px-2 py-3 font-bold text-white">{r.name}</td>
                    <td className="max-w-[56px] truncate px-2 py-3 text-[10px] text-white/65" title={r.carrier}>
                      {r.carrier || '—'}
                    </td>
                    <td className="px-2 py-3 text-white/50">{maskResidentId(r.residentId)}</td>
                    <td className="px-2 py-3 text-white/70">{r.phone || '—'}</td>
                    <td className="px-2 py-3 text-white/55">{r.postcode || '—'}</td>
                    <td className="max-w-[160px] px-2 py-3 text-white/60" title={r.address}>
                      <span className="line-clamp-2">{r.address || '미등록'}</span>
                    </td>
                    <td className="px-2 py-3">
                      {r.photoDataUrl ? (
                        <div className="h-10 w-10 overflow-hidden rounded-lg border border-white/10">
                          <img src={r.photoDataUrl} alt="" className="h-full w-full object-cover" />
                        </div>
                      ) : (
                        <span className="text-white/30">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {canUseServerOps ? (
        <section className="rounded-2xl border border-cyan-400/20 bg-gradient-to-br from-cyan-950/20 via-slate-900/55 to-slate-900/60 p-6 shadow-xl sm:p-8">
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-cyan-400/15 pb-3">
            <h3 className="flex items-center gap-2 text-2xl font-bold text-white">
              <ServerCog size={22} className="text-cyan-300" />
              서버 운영 버튼
            </h3>
            <span className="rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-sm font-bold uppercase tracking-wider text-cyan-100/90">
              DB OPS
            </span>
          </div>
          <p className="mb-4 text-base leading-relaxed text-white/60">
            버튼을 누르면 명령이 복사됩니다. 서버 SSH 터미널에 붙여넣기 후 실행하세요. (A등급·시스템 설정 권한)
          </p>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {OPS_COMMANDS.map((item) => (
              <div key={item.key} className="rounded-xl border border-white/10 bg-black/25 p-3">
                <button
                  type="button"
                  onClick={() => void copyCommand(item.command)}
                  className="mb-2 inline-flex items-center gap-2 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-3 py-2 text-base font-bold text-cyan-100 hover:bg-cyan-500/25"
                >
                  <ClipboardCopy size={14} />
                  {item.label}
                </button>
                <p className="break-all rounded-lg border border-white/10 bg-black/35 px-3 py-2.5 text-sm text-white/65">{item.command}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <AdminAccessPermissionSection adminGrade={adminGrade} />

      {/* 상세 모달 */}
      {detailDraft && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
              <h4 className="text-lg font-bold text-white">관리자정보 상세</h4>
              <button type="button" onClick={closeDetail} className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white" aria-label="닫기">
                <X size={20} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {(canRegisterAdmin || canDeleteAdmin) && (
                <div className="flex flex-wrap gap-2">
                  {canRegisterAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (detailEditing && detailId) {
                          const orig = rows.find((x) => x.id === detailId);
                          if (orig) setDetailDraft({ ...orig });
                          setDetailEditing(false);
                        } else {
                          setDetailEditing(true);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-white hover:bg-white/10"
                    >
                      <Pencil size={14} />
                      {detailEditing ? '편집 취소' : '수정'}
                    </button>
                  ) : null}
                  {canDeleteAdmin ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(detailDraft)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20"
                    >
                      <Trash2 size={14} />
                      삭제
                    </button>
                  ) : null}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className={labelClass}>No.</span>
                  <p className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-white/80">{detailDraft.no}</p>
                </div>
                <div>
                  <span className={labelClass}>등급</span>
                  {detailEditing && canRegisterAdmin ? (
                    <select
                      value={detailDraft.grade}
                      onChange={(e) => setDetailDraft({ ...detailDraft, grade: e.target.value as AdminRegisterGrade })}
                      className={fieldClass}
                    >
                      <option value="A">A등급</option>
                      <option value="B">B등급</option>
                      <option value="C">C등급</option>
                    </select>
                  ) : (
                    <p className="rounded-lg border border-white/10 bg-black/30 px-3 py-2">{detailDraft.grade}등급</p>
                  )}
                </div>
                <div>
                  <span className={labelClass}>관리자번호</span>
                  <p className="break-all rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-[10px] text-cyan-200/90">{detailDraft.adminNumber}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="min-w-0">
                  <span className={labelClass}>로그인 아이디</span>
                  {detailEditing && canRegisterAdmin ? (
                    <input
                      className={fieldClass}
                      value={detailDraft.loginId}
                      onChange={(e) =>
                        setDetailDraft({ ...detailDraft, loginId: e.target.value.replace(/[^a-zA-Z0-9._-]/g, '') })
                      }
                      maxLength={32}
                    />
                  ) : (
                    <p className="break-all rounded-lg border border-white/10 bg-black/30 px-2 py-2 text-sm text-white/85">
                      {detailDraft.loginId || '—'}
                    </p>
                  )}
                </div>
                <div className="min-w-0">
                  <span className={labelClass}>통신사</span>
                  {detailEditing && canRegisterAdmin ? (
                    <select
                      className={fieldClass}
                      value={detailDraft.carrier || ADMIN_REGISTER_CARRIERS[0]}
                      onChange={(e) => setDetailDraft({ ...detailDraft, carrier: e.target.value })}
                    >
                      {ADMIN_REGISTER_CARRIERS.map((c) => (
                        <option key={c} value={c} className="bg-slate-900">
                          {c}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="rounded-lg border border-white/10 bg-black/30 px-2 py-2 text-sm text-white/80">{detailDraft.carrier || '—'}</p>
                  )}
                </div>
                <div className="min-w-0">
                  <span className={labelClass}>우편번호</span>
                  {detailEditing && canRegisterAdmin ? (
                    <input
                      className={fieldClass}
                      inputMode="numeric"
                      value={detailDraft.postcode || ''}
                      onChange={(e) =>
                        setDetailDraft({
                          ...detailDraft,
                          postcode: e.target.value.replace(/\D/g, '').slice(0, 5),
                        })
                      }
                      maxLength={5}
                    />
                  ) : (
                    <p className="rounded-lg border border-white/10 bg-black/30 px-2 py-2 text-sm text-white/80">{detailDraft.postcode || '—'}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="min-w-0">
                  <span className={labelClass}>성명</span>
                  {detailEditing ? (
                    <input className={fieldClass} value={detailDraft.name} onChange={(e) => setDetailDraft({ ...detailDraft, name: e.target.value })} />
                  ) : (
                    <p className="break-words rounded-lg border border-white/10 bg-black/30 px-2 py-2 text-sm text-white">{detailDraft.name}</p>
                  )}
                </div>
                <div className="min-w-0">
                  <span className={labelClass}>주민번호</span>
                  {detailEditing ? (
                    <input
                      className={fieldClass}
                      value={detailDraft.residentId}
                      onChange={(e) =>
                        setDetailDraft({ ...detailDraft, residentId: formatResidentRegistrationInput(e.target.value) })
                      }
                    />
                  ) : (
                    <p className="rounded-lg border border-white/10 bg-black/30 px-2 py-2 text-[11px] text-white/70">{maskResidentId(detailDraft.residentId)}</p>
                  )}
                </div>
                <div className="min-w-0">
                  <span className={labelClass}>핸드폰</span>
                  {detailEditing ? (
                    <input
                      className={fieldClass}
                      value={detailDraft.phone}
                      onChange={(e) => setDetailDraft({ ...detailDraft, phone: formatKoreanPhoneInput(e.target.value) })}
                    />
                  ) : (
                    <p className="break-words rounded-lg border border-white/10 bg-black/30 px-2 py-2 text-sm text-white/80">{detailDraft.phone || '—'}</p>
                  )}
                </div>
              </div>

              <div>
                <span className={labelClass}>이메일 · 주소</span>
                <div className="mt-1 flex flex-col gap-3 md:flex-row md:items-stretch">
                  <div className="min-w-0 shrink-0 md:w-[38%]">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-white/45">이메일</span>
                    {detailEditing ? (
                      <input
                        type="email"
                        className={fieldClass}
                        value={detailDraft.email}
                        onChange={(e) => setDetailDraft({ ...detailDraft, email: e.target.value })}
                        placeholder="name@example.com"
                        autoComplete="email"
                      />
                    ) : (
                      <p className="break-all rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 text-sm leading-relaxed text-white/85">
                        {detailDraft.email || '—'}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-white/45">주소</span>
                    {!detailEditing ? (
                      <div className="rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 text-sm leading-relaxed text-white/90 [overflow-wrap:anywhere] break-words whitespace-pre-wrap">
                        {combineAddress(detailDraft.addressRoad, detailDraft.addressExtra) || detailDraft.address || '미입력'}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap gap-2 sm:flex-row sm:items-stretch">
                          <button
                            type="button"
                            onClick={() => openAddressSearch('detail')}
                            className="flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
                          >
                            <MapPin size={14} />
                            주소 검색
                          </button>
                          <input
                            type="text"
                            readOnly
                            value={detailDraft.addressRoad}
                            className={`min-h-[42px] min-w-0 flex-1 ${fieldClass} bg-black/35 text-white/75`}
                            placeholder="검색 시 자동 입력"
                          />
                          <input
                            type="text"
                            value={detailDraft.addressExtra}
                            onChange={(e) => setDetailDraft({ ...detailDraft, addressExtra: e.target.value })}
                            className={`min-h-[42px] min-w-0 flex-1 sm:max-w-[45%] ${fieldClass}`}
                            placeholder="나머지 주소"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {canRegisterAdmin ? (
              <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-4">
                <p className="mb-3 text-xs font-bold text-violet-200">핸드폰 번호 변경 (인증 방식 선택)</p>
                <div className="mb-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPhoneChangeTab('sms')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold ${phoneChangeTab === 'sms' ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/70'}`}
                  >
                    핸드폰 인증
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhoneChangeTab('email')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold ${phoneChangeTab === 'email' ? 'bg-violet-600 text-white' : 'bg-white/10 text-white/70'}`}
                  >
                    이메일 인증
                  </button>
                </div>

                {phoneChangeTab === 'sms' ? (
                  <div className="space-y-2 text-xs">
                    <input
                      className={fieldClass}
                      value={smsNewPhone}
                      onChange={(e) => setSmsNewPhone(e.target.value)}
                      placeholder="새 핸드폰 번호"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={sendSmsDemo} className="rounded-lg bg-white/10 px-3 py-2 font-bold text-white hover:bg-white/15">
                        인증번호 발송
                      </button>
                      <input
                        className={`max-w-[140px] ${fieldClass}`}
                        value={smsCode}
                        onChange={(e) => setSmsCode(e.target.value)}
                        placeholder="인증번호"
                      />
                      <button type="button" onClick={applySmsPhoneChange} className="rounded-lg bg-emerald-600/80 px-3 py-2 font-bold text-white hover:bg-emerald-500">
                        변경 적용
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 text-xs">
                    <input
                      className={fieldClass}
                      type="email"
                      value={emailForVerify}
                      onChange={(e) => setEmailForVerify(e.target.value)}
                      placeholder="인증용 이메일"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={sendEmailDemo} className="rounded-lg bg-white/10 px-3 py-2 font-bold text-white hover:bg-white/15">
                        이메일 인증번호 발송
                      </button>
                      <input
                        className={`max-w-[140px] ${fieldClass}`}
                        value={emailCode}
                        onChange={(e) => setEmailCode(e.target.value)}
                        placeholder="이메일 인증번호"
                      />
                    </div>
                    <input
                      className={fieldClass}
                      value={emailNewPhone}
                      onChange={(e) => setEmailNewPhone(e.target.value)}
                      placeholder="변경할 핸드폰 번호"
                    />
                    <button type="button" onClick={applyEmailPhoneChange} className="rounded-lg bg-emerald-600/80 px-3 py-2 font-bold text-white hover:bg-emerald-500">
                      이메일 인증 후 번호 반영
                    </button>
                  </div>
                )}
              </div>
              ) : null}

              {detailDraft.photoDataUrl && (
                <div>
                  <span className={labelClass}>사진</span>
                  <div className="h-32 w-32 overflow-hidden rounded-xl border border-white/10">
                    <img src={detailDraft.photoDataUrl} alt="" className="h-full w-full object-cover" />
                  </div>
                </div>
              )}

              <p className="text-[10px] text-white/35">등록일: {new Date(detailDraft.registeredAt).toLocaleString('ko-KR')}</p>
            </div>

            <div className="flex shrink-0 justify-end gap-2 border-t border-white/10 px-5 py-4">
              <button type="button" onClick={closeDetail} className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-bold text-white/80 hover:bg-white/10">
                닫기
              </button>
              {detailEditing && canRegisterAdmin && (
                <button type="button" onClick={saveDetail} className="rounded-xl bg-cyan-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-cyan-500">
                  저장
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 삭제 확인 */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center bg-black/75 p-4" role="alertdialog">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl">
            <p className="text-center text-sm font-bold text-white">정말로 삭제 하시겠습니까?</p>
            <p className="mt-2 text-center text-xs text-white/50">{deleteTarget.name} · {deleteTarget.adminNumber}</p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-w-[100px] rounded-xl border border-white/20 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10"
              >
                아니오
              </button>
              <button type="button" onClick={confirmDelete} className="min-w-[100px] rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-500">
                네
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
