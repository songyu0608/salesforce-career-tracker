const DAY = 24 * 60 * 60 * 1000;

/** 'YYYY-MM-DD'를 사용자 시간대의 자정으로 해석한다. new Date(문자열)은 UTC 자정이 되어 하루가 밀릴 수 있다. */
export function toLocalDate(isoDate) {
    const [year, month, day] = isoDate.split('-').map(Number);
    return new Date(year, month - 1, day);
}

function daysUntil(isoDate, now) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((toLocalDate(isoDate) - today) / DAY);
}

export function dueLabel(isoDate, now = new Date()) {
    const days = daysUntil(isoDate, now);
    if (days === 0) {
        return '오늘';
    }
    return days > 0 ? `D-${days}` : `${-days}일 지남`;
}

export function isOverdue(isoDate, now = new Date()) {
    return Boolean(isoDate) && daysUntil(isoDate, now) < 0;
}

/** Apex, UI API, 일반 오류에서 사용자가 읽을 문장을 꺼낸다. */
export function messageOf(error) {
    const fieldErrors = Object.values(error?.body?.output?.fieldErrors ?? {}).flat();
    return (
        fieldErrors[0]?.message ??
        error?.body?.output?.errors?.[0]?.message ??
        error?.body?.message ??
        error?.message ??
        '알 수 없는 오류가 발생했습니다.'
    );
}
