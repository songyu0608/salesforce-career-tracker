import { createElement } from 'lwc';
import ApplicationBoard from 'c/applicationBoard';
import getBoard from '@salesforce/apex/ApplicationBoardController.getBoard';
import moveStage from '@salesforce/apex/ApplicationBoardController.moveStage';
import { getNavigateCalledWith } from 'lightning/navigation';
import { ShowToastEventName } from 'lightning/platformShowToastEvent';

jest.mock('@salesforce/apex/ApplicationBoardController.getBoard', () => ({ default: jest.fn() }), {
    virtual: true
});
jest.mock('@salesforce/apex/ApplicationBoardController.moveStage', () => ({ default: jest.fn() }), {
    virtual: true
});

const APP_ID = 'a02000000000001AAA';
const BOARD = {
    isMixed: false,
    stages: [
        {
            value: 'Applied',
            label: '지원 완료',
            closed: false,
            nextStages: ['Interview', 'Rejected']
        },
        { value: 'Interview', label: '면접', closed: false, nextStages: ['Offer'] },
        { value: 'Offer', label: '오퍼', closed: false, nextStages: [] },
        { value: 'Rejected', label: '불합격', closed: true, nextStages: ['Applied'] }
    ],
    cards: [
        {
            id: APP_ID,
            stage: 'Applied',
            companyName: '샘플클라우드',
            postingName: 'Salesforce 개발자',
            priority: 'High',
            daysInStage: 9
        }
    ]
};

const flush = () => new Promise(process.nextTick);

async function render() {
    const element = createElement('c-application-board', { is: ApplicationBoard });
    document.body.appendChild(element);
    await flush();
    return element;
}

function dragEvent(type) {
    const event = new CustomEvent(type, { bubbles: true, cancelable: true });
    event.dataTransfer = { setData: jest.fn() };
    return event;
}

const column = (element, stage) => element.shadowRoot.querySelector(`[data-stage="${stage}"]`);

async function dropOn(element, stage) {
    element.shadowRoot.querySelector(`[data-id="${APP_ID}"]`).dispatchEvent(dragEvent('dragstart'));
    await flush();
    const over = dragEvent('dragover');
    column(element, stage).dispatchEvent(over);
    column(element, stage).dispatchEvent(dragEvent('drop'));
    await flush();
    await flush();
    return over;
}

describe('c-application-board', () => {
    beforeEach(() => {
        getBoard.mockResolvedValue(BOARD);
        moveStage.mockResolvedValue();
    });

    afterEach(() => {
        document.body.replaceChildren();
        jest.clearAllMocks();
    });

    it('puts cards in their stage column with a count', async () => {
        const element = await render();

        expect(column(element, 'Applied').querySelectorAll('article')).toHaveLength(1);
        expect(column(element, 'Applied').querySelector('.count').textContent).toBe('1');
        expect(column(element, 'Interview').querySelector('.count').textContent).toBe('0');
    });

    it('hides cards and warns when demo and personal data are mixed', async () => {
        getBoard.mockResolvedValue({ isMixed: true, stages: [], cards: [] });
        const element = await render();

        expect(element.shadowRoot.querySelector('c-mixed-data-notice')).not.toBeNull();
        expect(element.shadowRoot.querySelector('.board')).toBeNull();
        expect(element.shadowRoot.querySelector('.new')).toBeNull();
    });

    it('moves a card dropped on an allowed stage and reloads', async () => {
        const element = await render();

        const over = await dropOn(element, 'Interview');

        expect(over.defaultPrevented).toBe(true);
        expect(moveStage).toHaveBeenCalledWith({ applicationId: APP_ID, toStage: 'Interview' });
        expect(getBoard).toHaveBeenCalledTimes(2);
    });

    it('ignores a drop on a stage the server would reject', async () => {
        const element = await render();

        const over = await dropOn(element, 'Offer');

        expect(over.defaultPrevented).toBe(false);
        expect(moveStage).not.toHaveBeenCalled();
    });

    it('shows which columns accept the dragged card', async () => {
        const element = await render();

        element.shadowRoot
            .querySelector(`[data-id="${APP_ID}"]`)
            .dispatchEvent(dragEvent('dragstart'));
        await flush();

        expect(column(element, 'Interview').classList).toContain('stage_open');
        expect(column(element, 'Offer').classList).toContain('stage_blocked');
    });

    it('offers the same moves in a menu for keyboard and touch', async () => {
        const element = await render();
        const items = [...element.shadowRoot.querySelectorAll('lightning-menu-item')];
        expect(items.map((item) => item.label)).toEqual(['면접', '불합격']);

        element.shadowRoot
            .querySelector('lightning-button-menu')
            .dispatchEvent(new CustomEvent('select', { detail: { value: 'Rejected' } }));
        await flush();

        expect(moveStage).toHaveBeenCalledWith({ applicationId: APP_ID, toStage: 'Rejected' });
    });

    it('shows the server message when a move fails', async () => {
        moveStage.mockRejectedValue({ body: { message: '이미 진행 중인 지원이 있습니다.' } });
        const element = await render();
        const onToast = jest.fn();
        element.addEventListener(ShowToastEventName, onToast);

        await dropOn(element, 'Interview');

        expect(onToast.mock.calls[0][0].detail).toMatchObject({
            variant: 'error',
            message: '이미 진행 중인 지원이 있습니다.'
        });
    });

    it('opens a card', async () => {
        const element = await render();

        element.shadowRoot.querySelector('.card-link').click();

        expect(getNavigateCalledWith().pageReference.attributes.recordId).toBe(APP_ID);
    });

    it('is accessible', async () => {
        await expect(await render()).toBeAccessible();
    });
});
