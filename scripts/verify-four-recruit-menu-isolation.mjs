#!/usr/bin/env node
/**
 * 구인·구직·일당·아르바이트·심부름·상품경매·부동산·커뮤니티·맛대맛 — 메뉴 100% 독립 검증.
 *
 * 원칙:
 * - 로그인(auth)·httpClient 등 플랫폼만 공용.
 * - 로그인 이후 메뉴 데이터·목록갱신·삭제차단·매칭 HTTP·repo 진입은 services/<menu>/* 만.
 * - 메뉴 폴더 간 services import 금지.
 * - LEGACY 공유 모듈(recruit/shared, matchHistory, jobsRepo 등) import 금지.
 *
 * 경계 파일(*RepoAccess / *ChatStore / *ChatService / *Platform / *MatchHttp)만 인프라 경유 허용.
 *
 * 루트: npm run verify:four-recruit-menu-isolation
 */
import fs from 'node:fs';
import path from 'node:path';
import { getMonorepoRoot } from './lib/contractArrayKeys.mjs';

const root = getMonorepoRoot();
const mobile = path.join(root, 'mobile');

/** id = services/<id>, components = components 하위 상대경로 */
const MENUS = [
  { id: 'guin', components: ['guin'] },
  { id: 'gujik', components: ['gujik'] },
  { id: 'daily', components: ['daily'] },
  { id: 'alba', components: ['alba'] },
  { id: 'errand', components: ['mobile/errand'] },
  { id: 'auction', components: ['mobile/auction'] },
  { id: 'storeTransfer', components: ['mobile/store'] },
  { id: 'community', components: ['community'] },
  { id: 'matdaemat', components: ['matdaemat'] },
];

/** components/<dir> 상대 import 탐지용 — dir 마지막 세그먼트 */
const COMPONENT_DIR_SEGMENTS = {
  guin: 'guin',
  gujik: 'gujik',
  daily: 'daily',
  alba: 'alba',
  errand: 'errand',
  auction: 'auction',
  storeTransfer: 'store',
  community: 'community',
  matdaemat: 'matdaemat',
};

const FORBIDDEN_PATTERNS = [
  { re: /@ilkkun\/api\/contract\/recruitUiCanonical/, label: '@ilkkun/api/contract/recruitUiCanonical' },
  { re: /services\/matchHistory\//, label: 'services/matchHistory/' },
  { re: /services\/recruitMenu\//, label: 'services/recruitMenu/' },
  { re: /recruitMenuRules\//, label: 'recruitMenuRules/' },
  { re: /components\/recruit\/shared\//, label: 'components/recruit/shared/' },
  { re: /common\/chat\/ChatWindow/, label: 'common/chat/ChatWindow' },
  { re: /services\/chat\/recruitMatchChatPayload/, label: 'services/chat/recruitMatchChatPayload' },
  { re: /\bjobsRepo\b/, label: 'jobsRepo' },
  { re: /(?:services\/jobs\/|\.\.\/jobs\/)/, label: 'services/jobs/' },
  { re: /(?:services\/api\/recruitMatchHttp|\.\.\/api\/recruitMatchHttp)/, label: 'services/api/recruitMatchHttp' },
  {
    re: /from ['"](?:[^'"]*services\/repositories|\.\.\/repositories)['"]/,
    label: 'services/repositories barrel',
  },
  {
    re: /(?:services\/chat\/tradeChatStore|\.\.\/chat\/tradeChatStore)/,
    label: 'services/chat/tradeChatStore',
  },
  {
    re: /(?:services\/chat\/chatService|\.\.\/chat\/chatService)/,
    label: 'services/chat/chatService',
  },
  {
    re: /(?:services\/repositories\/chatRepo|\.\.\/repositories\/chatRepo)/,
    label: 'services/repositories/chatRepo',
  },
  {
    re: /(?:services\/payment\/|\.\.\/payment\/)/,
    label: 'services/payment/',
  },
  {
    re: /(?:services\/profile\/|\.\.\/profile\/)/,
    label: 'services/profile/',
  },
  {
    re: /(?:services\/listingFee\/|\.\.\/listingFee)/,
    label: 'services/listingFee/',
  },
  {
    re: /(?:services\/listing\/|\.\.\/listing\/)/,
    label: 'services/listing/',
  },
  {
    re: /(?:services\/listingDuration\/|\.\.\/listingDuration\/)/,
    label: 'services/listingDuration/',
  },
  {
    re: /(?:services\/subPage\/|\.\.\/subPage\/)/,
    label: 'services/subPage/',
  },
];

const GUIN_STYLE_TITLE_BAR_RE = /GuinStyle(?:Single|Detail)TitleBar/;
/** 구인 제외 — 진행건 UI는 메뉴별 *DetailTitleBar / *SingleTitleBar */
const GUIN_STYLE_FORBIDDEN_MENUS = new Set([
  'gujik',
  'daily',
  'alba',
  'errand',
  'auction',
  'storeTransfer',
  'community',
  'matdaemat',
]);

function isBoundaryFile(base) {
  return (
    /RepoAccess\.ts$/.test(base) ||
    /ProfileAccess\.ts$/.test(base) ||
    /ChatStore\.ts$/.test(base) ||
    /ChatService\.ts$/.test(base) ||
    /MatchHttp\.ts$/.test(base) ||
    /Platform\.ts$/i.test(base)
  );
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === 'node_modules' || ent.name === 'dist') continue;
      walk(fp, out);
    } else if (/\.(ts|tsx)$/.test(ent.name)) {
      out.push(fp);
    }
  }
  return out;
}

function checkCrossMenuImport(text, menuId) {
  const hits = [];
  const others = MENUS.map((m) => m.id).filter((m) => m !== menuId);
  for (const other of others) {
    const patterns = [
      new RegExp(`from ['"].*services/${other}/`),
      new RegExp(`import\\(['"].*services/${other}/`),
      new RegExp(`from ['"].*components/${other}/`),
      new RegExp(`import\\(['"].*components/${other}/`),
    ];
    const seg = COMPONENT_DIR_SEGMENTS[other];
    if (seg) {
      patterns.push(new RegExp(`from ['"][^'"]*\\/\\.\\.(?:\\/\\.\\.)*\\/${seg}\\/`));
      patterns.push(new RegExp(`import\\(['"][^'"]*\\/\\.\\.(?:\\/\\.\\.)*\\/${seg}\\/`));
    }
    for (const re of patterns) {
      if (re.test(text)) {
        hits.push(`cross-menu import → ${other}`);
        break;
      }
    }
  }
  return hits;
}

const violations = [];

for (const menu of MENUS) {
  const dirs = [
    path.join(mobile, 'services', menu.id),
    ...menu.components.map((c) => path.join(mobile, 'components', c)),
  ];
  for (const dir of dirs) {
    for (const fp of walk(dir)) {
      const rel = path.relative(mobile, fp).replace(/\\/g, '/');
      const base = path.basename(fp);
      const text = fs.readFileSync(fp, 'utf8');
      const boundary = isBoundaryFile(base);
      for (const { re, label } of FORBIDDEN_PATTERNS) {
        if (boundary) {
          if (
            label === 'services/chat/tradeChatStore' ||
            label === 'services/chat/chatService' ||
            label === 'services/repositories/chatRepo' ||
            label === 'services/repositories barrel' ||
            label === 'jobsRepo' ||
            label === 'services/payment/' ||
            label === 'services/profile/' ||
            label === 'services/listingFee/' ||
            label === 'services/listing/' ||
            label === 'services/listingDuration/'
          ) {
            continue;
          }
        }
        if (re.test(text)) {
          violations.push(`${rel}: forbidden ${label}`);
        }
      }
      for (const msg of checkCrossMenuImport(text, menu.id)) {
        violations.push(`${rel}: ${msg}`);
      }
      if (GUIN_STYLE_FORBIDDEN_MENUS.has(menu.id) && GUIN_STYLE_TITLE_BAR_RE.test(text)) {
        violations.push(`${rel}: forbidden GuinStyle*TitleBar (use menu-specific title bar)`);
      }
    }
  }
}

if (violations.length) {
  console.error('[verify-four-recruit-menu-isolation] FAILED\n');
  for (const v of violations) console.error(' -', v);
  process.exit(1);
}

console.log(
  '[verify-four-recruit-menu-isolation] OK — 9 menus isolated (guin/gujik/daily/alba/errand/auction/storeTransfer/community/matdaemat)',
);
