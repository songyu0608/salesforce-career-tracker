import { LightningElement } from 'lwc';
import { NavigationMixin } from 'lightning/navigation';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getDashboard from '@salesforce/apex/CareerDashboardController.getDashboard';
import dismissReminder from '@salesforce/apex/CareerDashboardController.dismissReminder';
import { dueLabel, isOverdue, messageOf } from 'c/careerUtils';

/** 응답 지연은 정해진 기한이 아니므로 며칠 지났는지 표시하지 않는다. */
const STALE = 'Stale';

const dueClass = (isoDate) => (isOverdue(isoDate) ? 'due due_overdue' : 'due');

export default class CareerDashboard extends NavigationMixin(LightningElement) {
    dashboard;
    error;
    loading = false;

    connectedCallback() {
        this.load();
    }

    /** 다른 탭에서 바꾼 내용이 바로 보여야 하므로 캐시되는 @wire 대신 직접 호출한다. */
    async load() {
        this.loading = true;
        try {
            this.dashboard = await getDashboard();
            this.error = undefined;
        } catch (error) {
            this.error = messageOf(error);
        } finally {
            this.loading = false;
        }
    }

    get isMixed() {
        return this.dashboard?.isMixed;
    }

    get headline() {
        const { activeCount, interviewsThisWeek } = this.dashboard;
        if (activeCount === 0) {
            return '진행 중인 지원이 없습니다';
        }
        const interviews =
            interviewsThisWeek > 0
                ? `7일 안에 면접 ${interviewsThisWeek}건`
                : '7일 안에 잡힌 면접 없음';
        return `지원 ${activeCount}건 진행 중, ${interviews}`;
    }

    get reminders() {
        return this.dashboard.reminders.map((reminder) => ({
            ...reminder,
            due: reminder.type === STALE ? '지연' : dueLabel(reminder.dueDate),
            dueClass: dueClass(reminder.dueDate),
            dismissLabel: `확인함: ${reminder.message}`
        }));
    }

    get interviews() {
        return this.dashboard.interviews.map((interview) => {
            const { prepDone, prepTotal } = interview;
            const percent = prepTotal === 0 ? 0 : Math.round((prepDone / prepTotal) * 100);
            return {
                ...interview,
                percent,
                meterStyle: `width: ${percent}%`,
                meterLabel: `${interview.companyName} 면접 준비`,
                prepText: `${prepTotal}개 중 ${prepDone}개 완료`
            };
        });
    }

    get deadlines() {
        return this.dashboard.deadlines.map((deadline) => ({
            ...deadline,
            due: dueLabel(deadline.dueDate)
        }));
    }

    get hasReminders() {
        return this.dashboard.reminders.length > 0;
    }

    get hasInterviews() {
        return this.dashboard.interviews.length > 0;
    }

    get hasDeadlines() {
        return this.dashboard.deadlines.length > 0;
    }

    handleOpen(event) {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: { recordId: event.currentTarget.dataset.id, actionName: 'view' }
        });
    }

    async handleDismiss(event) {
        const reminderId = event.currentTarget.dataset.id;
        try {
            await dismissReminder({ reminderId });
            await this.load();
        } catch (error) {
            this.dispatchEvent(
                new ShowToastEvent({
                    title: '알림을 확인 처리하지 못했습니다',
                    message: messageOf(error),
                    variant: 'error'
                })
            );
        }
    }
}
