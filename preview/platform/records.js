/** Lightning Data Service와 refreshApex 중 화면에서 쓰는 부분만 흉내 낸다. */
import { findItem, itemsFor } from './server.js';
import { createAdapter, refreshAll } from './wire.js';

export const getPicklistValues = createAdapter(() => ({
    values: [
        { value: 'Research', label: '기업 조사' },
        { value: 'Question', label: '예상 질문' },
        { value: 'Technical', label: '기술 점검' },
        { value: 'Reverse_Question', label: '역질문' },
        { value: 'Logistics', label: '당일 준비' }
    ]
}));

export async function updateRecord({ fields }) {
    Object.assign(findItem(fields.Id), fields);
}

export async function createRecord({ fields }) {
    const items = itemsFor(fields.Interview__c);
    items.push({ Id: `${fields.Interview__c}-prep-${items.length}`, Is_Done__c: false, ...fields });
}

export async function notifyRecordUpdateAvailable() {}

export async function refreshApex() {
    refreshAll();
}
