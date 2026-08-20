import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function patch(file, ...replacements) {
  const p = path.join(root, file);
  let src = fs.readFileSync(p, 'utf8');
  for (const [oldStr, newStr, label] of replacements) {
    if (!src.includes(oldStr)) {
      console.error(`MISSING [${label}] in ${file}`);
      process.exit(1);
    }
    src = src.replace(oldStr, newStr);
  }
  fs.writeFileSync(p, src, 'utf8');
  console.log(`OK ${file}`);
}

patch(
  'services/errand/errandListingDisplay.ts',
  [
    `/** 진행내역 매칭 행에 원글 필드를 합쳐 목록·악수 카드와 동일 UI로 쓸 때 사용 */
export function mergeErrandOriginIntoMatchRow(row: any, origin: any | null | undefined): any {`,
    `const ERRAND_LIST_ORIGIN_LOCAL_KEYS = [
  ...ERRAND_MERGE_PREFER_ORIGIN_KEYS,
  'errandTaskStartDate',
  'errandTaskEndDate',
  'errandTaskTimeAmPm',
  'errandTaskTimeHour',
  'errandTaskTimeMinute',
  'errandReservation',
] as const;

/** 등록 직후 서버 GET 이 주소·일정 필드를 비워 보낼 때 로컬 prev 필드 유지 */
export function mergeErrandListOriginWithLocalPrev(
  prev: Record<string, unknown>,
  server: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...server };
  for (const key of ERRAND_LIST_ORIGIN_LOCAL_KEYS) {
    const sv = server[key];
    const pv = prev[key];
    if (hasMeaningfulMergeValue(sv)) {
      merged[key] = sv;
    } else if (hasMeaningfulMergeValue(pv)) {
      merged[key] = pv;
    }
  }
  merged._localUpdatedAt = Math.max(
    Number(prev._localUpdatedAt || 0),
    Number(server._localUpdatedAt || 0),
  );
  return merged;
}

/** 진행내역 매칭 행에 원글 필드를 합쳐 목록·악수 카드와 동일 UI로 쓸 때 사용 */
export function mergeErrandOriginIntoMatchRow(row: any, origin: any | null | undefined): any {`,
    'export mergeErrandListOriginWithLocalPrev',
  ],
);

patch(
  'services/errand/errandListLiveMerge.ts',
  [
    `import { getErrandOriginListingId } from './errandOriginListingId';
import { getItemId } from '../../components/mobile/utils/itemHelpers';`,
    `import { getErrandOriginListingId } from './errandOriginListingId';
import { mergeErrandListOriginWithLocalPrev } from './errandListingDisplay';
import { getItemId } from '../../components/mobile/utils/itemHelpers';`,
    'import mergeErrandListOriginWithLocalPrev',
  ],
  [
    `    if (nextApply === 0 && prevStatus === '매칭중') {
      return {
        ...origin,
        status: nextStatus === '매칭중' ? '대기중' : origin.status,
        isMatching: false,
        ...patchErrandApplyCount(0),
        _localUpdatedAt: Math.max(
          Number(prevOrigin._localUpdatedAt || 0),
          Number((origin as { _localUpdatedAt?: number })._localUpdatedAt || 0),
        ),
      };
    }
    if (
      localOriginNewer(prevOrigin, origin) ||
      (prevStatus === '매칭중' && nextStatus !== '매칭중')
    ) {
      const keepMatching = prevStatus === '매칭중' && prevApply > 0 && nextApply > 0;
      return {
        ...origin,
        status: keepMatching ? '매칭중' : origin.status,
        errandApplyCount: keepMatching
          ? Math.max(prevApply, nextApply)
          : nextApply || prevApply,
        isMatching: keepMatching ? true : origin.isMatching,
        _localUpdatedAt: Math.max(
          Number(prevOrigin._localUpdatedAt || 0),
          Number((origin as { _localUpdatedAt?: number })._localUpdatedAt || 0),
        ),
      };
    }
    return { ...origin };`,
    `    if (nextApply === 0 && prevStatus === '매칭중') {
      return {
        ...mergeErrandListOriginWithLocalPrev(prevOrigin, origin as Record<string, unknown>),
        status: nextStatus === '매칭중' ? '대기중' : origin.status,
        isMatching: false,
        ...patchErrandApplyCount(0),
      };
    }
    if (
      localOriginNewer(prevOrigin, origin) ||
      (prevStatus === '매칭중' && nextStatus !== '매칭중')
    ) {
      const keepMatching = prevStatus === '매칭중' && prevApply > 0 && nextApply > 0;
      const base = mergeErrandListOriginWithLocalPrev(prevOrigin, origin as Record<string, unknown>);
      return {
        ...base,
        status: keepMatching ? '매칭중' : origin.status,
        errandApplyCount: keepMatching
          ? Math.max(prevApply, nextApply)
          : nextApply || prevApply,
        isMatching: keepMatching ? true : origin.isMatching,
      };
    }
    return mergeErrandListOriginWithLocalPrev(prevOrigin, origin as Record<string, unknown>);`,
    'merge branches',
  ],
);

patch(
  'components/mobile/errand/ErrandPageMain.tsx',
  [
    `  const loadDataRef = useRef<(() => void) | null>(null);

  const reloadErrandList = useCallback(async (opts?: { bustLiveCache?: boolean }) => {
    try {`,
    `  const loadDataRef = useRef<(() => void) | null>(null);
  /** 등록 직후 폴링·AI 스캔 reload 가 낙관적 카드를 덮어쓰지 않도록 잠시 억제 */
  const listReloadHoldUntilRef = useRef(0);

  const reloadErrandList = useCallback(async (opts?: { bustLiveCache?: boolean }) => {
    if (Date.now() < listReloadHoldUntilRef.current) return;
    try {`,
    'reload hold ref',
  ],
  [
    `              const stamped = {
                ...saved,
                _localUpdatedAt: Date.now(),
              } as Record<string, unknown>;
              setItems((prev) => {`,
    `              listReloadHoldUntilRef.current = Date.now() + 12_000;
              const stamped = {
                ...saved,
                _localUpdatedAt: Date.now(),
              } as Record<string, unknown>;
              setItems((prev) => {`,
    'register hold stamp',
  ],
);

patch(
  'components/mobile/errand/ErrandAiAutoDispatchHost.tsx',
  [
    `        if (bust === true && !firstLoad) notifyErrandListRefresh();`,
    `        if (bust === true && !firstLoad) {
          notifyErrandListRefresh(undefined, { skipSameTabRefetch: true });
        }`,
    'notify skip',
  ],
  [
    `    const unsubList = subscribeErrandListRefresh(() => scheduleLoad(true));`,
    `    const unsubList = subscribeErrandListRefresh((detail) => {
      if (detail?.skipSameTabRefetch) return;
      scheduleLoad(true);
    });`,
    'subscribe skip',
  ],
);

const testPath = path.join(root, 'services/errand/errandListLiveMerge.test.mjs');
let testSrc = fs.readFileSync(testPath, 'utf8');
const extraTest = `
test('merge keeps local address when server row is sparse after register', () => {
  const prev = [
    {
      id: 'new-2',
      category: '심부름',
      type: 'posting',
      name: '테스트',
      status: '대기중',
      errandDepartureRoad: '서울특별시 강남구',
      errandDestinationRoad: '서울특별시 서초구',
      _localUpdatedAt: Date.now(),
    },
  ];
  const serverOrigins = [
    { id: 'new-2', category: '심부름', type: 'posting', name: '테스트', status: '대기중' },
  ];
  const merged = mergeErrandListOriginsWithMatchHistories(serverOrigins, prev, []);
  const row = merged.find((r) => String(r.id) === 'new-2');
  assert.equal(String(row?.errandDepartureRoad), '서울특별시 강남구');
  assert.equal(String(row?.errandDestinationRoad), '서울특별시 서초구');
});
`;
if (!testSrc.includes('merge keeps local address')) {
  testSrc = testSrc.trimEnd() + extraTest;
  fs.writeFileSync(testPath, testSrc, 'utf8');
  console.log('OK errandListLiveMerge.test.mjs');
}

console.log('patch-errand-register-flash done');
