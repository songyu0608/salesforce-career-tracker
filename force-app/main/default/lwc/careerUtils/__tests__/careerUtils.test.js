import { dueLabel, isOverdue, messageOf } from 'c/careerUtils';

const TODAY = new Date(2026, 0, 30, 23, 30);

describe('c-career-utils', () => {
    it.each([
        ['2026-02-02', 'D-3'],
        ['2026-01-31', 'D-1'],
        ['2026-01-30', '오늘'],
        ['2026-01-28', '2일 지남']
    ])('shows %s as %s', (isoDate, expected) => {
        expect(dueLabel(isoDate, TODAY)).toBe(expected);
    });

    it('treats only past dates as overdue', () => {
        expect(isOverdue('2026-01-29', TODAY)).toBe(true);
        expect(isOverdue('2026-01-30', TODAY)).toBe(false);
        expect(isOverdue(undefined, TODAY)).toBe(false);
    });

    it('reads messages from Apex, UI API and plain errors', () => {
        expect(messageOf({ body: { message: 'Apex 오류' } })).toBe('Apex 오류');
        expect(
            messageOf({ body: { output: { fieldErrors: { Name: [{ message: '필드 오류' }] } } } })
        ).toBe('필드 오류');
        expect(messageOf(new Error('일반 오류'))).toBe('일반 오류');
        expect(messageOf({})).toBe('알 수 없는 오류가 발생했습니다.');
    });
});
