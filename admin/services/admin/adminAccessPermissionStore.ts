/**
 * 관리자 접속 권한 — `admin.settings.access-permission-records` 원격 설정 문서.
 * PostgreSQL 저장 시 서버에서 AES-256-GCM 암호화 + 로그인 비밀번호 bcrypt (mobile/server).
 */

import { AdminGrade } from '../../types';
import type { ConfigEnvelope } from '../config/configTypes';
import { getDoc, setDoc, subscribeDoc } from '../config/configStore';

const LEGACY_LS_KEY = 'ilkkun_pc_admin_access_permission_v1';

/** Node `parseDocIdForRemoteDb` 규칙과 동일 */
export const ADMIN_ACCESS_PERMISSION_DOC_ID = 'admin.settings.access-permission-records';

export type AdminAccessPermissionRecord = {
  id: string;
  no: number;
  org: string;
  loginId: string;
  name: string;
  residentId: string;
  phone: string;
  address: string;
  /** bcrypt 해시(서버 정규화) — 레거시 평문은 점진 제거 */
  loginPassword: string;
  grade: AdminGrade;
  createdAtMs: number;
};

type AccessPermDoc = { rows: AdminAccessPermissionRecord[] };

function migrateOneRow(row: Record<string, unknown>): AdminAccessPermissionRecord | null {
  const id = String(row.id || '').trim();
  if (!id) return null;
  const loginId = String(row.loginId || '').trim();
  if (!loginId) return null;
  const g = String(row.grade || '') === AdminGrade.A ? AdminGrade.A : AdminGrade.B;
  return {
    id,
    no: Math.max(0, Math.floor(Number(row.no) || 0)),
    org: String(row.org || '').trim(),
    loginId,
    name: String(row.name || '').trim(),
    residentId: String(row.residentId || '').trim(),
    phone: String(row.phone || '').replace(/\D/g, ''),
    address: String(row.address || '').trim(),
    loginPassword: String(row.loginPassword || ''),
    grade: g,
    createdAtMs: Math.max(0, Math.floor(Number(row.createdAtMs) || 0)),
  };
}

function readRowsFromEnvelope(env: ConfigEnvelope<AccessPermDoc> | null): AdminAccessPermissionRecord[] {
  const rows = env?.data?.rows;
  if (!Array.isArray(rows)) return [];
  const out: AdminAccessPermissionRecord[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const m = migrateOneRow(row as Record<string, unknown>);
    if (m) out.push(m);
  }
  return out.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function migrateLegacyLocalStorageOnce(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(LEGACY_LS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    const rows = parsed
      .map((x) => migrateOneRow(x as Record<string, unknown>))
      .filter((x): x is AdminAccessPermissionRecord => x != null);
    if (rows.length === 0) {
      localStorage.removeItem(LEGACY_LS_KEY);
      return;
    }
    const now = Date.now();
    const env: ConfigEnvelope<AccessPermDoc> = {
      id: ADMIN_ACCESS_PERMISSION_DOC_ID,
      version: 1,
      updatedAt: now,
      data: { rows },
    };
    setDoc(ADMIN_ACCESS_PERMISSION_DOC_ID, env);
    localStorage.removeItem(LEGACY_LS_KEY);
  } catch {
    /* ignore */
  }
}

function persistRows(rows: AdminAccessPermissionRecord[]): void {
  const prev = getDoc<AccessPermDoc>(ADMIN_ACCESS_PERMISSION_DOC_ID);
  const next: ConfigEnvelope<AccessPermDoc> = {
    id: ADMIN_ACCESS_PERMISSION_DOC_ID,
    version: (prev?.version || 0) + 1,
    updatedAt: Date.now(),
    data: { rows },
  };
  setDoc(ADMIN_ACCESS_PERMISSION_DOC_ID, next);
}

export function getAdminAccessPermissionRecords(): AdminAccessPermissionRecord[] {
  if (typeof window === 'undefined') return [];
  migrateLegacyLocalStorageOnce();
  return readRowsFromEnvelope(getDoc<AccessPermDoc>(ADMIN_ACCESS_PERMISSION_DOC_ID));
}

export function subscribeAdminAccessPermission(onChange: () => void): () => void {
  return subscribeDoc(ADMIN_ACCESS_PERMISSION_DOC_ID, onChange);
}

export function findAccessPermissionByLoginId(loginId: string): AdminAccessPermissionRecord | null {
  const q = loginId.trim().toLowerCase();
  if (!q) return null;
  return getAdminAccessPermissionRecords().find((r) => r.loginId.trim().toLowerCase() === q) ?? null;
}

export function nextAccessPermissionNo(): number {
  const rows = getAdminAccessPermissionRecords();
  if (rows.length === 0) return 1;
  return Math.max(...rows.map((r) => r.no)) + 1;
}

export function addAdminAccessPermissionRecord(
  rec: Omit<AdminAccessPermissionRecord, 'id' | 'no' | 'createdAtMs'> & { id?: string; no?: number },
): AdminAccessPermissionRecord {
  const id = rec.id?.trim() || `aap_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const no = rec.no != null && rec.no > 0 ? rec.no : nextAccessPermissionNo();
  const full: AdminAccessPermissionRecord = {
    ...rec,
    id,
    no,
    createdAtMs: Date.now(),
  };
  const all = getAdminAccessPermissionRecords();
  persistRows([full, ...all]);
  return full;
}

export function updateAdminAccessPermissionRecord(id: string, patch: Partial<AdminAccessPermissionRecord>): void {
  const all = getAdminAccessPermissionRecords().map((r) => (r.id === id ? { ...r, ...patch, id: r.id } : r));
  persistRows(all);
}

export function removeAdminAccessPermissionRecord(id: string): void {
  persistRows(getAdminAccessPermissionRecords().filter((r) => r.id !== id));
}
