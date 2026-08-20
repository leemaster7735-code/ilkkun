const fs = require('fs');

const WOL = '\uC6D4\uAE09'; // 월급
const YEON = '\uC5F0\uBD09'; // 연봉
const HYUP = '\uD611\uC758'; // 협의
const GUIN = '\uAD6C\uC778'; // 구인
const HEEMANG_YEON = '\uD76C\uB9DD\uC5F0\uBD09'; // 희망연봉

const p = 'components/guin/GuinRegisterModal.tsx';
let t = fs.readFileSync(p, 'utf8');

const stateLine = `const [recruitPayType, setRecruitPayType] = useState<'${WOL}' | '${YEON}' | '${HYUP}'>('${WOL}');`;
const refBlock = `${stateLine}
  /** form re-init 에도 제출 시 선택 급여형태 유지 */
  const recruitPayTypeRef = useRef<'${WOL}' | '${YEON}' | '${HYUP}'>('${WOL}');`;

if (!t.includes('recruitPayTypeRef')) {
  if (!t.includes(stateLine)) {
    console.error('state line not found');
    process.exit(1);
  }
  t = t.replace(
    stateLine + "\n  const registerFormInitKeyRef = useRef('');",
    refBlock + "\n  const registerFormInitKeyRef = useRef('');",
  );
}

if (!t.includes('recruitPayTypeRef.current = recruitPayType')) {
  const initMarker =
    '  // Initialize form — 모달 오픈·편집 대상 변경 시에만 초기화 (작성 중 userName 등으로 급여형태 리셋 방지)\n  useEffect(() => {';
  const altMarker = '  // Initialize form';
  if (t.includes(initMarker)) {
    t = t.replace(
      initMarker,
      `  useEffect(() => {\n    recruitPayTypeRef.current = recruitPayType;\n  }, [recruitPayType]);\n\n${initMarker}`,
    );
  } else {
    const idx = t.indexOf('useEffect(() => {\n    if (!isOpen) {\n      registerFormInitKeyRef.current = \'\'');
    if (idx < 0) {
      console.error('init effect not found');
      process.exit(1);
    }
    t =
      t.slice(0, idx) +
      `useEffect(() => {\n    recruitPayTypeRef.current = recruitPayType;\n  }, [recruitPayType]);\n\n  ` +
      t.slice(idx);
  }
}

const resetOld = `setPayMethod('시급');\n            setRecruitPayType('${WOL}');`;
const resetNew = `setPayMethod('시급');\n            setRecruitPayType('${WOL}');\n            recruitPayTypeRef.current = '${WOL}';`;
if (t.includes(resetOld) && !t.includes(`recruitPayTypeRef.current = '${WOL}';`)) {
  t = t.replace(resetOld, resetNew);
}

const loadOld = `if (initialData.payType === '${YEON}' || initialData.payType === '${HEEMANG_YEON}') setRecruitPayType('${YEON}');
                else if (initialData.payType === '${HYUP}') setRecruitPayType('${HYUP}');
                else setRecruitPayType('${WOL}');`;
const loadNew = `if (initialData.payType === '${YEON}' || initialData.payType === '${HEEMANG_YEON}') { setRecruitPayType('${YEON}'); recruitPayTypeRef.current = '${YEON}'; }
                else if (initialData.payType === '${HYUP}') { setRecruitPayType('${HYUP}'); recruitPayTypeRef.current = '${HYUP}'; }
                else { setRecruitPayType('${WOL}'); recruitPayTypeRef.current = '${WOL}'; }`;
if (t.includes(loadOld)) {
  t = t.replace(loadOld, loadNew);
} else {
  console.warn('edit load block not exact match — check manually');
}

t = t.replace(
  '  }, [isOpen, initialData, mode, pageTitle, isWorker, isDailyPage, userRole, userName]);',
  '  }, [isOpen, initialData, mode, pageTitle]);',
);

const finalOld = `const finalPayType = isDailyPage
          ? '일당'
          : isAlbaPage
            ? payMethod
            : (isRecruitPage || isRecruitRegisterPage
              ? recruitPayType
              : (isPayNegotiable ? '${HYUP}' : '${WOL}'));`;

const finalNew = `const selectedRecruitPayType = recruitPayTypeRef.current || recruitPayType;
        const finalPayType = isDailyPage
          ? '일당'
          : isAlbaPage
            ? payMethod
            : (pageTitle === '${GUIN}'
              ? selectedRecruitPayType
              : (isPayNegotiable ? '${HYUP}' : '${WOL}'));`;

if (t.includes('selectedRecruitPayType')) {
  console.log('finalPayType already patched');
} else if (t.includes(finalOld)) {
  t = t.replace(finalOld, finalNew);
} else {
  // looser replace
  const re =
    /const finalPayType = isDailyPage\s*\n\s*\? '일당'\s*\n\s*: isAlbaPage\s*\n\s*\? payMethod\s*\n\s*: \(isRecruitPage \|\| isRecruitRegisterPage\s*\n\s*\? recruitPayType\s*\n\s*: \(isPayNegotiable \? '협의' : '월급'\)\);/;
  if (!re.test(t)) {
    console.error('finalPayType block not found');
    const i = t.indexOf('const finalPayType = isDailyPage');
    console.error(t.slice(i, i + 280));
    process.exit(1);
  }
  t = t.replace(re, finalNew);
}

const payAmtOld = `: (isRecruitPage ? (recruitPayType === '${HYUP}' ? '${HYUP}' : amount) : (isPayNegotiable ? '${HYUP}' : amount)),`;
const payAmtNew = `: (pageTitle === '${GUIN}' ? (selectedRecruitPayType === '${HYUP}' ? '${HYUP}' : amount) : (isPayNegotiable ? '${HYUP}' : amount)),`;
if (t.includes(payAmtOld)) {
  t = t.replace(payAmtOld, payAmtNew);
} else if (!t.includes('selectedRecruitPayType ===')) {
  console.warn('payAmount line not exact — check');
}

const btnOld = `onClick={() => setRecruitPayType(opt)}`;
const btnNew = `onClick={() => {
                                      setRecruitPayType(opt);
                                      recruitPayTypeRef.current = opt;
                                      if (opt === '${HYUP}') setAmount('');
                                    }}`;
if (t.includes(btnOld)) {
  // only first occurrence in recruit section — replaceAll would hit nothing else usually
  t = t.replace(btnOld, btnNew);
}

fs.writeFileSync(p, t, 'utf8');

const u = fs.readFileSync(p, 'utf8');
console.log({
  ref: u.includes('recruitPayTypeRef'),
  selected: u.includes('selectedRecruitPayType'),
  pageTitleGuin: u.includes(`pageTitle === '${GUIN}'`),
  depsNarrow: u.includes('}, [isOpen, initialData, mode, pageTitle]);'),
  btn: u.includes('recruitPayTypeRef.current = opt'),
  koreanOk: u.includes(WOL) && u.includes(YEON) && u.includes(HYUP) && !u.includes('????'),
});
