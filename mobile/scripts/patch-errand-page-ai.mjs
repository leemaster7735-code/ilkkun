import fs from 'node:fs';

const pagePath = 'C:/ilkkun/mobile/components/mobile/errand/ErrandPageMain.tsx';
let page = fs.readFileSync(pagePath, 'utf8');
if (!page.includes('listReloadHoldUntilRef')) {
  page = page.replace(
    `  const loadDataRef = useRef<(() => void) | null>(null);

  const reloadErrandList = useCallback(async (opts?: { bustLiveCache?: boolean }) => {
    try {`,
    `  const loadDataRef = useRef<(() => void) | null>(null);
  const listReloadHoldUntilRef = useRef(0);

  const reloadErrandList = useCallback(async (opts?: { bustLiveCache?: boolean }) => {
    if (Date.now() < listReloadHoldUntilRef.current) return;
    try {`,
  );
  page = page.replace(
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
  fs.writeFileSync(pagePath, page);
  console.log('ErrandPageMain patched');
} else {
  console.log('ErrandPageMain already patched');
}

const aiPath = 'C:/ilkkun/mobile/components/mobile/errand/ErrandAiAutoDispatchHost.tsx';
let ai = fs.readFileSync(aiPath, 'utf8');
ai = ai.replace(
  `        if (bust === true && !firstLoad) notifyErrandListRefresh();`,
  `        if (bust === true && !firstLoad) {
          notifyErrandListRefresh(undefined, { skipSameTabRefetch: true });
        }`,
);
ai = ai.replace(
  `    const unsubList = subscribeErrandListRefresh(() => scheduleLoad(true));`,
  `    const unsubList = subscribeErrandListRefresh((detail) => {
      if (detail?.skipSameTabRefetch) return;
      scheduleLoad(true);
    });`,
);
fs.writeFileSync(aiPath, ai);
console.log('ErrandAiAutoDispatchHost patched');

const testPath = 'C:/ilkkun/mobile/services/errand/errandListLiveMerge.test.mjs';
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
  fs.writeFileSync(testPath, testSrc);
  console.log('test extended');
}
