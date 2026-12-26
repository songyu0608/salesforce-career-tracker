import { LightningElement } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getBoard from '@salesforce/apex/ApplicationBoardController.getBoard';
import moveStage from '@salesforce/apex/ApplicationBoardController.moveStage';
import { dueLabel, isOverdue, messageOf } from 'c/careerUtils';

export default class ApplicationBoard extends NavigationMixin(LightningElement) {
    board;
    error;
    saving = false;
    draggedId;

    connectedCallback() {
        this.load();
    }

    async load() {
        try {
            this.board = await getBoard();
            this.error = undefined;
        } catch (error) {
            this.error = messageOf(error);
        }
    }

    get isMixed() {
        return this.board?.isMixed;
    }

    get isVisible() {
        return !this.isMixed;
    }

    get pipeline() {
        return this.columns(false);
    }

    get outcomes() {
        return this.columns(true);
    }

    get isEmpty() {
        return this.board.cards.length === 0;
    }

    columns(closed) {
        return this.board.stages
            .filter((stage) => stage.closed === closed)
            .map((stage) => {
                const cards = this.board.cards
                    .filter((card) => card.stage === stage.value)
                    .map((card) => this.toView(card, stage));
                return {
                    ...stage,
                    cards,
                    count: cards.length,
                    className: this.classOf(stage.value)
                };
            });
    }

    toView(card, stage) {
        return {
            ...card,
            className: card.id === this.draggedId ? 'card card_dragged' : 'card',
            isHighPriority: card.priority === 'High',
            stay: card.daysInStage === 0 ? '오늘 옮김' : `${card.daysInStage}일째`,
            due: card.nextActionDate && dueLabel(card.nextActionDate),
            dueClass: isOverdue(card.nextActionDate) ? 'due due_overdue' : 'due',
            menuLabel: `${card.companyName} 단계 옮기기`,
            moves: stage.nextStages.map((value) => ({ value, label: this.stageOf(value).label }))
        };
    }

    classOf(stageValue) {
        const dragged = this.cardOf(this.draggedId);
        if (!dragged || dragged.stage === stageValue) {
            return 'stage';
        }
        return this.canMove(dragged, stageValue) ? 'stage stage_open' : 'stage stage_blocked';
    }

    stageOf(value) {
        return this.board.stages.find((stage) => stage.value === value);
    }

    cardOf(id) {
        return this.board.cards.find((card) => card.id === id);
    }

    canMove(card, toStage) {
        return Boolean(card) && this.stageOf(card.stage).nextStages.includes(toStage);
    }

    handleDragStart(event) {
        this.draggedId = event.currentTarget.dataset.id;
        // Firefox는 데이터가 없으면 드래그를 시작하지 않는다.
        event.dataTransfer.setData('text/plain', this.draggedId);
    }

    handleDragEnd() {
        this.draggedId = undefined;
    }

    handleDragOver(event) {
        // 기본 동작을 막은 영역에만 놓을 수 있다. 허용되지 않는 단계에서는 막지 않는다.
        if (this.canMove(this.cardOf(this.draggedId), event.currentTarget.dataset.stage)) {
            event.preventDefault();
        }
    }

    handleDrop(event) {
        event.preventDefault();
        const id = this.draggedId;
        const toStage = event.currentTarget.dataset.stage;
        this.draggedId = undefined;
        if (this.canMove(this.cardOf(id), toStage)) {
            this.move(id, toStage);
        }
    }

    handleMenuSelect(event) {
        this.move(event.currentTarget.dataset.id, event.detail.value);
    }

    async move(applicationId, toStage) {
        const { companyName } = this.cardOf(applicationId);
        const { label } = this.stageOf(toStage);
        this.saving = true;
        try {
            await moveStage({ applicationId, toStage });
            this.toast('success', `${companyName} 지원을 ${label} 단계로 옮겼습니다`);
        } catch (error) {
            this.toast('error', '단계를 옮기지 못했습니다', messageOf(error));
        }
        await this.load();
        this.saving = false;
    }

    handleOpen(event) {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: { recordId: event.currentTarget.dataset.id, actionName: 'view' }
        });
    }

    handleNew() {
        this[NavigationMixin.Navigate]({
            type: 'standard__objectPage',
            attributes: { objectApiName: 'Application__c', actionName: 'new' }
        });
    }

    toast(variant, title, message = '') {
        this.dispatchEvent(new ShowToastEvent({ variant, title, message }));
    }
}
