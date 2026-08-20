import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function rw(rel, fn) {
  const p = path.join(root, rel);
  fn(p, fs.readFileSync(p, 'utf8'), (s) => fs.writeFileSync(p, s, 'utf8'));
}

rw('services/errand/errandListLiveMerge.ts', (_, src, w) => {
  if (!src.includes('mergeErrandListOriginWithLocalPrev')) {
    src = src.replace(
      "import { getErrandOriginListingId } from './errandOriginListingId';\nimport { getItemId }",
      "import { getErrandOriginListingId } from './errandOriginListingId';\nimport { mergeErrandListOriginWithLocalPrev } from './errandListingDisplay';\nimport { getItemId }",
    );
  }
  const oldBlock = `    if (nextApply === 0 && prevStatus === '매칭중') {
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
    return { ...origin };`;
  const newBlock = `    if (nextApply === 0 && prevStatus === '매칭중') {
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
    return mergeErrandListOriginWithLocalPrev(prevOrigin, origin as Record<string, unknown>);`;
  if (!src.includes(oldBlock)) throw new Error('merge block missing');
  w(src.replace(oldBlock, newBlock));
});

rw('components/mobile/errand/ErrandPageMain.tsx', (_, src, w) => {
  if (!src.includes('listReloadHoldUntilRef')) {
    src = src.replace(
      `  const loadDataRef = useRef<(() => void) | null>(null);

  const reloadErrandList = useCallback(async (opts?: { bustLiveCache?: boolean }) => {
    try {`,
      `  const loadDataRef = useRef<(() => void) | null>(null);
  /** 등록 직후 폴링·AI 스캔 reload 가 낙관적 카드를 덮어쓰지 않도록 잠시 억제 */
  const listReloadHoldUntilRef = useRef(0);

  const reloadErrandList = useCallback(async (opts?: { bustLiveCache?: boolean }) => {
    if (Date.now() < listReloadHoldUntilRef.current) return;
    try {`,
    );
    src = src.replace(
      `              const stamped = {
                ...saved,
                _localUpdatedAt: Date.now(),
              } as Record<string, unknown>;`,
      `              listReloadHoldUntilRef.current = Date.now() + 12_000;
              const stamped = {
                ...saved,
                _localUpdatedAt: Date.now(),
              } as Record<string, unknown>;`,
    );
  }
  w(src);
});

rw('components/mobile/errand/ErrandAiAutoDispatchHost.tsx', (_, src, w) => {
  src = src.replace(
    `        if (bust === true && !firstLoad) notifyErrandListRefresh();`,
    `        if (bust === true && !firstLoad) {
          notifyErrandListRefresh(undefined, { skipSameTabRefetch: true });
        }`,
  );
  src = src.replace(
    `    const unsubList = subscribeErrandListRefresh(() => scheduleLoad(true));`,
    `    const unsubList = subscribeErrandListRefresh((detail) => {
      if (detail?.skipSameTabRefetch) return;
      scheduleLoad(true);
    });`,
  );
  w(src);
});

const testPath = path.join(root, 'services/errand/errandListLiveMerge.test.mjs');
let testSrc = fs.readFileSync(testPath, 'utf8');
if (!testSrc.includes('merge keeps local address')) {
  testSrc += `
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
  fs.writeFileSync(testPath, testSrc, 'utf8');
}

console.log('remain patch ok');
