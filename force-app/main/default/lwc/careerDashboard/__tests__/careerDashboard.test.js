import { createElement } from 'lwc';
import CareerDashboard from 'c/careerDashboard';
import getDashboard from '@salesforce/apex/CareerDashboardController.getDashboard';
import dismissReminder from '@salesforce/apex/CareerDashboardController.dismissReminder';
import { getNavigateCalledWith } from 'lightning/navigation';

jest.mock(
    '@salesforce/apex/CareerDashboardController.getDashboard',
    () => ({ default: jest.fn() }),
    { virtual: true }
);
jest.mock(
    '@salesforce/apex/CareerDashboardController.dismissReminder',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

const DASHBOARD = {
    isMixed: false,
    hasDemoData: true,
    activeCount: 7,
    interviewsThisWeek: 2,
    stations: [
        {
            stage: 'Applied',
            label: '지원 완료',
            currentCount: 1,
            reachedCount: 1,
            passRate: null,
            averageDays: null
        }
    ],
    interviews: [
        {
            id: 'a01000000000001AAA',
            companyName: '샘플클라우드',
            roundLabel: '2차 면접',
            formatLabel: '대면',
            scheduledAt: '2026-01-05T06:00:00.000Z',
            prepDone: 3,
            prepTotal: 4
        }
    ],
    deadlines: [
        {
            applicationId: 'a02000000000001AAA',
            companyName: '가상모빌리티',
            postingName: 'CRM 담당자',
            dueDate: '2026-01-07'
        }
    ],
    reminders: [
        {
            id: 'a03000000000001AAA',
            targetId: 'a01000000000001AAA',
            type: 'Interview',
            typeLabel: '면접 임박',
            message: '샘플클라우드 2차 면접 1/5 15:00',
            dueDate: '2026-01-05'
        }
    ]
};
const EMPTY = {
    ...DASHBOARD,
    hasDemoData: false,
    activeCount: 0,
    interviewsThisWeek: 0,
    interviews: [],
    deadlines: [],
    reminders: []
};

const flush = () => new Promise(process.nextTick);

async function render() {
    const element = createElement('c-career-dashboard', { is: CareerDashboard });
    document.body.appendChild(element);
    await flush();
    return element;
}

describe('c-career-dashboard', () => {
    beforeEach(() => {
        getDashboard.mockResolvedValue(DASHBOARD);
        dismissReminder.mockResolvedValue();
    });

    afterEach(() => {
        document.body.replaceChildren();
        jest.clearAllMocks();
    });

    it('summarises the situation in the headline', async () => {
        const element = await render();

        expect(element.shadowRoot.querySelector('h1').textContent).toBe(
            '지원 7건 진행 중, 7일 안에 면접 2건'
        );
    });

    it('labels demo data only when it exists', async () => {
        const withDemo = await render();
        expect(withDemo.shadowRoot.querySelector('.demo')).not.toBeNull();

        document.body.replaceChildren();
        getDashboard.mockResolvedValue(EMPTY);
        const withoutDemo = await render();
        expect(withoutDemo.shadowRoot.querySelector('.demo')).toBeNull();
    });

    it('hides everything and warns when demo and personal data are mixed', async () => {
        getDashboard.mockResolvedValue({ isMixed: true });
        const element = await render();

        expect(element.shadowRoot.querySelector('c-mixed-data-notice')).not.toBeNull();
        expect(element.shadowRoot.querySelector('.demo')).toBeNull();
        expect(element.shadowRoot.querySelector('c-stage-line')).toBeNull();
        await expect(element).toBeAccessible();
    });

    it('shows interview preparation progress', async () => {
        const element = await render();
        const progress = element.shadowRoot.querySelector('[role="progressbar"]');

        expect(progress.getAttribute('aria-valuenow')).toBe('75');
        expect(progress.getAttribute('aria-valuetext')).toBe('4개 중 3개 완료');
    });

    it('marks a stale application as delayed instead of overdue by days', async () => {
        const stale = { ...DASHBOARD.reminders[0], type: 'Stale', dueDate: '2020-01-01' };
        getDashboard.mockResolvedValue({ ...DASHBOARD, reminders: [stale] });
        const element = await render();

        expect(element.shadowRoot.querySelector('.due').textContent).toBe('지연');
    });

    it('opens the related record', async () => {
        const element = await render();

        element.shadowRoot.querySelector('.reminder-link').click();

        const { pageReference } = getNavigateCalledWith();
        expect(pageReference.attributes.recordId).toBe('a01000000000001AAA');
    });

    it('dismisses a reminder and reloads', async () => {
        const element = await render();
        getDashboard.mockResolvedValue({ ...DASHBOARD, reminders: [] });

        element.shadowRoot.querySelector('.dismiss').click();
        await flush();
        await flush();

        expect(dismissReminder).toHaveBeenCalledWith({ reminderId: 'a03000000000001AAA' });
        expect(element.shadowRoot.querySelector('.reminder-link')).toBeNull();
    });

    it('explains what to do when there is nothing yet', async () => {
        getDashboard.mockResolvedValue(EMPTY);
        const element = await render();

        expect(element.shadowRoot.querySelector('h1').textContent).toBe(
            '진행 중인 지원이 없습니다'
        );
        expect(element.shadowRoot.querySelectorAll('.empty')).toHaveLength(3);
    });

    it('shows the server error and allows a retry', async () => {
        getDashboard.mockRejectedValueOnce({ body: { message: '권한이 없습니다.' } });
        const element = await render();
        expect(element.shadowRoot.querySelector('[role="alert"]').textContent).toContain(
            '권한이 없습니다.'
        );

        element.shadowRoot.querySelector('.reload').click();
        await flush();
        expect(element.shadowRoot.querySelector('[role="alert"]')).toBeNull();
        expect(element.shadowRoot.querySelector('h1').textContent).toContain('7건');
    });

    it('is accessible', async () => {
        await expect(await render()).toBeAccessible();
    });
});
