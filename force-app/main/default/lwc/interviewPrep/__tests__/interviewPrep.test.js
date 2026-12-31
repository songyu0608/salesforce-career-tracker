import { createElement } from 'lwc';
import InterviewPrep from 'c/interviewPrep';
import getItems from '@salesforce/apex/InterviewPrepController.getItems';
import { getPicklistValues } from 'lightning/uiObjectInfoApi';
import { createRecord, notifyRecordUpdateAvailable, updateRecord } from 'lightning/uiRecordApi';
import { refreshApex } from '@salesforce/apex';
import { ShowToastEventName } from 'lightning/platformShowToastEvent';

jest.mock(
    '@salesforce/apex/InterviewPrepController.getItems',
    () => {
        const { createApexTestWireAdapter } = require('@salesforce/sfdx-lwc-jest');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);

jest.mock('@salesforce/apex', () => ({ refreshApex: jest.fn().mockResolvedValue() }), {
    virtual: true
});

const INTERVIEW_ID = 'a01000000000001AAA';
const ITEMS = [
    {
        Id: 'i1',
        Name: '사업 내용 확인',
        Category__c: 'Research',
        Is_Done__c: true,
        Sort_Order__c: 10
    },
    {
        Id: 'i2',
        Name: '1분 자기소개',
        Category__c: 'Question',
        Is_Done__c: false,
        Answer__c: '초안',
        Sort_Order__c: 20
    },
    { Id: 'i3', Name: '지원 동기', Category__c: 'Question', Is_Done__c: false, Sort_Order__c: 30 }
];
const CATEGORIES = {
    values: [
        { value: 'Research', label: '기업 조사' },
        { value: 'Question', label: '예상 질문' },
        { value: 'Logistics', label: '당일 준비' }
    ]
};

const flush = () => new Promise(process.nextTick);

async function render(items = ITEMS) {
    const element = createElement('c-interview-prep', { is: InterviewPrep });
    element.recordId = INTERVIEW_ID;
    document.body.appendChild(element);
    getPicklistValues.emit(CATEGORIES);
    getItems.emit(items);
    await flush();
    return element;
}

describe('c-interview-prep', () => {
    beforeEach(() => {
        updateRecord.mockResolvedValue({});
        createRecord.mockResolvedValue({ id: 'i4' });
    });

    afterEach(() => {
        document.body.replaceChildren();
        jest.clearAllMocks();
    });

    it('groups items by category and hides empty categories', async () => {
        const element = await render();
        const headings = [...element.shadowRoot.querySelectorAll('h3')].map((h) => h.textContent);

        expect(headings).toEqual(['기업 조사', '예상 질문']);
        expect(element.shadowRoot.querySelector('.progress-text').textContent).toBe(
            '3개 중 1개 완료'
        );
    });

    it('saves a checked item and refreshes the record page', async () => {
        const element = await render();
        const checkbox = element.shadowRoot.querySelector('input[data-id="i2"]');

        checkbox.checked = true;
        checkbox.dispatchEvent(new CustomEvent('change'));
        await flush();

        expect(updateRecord).toHaveBeenCalledWith({ fields: { Id: 'i2', Is_Done__c: true } });
        expect(refreshApex).toHaveBeenCalled();
        expect(notifyRecordUpdateAvailable).toHaveBeenCalledWith([{ recordId: INTERVIEW_ID }]);
    });

    it('puts the checkbox back when saving fails', async () => {
        updateRecord.mockRejectedValue({ body: { message: '저장 실패' } });
        const element = await render();
        const onToast = jest.fn();
        element.addEventListener(ShowToastEventName, onToast);
        const checkbox = element.shadowRoot.querySelector('input[data-id="i2"]');

        checkbox.checked = true;
        checkbox.dispatchEvent(new CustomEvent('change'));
        await flush();

        expect(checkbox.checked).toBe(false);
        expect(onToast.mock.calls[0][0].detail.message).toBe('저장 실패');
    });

    it('saves an answer only when it changed', async () => {
        const element = await render();
        const answer = element.shadowRoot.querySelector('lightning-textarea[data-id="i2"]');

        answer.value = '초안';
        answer.dispatchEvent(new CustomEvent('blur'));
        expect(updateRecord).not.toHaveBeenCalled();

        answer.value = '수정한 답변';
        answer.dispatchEvent(new CustomEvent('blur'));
        expect(updateRecord).toHaveBeenCalledWith({
            fields: { Id: 'i2', Answer__c: '수정한 답변' }
        });
    });

    it('shows which items already have an answer', async () => {
        const element = await render();
        const summaries = [...element.shadowRoot.querySelectorAll('summary')];

        expect(summaries.map((node) => node.textContent)).toEqual([
            '답변·메모 쓰기',
            '답변·메모 보기',
            '답변·메모 쓰기'
        ]);
    });

    it('adds an item at the end of the list', async () => {
        const element = await render();
        const input = element.shadowRoot.querySelector('lightning-input');
        input.value = '  연봉 근거 정리 ';
        element.shadowRoot
            .querySelector('lightning-select')
            .dispatchEvent(new CustomEvent('change', { detail: { value: 'Logistics' } }));

        element.shadowRoot.querySelector('.add').click();
        await flush();

        expect(createRecord).toHaveBeenCalledWith({
            apiName: 'Interview_Prep_Item__c',
            fields: {
                Name: '연봉 근거 정리',
                Interview__c: INTERVIEW_ID,
                Category__c: 'Logistics',
                Sort_Order__c: 40
            }
        });
        expect(input.value).toBe('');
    });

    it('does not add a blank item', async () => {
        const element = await render();
        element.shadowRoot.querySelector('lightning-input').value = '   ';

        element.shadowRoot.querySelector('.add').click();

        expect(createRecord).not.toHaveBeenCalled();
    });

    it('shows a load error', async () => {
        const element = createElement('c-interview-prep', { is: InterviewPrep });
        document.body.appendChild(element);
        getItems.error({ message: '조회 실패' });
        await flush();

        expect(element.shadowRoot.querySelector('[role="alert"]').textContent).toContain(
            '조회 실패'
        );
    });

    it('is accessible', async () => {
        await expect(await render()).toBeAccessible();
    });
});
