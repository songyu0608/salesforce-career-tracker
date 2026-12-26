import { LightningElement, api, wire } from 'lwc';
import { refreshApex } from '@salesforce/apex';
import { getPicklistValues } from 'lightning/uiObjectInfoApi';
import { createRecord, notifyRecordUpdateAvailable, updateRecord } from 'lightning/uiRecordApi';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getItems from '@salesforce/apex/InterviewPrepController.getItems';
import PREP_ITEM from '@salesforce/schema/Interview_Prep_Item__c';
import CATEGORY from '@salesforce/schema/Interview_Prep_Item__c.Category__c';
import { messageOf } from 'c/careerUtils';

/** 레코드 유형을 쓰지 않는 개체의 기본 레코드 유형 ID. 모든 조직에서 같은 값이다. */
const MASTER_RECORD_TYPE_ID = '012000000000000AAA';
const SORT_STEP = 10;

export default class InterviewPrep extends LightningElement {
    @api recordId;

    categories = [];
    items;
    error;
    wiredItems;
    selectedCategory;

    @wire(getPicklistValues, { recordTypeId: MASTER_RECORD_TYPE_ID, fieldApiName: CATEGORY })
    handleCategories({ data }) {
        if (data) {
            this.categories = data.values.map(({ value, label }) => ({ value, label }));
        }
    }

    @wire(getItems, { interviewId: '$recordId' })
    handleItems(result) {
        this.wiredItems = result;
        if (result.data) {
            this.items = result.data;
            this.error = undefined;
        } else if (result.error) {
            this.error = messageOf(result.error);
        }
    }

    get groups() {
        return this.categories
            .map(({ value, label }) => ({
                value,
                label,
                items: this.items
                    .filter((item) => item.Category__c === value)
                    .map((item) => ({
                        ...item,
                        answerLabel: `${item.Name} 답변·메모`,
                        summary: item.Answer__c ? '답변·메모 보기' : '답변·메모 쓰기'
                    }))
            }))
            .filter((group) => group.items.length > 0);
    }

    get doneCount() {
        return this.items.filter((item) => item.Is_Done__c).length;
    }

    get percent() {
        return this.items.length === 0 ? 0 : Math.round((this.doneCount / this.items.length) * 100);
    }

    get progressText() {
        return `${this.items.length}개 중 ${this.doneCount}개 완료`;
    }

    get meterStyle() {
        return `width: ${this.percent}%`;
    }

    get newCategory() {
        return this.selectedCategory ?? this.categories[0]?.value;
    }

    handleCategoryChange(event) {
        this.selectedCategory = event.detail.value;
    }

    async handleToggle(event) {
        const checkbox = event.currentTarget;
        const saved = await this.save(() =>
            updateRecord({ fields: { Id: checkbox.dataset.id, Is_Done__c: checkbox.checked } })
        );
        if (!saved) {
            checkbox.checked = !checkbox.checked;
        }
    }

    handleAnswerBlur(event) {
        const { dataset, value } = event.currentTarget;
        const item = this.items.find(({ Id }) => Id === dataset.id);
        if (value !== (item.Answer__c ?? '')) {
            this.save(() => updateRecord({ fields: { Id: item.Id, Answer__c: value } }));
        }
    }

    async handleAdd() {
        const input = this.refs.newItem;
        const name = input.value?.trim();
        if (!name) {
            input.focus();
            return;
        }
        const lastOrder = Math.max(0, ...this.items.map((item) => item.Sort_Order__c ?? 0));
        const saved = await this.save(() =>
            createRecord({
                apiName: PREP_ITEM.objectApiName,
                fields: {
                    Name: name,
                    Interview__c: this.recordId,
                    Category__c: this.newCategory,
                    Sort_Order__c: lastOrder + SORT_STEP
                }
            })
        );
        if (saved) {
            input.value = '';
        }
    }

    /** 저장한 뒤 목록과, 준비율을 보여 주는 레코드 페이지를 함께 갱신한다. */
    async save(operation) {
        try {
            await operation();
        } catch (error) {
            this.dispatchEvent(
                new ShowToastEvent({
                    title: '저장하지 못했습니다',
                    message: messageOf(error),
                    variant: 'error'
                })
            );
            return false;
        }
        await refreshApex(this.wiredItems);
        await notifyRecordUpdateAvailable([{ recordId: this.recordId }]);
        return true;
    }
}
