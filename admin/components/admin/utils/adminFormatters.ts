/** 실시간매칭·완료조회 등 — `2024년 04월 20일 월요일 21시 48분 25초` 형식 */
export function formatKoreanDetailedDateTime(isoString: string): string {
    if (!isoString) return '';
    try {
        const d = new Date(isoString);
        if (Number.isNaN(d.getTime())) return isoString;
        const days = ['일', '월', '화', '수', '목', '금', '토'];
        const YYYY = d.getFullYear();
        const MM = String(d.getMonth() + 1).padStart(2, '0');
        const DD = String(d.getDate()).padStart(2, '0');
        const day = days[d.getDay()];
        const HH = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        const ss = String(d.getSeconds()).padStart(2, '0');
        return `${YYYY}년 ${MM}월 ${DD}일 ${day}요일 ${HH}시 ${mm}분 ${ss}초`;
    } catch {
        return isoString;
    }
}

export const formatFullDateTime = (isoString: string) => {
    if (!isoString) return '';
    try {
        const date = new Date(isoString);
        if (isNaN(date.getTime())) return isoString; 

        const yyyy = date.getFullYear();
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const dd = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        
        return `${yyyy}.${mm}.${dd} ${hours}:${minutes}:${seconds}`;
    } catch (_e) {
        return isoString;
    }
};

export const timeAgo = (min: number) => {
    const now = new Date();
    return new Date(now.getTime() - min * 60000).toISOString();
};
