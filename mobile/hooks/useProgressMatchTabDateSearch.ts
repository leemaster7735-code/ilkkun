import { useCallback, useState } from 'react';

/** 진행 탭(부동산·경매·임대·심부름) 날짜 검색 상태 */
export function useProgressMatchTabDateSearch() {
  const [draftStartDate, setDraftStartDate] = useState('');
  const [draftEndDate, setDraftEndDate] = useState('');
  const [appliedStartDate, setAppliedStartDate] = useState('');
  const [appliedEndDate, setAppliedEndDate] = useState('');

  const applySearch = useCallback(() => {
    setAppliedStartDate(String(draftStartDate || '').trim());
    setAppliedEndDate(String(draftEndDate || '').trim());
  }, [draftStartDate, draftEndDate]);

  return {
    draftStartDate,
    draftEndDate,
    setDraftStartDate,
    setDraftEndDate,
    appliedStartDate,
    appliedEndDate,
    applySearch,
  };
}
