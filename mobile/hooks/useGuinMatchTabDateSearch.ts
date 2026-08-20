import { useCallback, useState } from 'react';

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function useGuinMatchTabDateSearch() {
  const today = todayIso();
  const [draftStartDate, setDraftStartDate] = useState(today);
  const [draftEndDate, setDraftEndDate] = useState(today);
  const [appliedStartDate, setAppliedStartDate] = useState(today);
  const [appliedEndDate, setAppliedEndDate] = useState(today);

  const applySearch = useCallback(() => {
    setAppliedStartDate(String(draftStartDate || todayIso()).trim());
    setAppliedEndDate(String(draftEndDate || todayIso()).trim());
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
