const norm = (v: unknown) => String(v ?? '').trim();

/** 일당 탭: 일당·희망일당·고용형태 일당. 아르바이트·임시직은 일당 탭에서 제외(급여 유형만 일당인 경우 방지). */
export function isListingDailyWage(item: { payType?: string; employmentType?: string }): boolean {
    const pay = norm(item?.payType);
    const emp = norm(item?.employmentType);
    if (emp === '아르바이트' || emp === '임시직') return false;
    return pay === '일당' || pay === '희망일당' || emp === '일당';
}

/** 아르바이트 탭: 일당형과 상호 배타. 임시직은 시급·희망시급·주급일 때만(월급 정규에 가까운 건 구인 탭 유지). */
export function isListingAlba(item: { payType?: string; employmentType?: string }): boolean {
    const pay = norm(item?.payType);
    const emp = norm(item?.employmentType);
    if (pay === '일당' || pay === '희망일당' || emp === '일당') return false;
    if (emp === '아르바이트') return true;
    if (emp === '임시직') return pay === '시급' || pay === '희망시급' || pay === '주급';
    return pay === '시급' || pay === '희망시급';
}
