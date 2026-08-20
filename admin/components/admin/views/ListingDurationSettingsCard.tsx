import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange, Save } from 'lucide-react';
import { listingVatWonFromSupply, listingTotalWithVatFromSupply } from '@ilkkun/api';
import { adminAlert } from '../../../utils/adminDialog';
import {
  LISTING_CATEGORY_KEYS,
  type CategoryListingRule,
  type ListingCategoryKey,
  defaultCategoryRules,
  getCategoryListingRules,
  setCategoryListingRulesFull,
  subscribeListingDuration,
} from '../../../services/listingDuration/listingDurationStore';
import {
  fetchListingCategoryRulesFromServer,
  saveListingCategoryRulesToServer,
} from '../../../services/listingFee/listingCategoryRulesApi';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

const LABELS: Record<ListingCategoryKey, string> = {
  구인: '구인',
  구직: '구직',
  일당: '일당',
  아르바이트: '아르바이트',
  부동산: '부동산',
  상품판매: '상품판매',
  [ERRAND_CATEGORY_CANONICAL as ListingCategoryKey]: ERRAND_CATEGORY_CANONICAL,
};

function digitsOnly(s: string): string {
  return s.replace(/\D/g, '');
}

function formatCommaWon(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString('ko-KR');
}

export default function ListingDurationSettingsCard() {
  const [draft, setDraft] = useState<Record<ListingCategoryKey, CategoryListingRule>>(() =>
    getCategoryListingRules(),
  );

  useEffect(() => {
    const syncLocal = () => setDraft(getCategoryListingRules());
    syncLocal();
    void (async () => {
      const remote = await fetchListingCategoryRulesFromServer();
      if (remote) {
        setCategoryListingRulesFull(remote);
        setDraft(remote);
      }
    })();
    return subscribeListingDuration(syncLocal);
  }, []);

  const vatByKey = useMemo(() => {
    const o = {} as Record<ListingCategoryKey, number>;
    for (const k of LISTING_CATEGORY_KEYS) {
      o[k] = listingVatWonFromSupply(draft[k]?.feeWon ?? 0);
    }
    return o;
  }, [draft]);

  const totalByKey = useMemo(() => {
    const o = {} as Record<ListingCategoryKey, number>;
    for (const k of LISTING_CATEGORY_KEYS) {
      o[k] = listingTotalWithVatFromSupply(draft[k]?.feeWon ?? 0);
    }
    return o;
  }, [draft]);

  const setRow = (key: ListingCategoryKey, patch: Partial<CategoryListingRule>) => {
    setDraft((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  };

  const setFeeFromInput = (key: ListingCategoryKey, raw: string) => {
    const n = digitsOnly(raw);
    const feeWon = n === '' ? 0 : Math.min(1_000_000_000, parseInt(n, 10) || 0);
    setRow(key, { feeWon });
  };

  const saveAll = async () => {
    const base = defaultCategoryRules();
    const next = { ...base };
    for (const k of LISTING_CATEGORY_KEYS) {
      const r = draft[k];
      next[k] = {
        maxDays: r?.maxDays ?? base[k].maxDays,
        feeWon: r?.feeWon ?? base[k].feeWon,
      };
    }
    setCategoryListingRulesFull(next);
    const saved = await saveListingCategoryRulesToServer(next);
    if (saved.ok) {
      await adminAlert('저장되었습니다. 모바일 앱·웹이 다음 동기화 시 동일 등록비가 적용됩니다.', 'success');
      return;
    }
    await adminAlert(
      `로컬에는 저장되었으나 서버 반영에 실패했습니다.\n${saved.message}\n\n` +
        'Nginx·Node API·ILKKUN_ADMIN_TOKEN 설정을 확인해 주세요.',
      'error',
    );
  };

  return (
    <div className="w-full rounded-2xl border border-amber-500/25 bg-slate-900/60 p-6 shadow-xl md:p-8">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
            <CalendarRange size={24} />
          </div>
          <div>
            <h4 className="text-xl font-bold text-white md:text-2xl">모바일 등록 기간 · 등록비</h4>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-white/50">
              구인·구직·일당·아르바이트·부동산·상품판매·{ERRAND_CATEGORY_CANONICAL}별로{' '}
              <span className="text-amber-200/90">시작일 포함 최대 노출 일수</span>와{' '}
              <span className="text-amber-200/90">건당 등록비(공급가, 부가세 제외)</span>를 설정합니다. 부가세는{' '}
              <span className="text-emerald-200/90">10%</span>이며 모바일 신규 등록 시{' '}
              <span className="text-emerald-200/90">공급가+부가세 합계</span>만큼 포인트가 차감됩니다. (수정은 무료){' '}
              <span className="text-violet-200/90">월정액</span> 회원은 월정액 선납에 부가세가 포함된 것으로 보아 글 등록
              결제창에서는 <span className="text-violet-200/90">등록비·부가세 0원</span>입니다. 「전체 저장」 시 서버 DB에
              반영되며 모바일이 <span className="text-cyan-200/90">GET /api/mobile/listing-category-rules</span> 로
              불러옵니다.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={saveAll}
          className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-600 px-6 text-sm font-bold text-white shadow-lg shadow-amber-900/30 transition-colors hover:bg-amber-500 md:self-start"
        >
          <Save size={16} /> 전체 저장
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[960px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 bg-black/25 text-[11px] font-bold uppercase tracking-wide text-white/45">
              <th className="px-3 py-3 md:px-4">구분</th>
              <th className="px-3 py-3 md:px-4">최대 일수 (시작일 포함)</th>
              <th className="px-3 py-3 md:px-4">건당 등록비 (공급가, 원)</th>
              <th className="px-3 py-3 md:px-4">부가세 (10%)</th>
              <th className="px-3 py-3 md:px-4">건당 등록비 합계</th>
            </tr>
          </thead>
          <tbody>
            {LISTING_CATEGORY_KEYS.map((key) => (
              <tr key={key} className="border-b border-white/5 text-white/90">
                <td className="px-3 py-3 font-bold text-white md:px-4">{LABELS[key]}</td>
                <td className="px-3 py-3 md:px-4">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={draft[key]?.maxDays ?? ''}
                      onChange={(e) => setRow(key, { maxDays: parseInt(e.target.value, 10) })}
                      className="h-10 w-24 rounded-lg border border-white/10 bg-black/35 px-3 text-sm font-bold text-white outline-none focus:border-amber-500/50"
                    />
                    <span className="text-white/45">일</span>
                  </div>
                </td>
                <td className="px-3 py-3 md:px-4">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={draft[key]?.feeWon ? formatCommaWon(draft[key].feeWon) : ''}
                      onChange={(e) => setFeeFromInput(key, e.target.value)}
                      placeholder="0"
                      className="h-10 w-36 rounded-lg border border-white/10 bg-black/35 px-3 text-sm font-bold tabular-nums text-white outline-none focus:border-amber-500/50"
                    />
                    <span className="text-white/45">원</span>
                  </div>
                </td>
                <td className="px-3 py-3 tabular-nums text-emerald-200/90 md:px-4">
                  {formatCommaWon(vatByKey[key])}원
                </td>
                <td className="px-3 py-3 font-bold tabular-nums text-amber-100 md:px-4">
                  {formatCommaWon(totalByKey[key])}원
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-white/35">
        상품판매는 기본 7일(광고 기간)입니다. 건당 등록비는 부가세를 제외한 금액만 입력하세요. 서버 저장 실패 시 위
        안내 메시지를 확인하세요.
      </p>
    </div>
  );
}
