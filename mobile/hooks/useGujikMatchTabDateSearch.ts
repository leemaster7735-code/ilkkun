import { useCallback, useState } from 'react';

export function useGujikMatchTabDateSearch() {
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
