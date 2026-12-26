/**
 * 지원의 현재 상태에서 있어야 할 알림을 계산하고 Reminder__c를 그 결과에 맞춘다.
 * 같은 날 여러 번 실행해도 결과가 같다.
 */
public with sharing class ReminderService {
    public static final String TYPE_INTERVIEW = 'Interview';
    public static final String TYPE_DEADLINE = 'Deadline';
    public static final String TYPE_NEXT_ACTION = 'Next_Action';
    public static final String TYPE_STALE = 'Stale';

    private static final Integer MESSAGE_LENGTH = 255;
    private static final Set<String> BEFORE_APPLYING = new Set<String>{
        ApplicationStage.WISHLIST,
        ApplicationStage.PREPARING
    };
    private static final Set<String> WAITING_FOR_REPLY = new Set<String>{
        ApplicationStage.APPLIED,
        ApplicationStage.SCREENING
    };

    /** 알림 유형별 기준 일수. 비활성 규칙은 담지 않는다. */
    @TestVisible
    private static Map<String, Integer> daysByType {
        get {
            if (daysByType == null) {
                daysByType = new Map<String, Integer>();
                for (Reminder_Rule__mdt rule : Reminder_Rule__mdt.getAll().values()) {
                    if (rule.Is_Active__c) {
                        daysByType.put(rule.Type__c, rule.Days__c.intValue());
                    }
                }
            }
            return daysByType;
        }
        set;
    }

    /** @return 이번 실행에서 새로 만든 알림 */
    public static List<Reminder__c> sync(Set<Id> applicationIds, Date today) {
        List<Reminder__c> toInsert = new List<Reminder__c>();
        List<Reminder__c> toUpdate = new List<Reminder__c>();
        List<Reminder__c> toDelete = new List<Reminder__c>();

        for (Application__c app : [
            SELECT
                Id,
                Stage__c,
                Is_Active__c,
                Company_Name__c,
                Next_Action__c,
                Next_Action_Date__c,
                Stage_Changed_At__c,
                Job_Posting__r.Name,
                Job_Posting__r.Deadline__c,
                (
                    SELECT Id, Round__c, Scheduled_At__c
                    FROM Interviews__r
                    WHERE Status__c = 'Scheduled'
                ),
                (SELECT Id, Unique_Key__c, Message__c FROM Reminders__r)
            FROM Application__c
            WHERE Id IN :applicationIds
            WITH SYSTEM_MODE
        ]) {
            Map<String, Reminder__c> expected = expectedReminders(app, today);
            for (Reminder__c existing : app.Reminders__r) {
                Reminder__c match = expected.remove(existing.Unique_Key__c);
                if (match == null) {
                    toDelete.add(existing);
                } else if (match.Message__c != existing.Message__c) {
                    toUpdate.add(new Reminder__c(Id = existing.Id, Message__c = match.Message__c));
                }
            }
            toInsert.addAll(expected.values());
        }

        delete as system toDelete;
        update as system toUpdate;
        insert as system toInsert;
        return toInsert;
    }

    private static Map<String, Reminder__c> expectedReminders(Application__c app, Date today) {
        Plan plan = new Plan(app, today);
        if (app.Is_Active__c) {
            planInterviews(plan);
            planDeadline(plan);
            planNextAction(plan);
            planStale(plan);
        }
        return plan.remindersByKey;
    }

    private static void planInterviews(Plan plan) {
        for (Interview__c interview : plan.app.Interviews__r) {
            Date interviewDate = interview.Scheduled_At__c.date();
            if (interviewDate >= plan.today && plan.isWithin(TYPE_INTERVIEW, interviewDate)) {
                String message =
                    PicklistLabels.labelFor(Interview__c.Round__c, interview.Round__c) +
                    ' ' +
                    interview.Scheduled_At__c.format('M/d HH:mm');
                plan.addInterview(interview, message);
            }
        }
    }

    private static void planDeadline(Plan plan) {
        Date deadline = plan.app.Job_Posting__r.Deadline__c;
        if (
            BEFORE_APPLYING.contains(plan.app.Stage__c) &&
            deadline != null &&
            deadline >= plan.today &&
            plan.isWithin(TYPE_DEADLINE, deadline)
        ) {
            plan.add(TYPE_DEADLINE, deadline, plan.app.Job_Posting__r.Name + ' 지원 마감');
        }
    }

    /** 기한이 지난 할 일은 처리할 때까지 계속 보여 준다. */
    private static void planNextAction(Plan plan) {
        Date dueDate = plan.app.Next_Action_Date__c;
        if (dueDate != null && plan.isWithin(TYPE_NEXT_ACTION, dueDate)) {
            plan.add(TYPE_NEXT_ACTION, dueDate, plan.app.Next_Action__c);
        }
    }

    private static void planStale(Plan plan) {
        Integer days = daysByType.get(TYPE_STALE);
        Datetime changedAt = plan.app.Stage_Changed_At__c;
        if (days == null || changedAt == null || !WAITING_FOR_REPLY.contains(plan.app.Stage__c)) {
            return;
        }
        Date staleFrom = changedAt.date().addDays(days);
        if (staleFrom <= plan.today) {
            String message =
                ApplicationStage.labelOf(plan.app.Stage__c) +
                ' 단계에서 ' +
                days +
                '일 이상 변동 없음';
            plan.add(TYPE_STALE, staleFrom, message);
        }
    }

    /** 지원 한 건에 있어야 할 알림을 모은다. */
    private class Plan {
        private final Application__c app;
        private final Date today;
        private final Map<String, Reminder__c> remindersByKey = new Map<String, Reminder__c>();

        private Plan(Application__c app, Date today) {
            this.app = app;
            this.today = today;
        }

        /** 기준일이 유형별 기준 일수 안으로 들어왔는지 확인한다. 규칙이 꺼져 있으면 항상 false. */
        private Boolean isWithin(String type, Date dueDate) {
            Integer days = daysByType.get(type);
            return days != null && dueDate <= today.addDays(days);
        }

        private void add(String type, Date dueDate, String message) {
            put(type, dueDate, message, null, new List<String>{ app.Id, String.valueOf(dueDate) });
        }

        /** 같은 날 시각만 바뀌어도 새 알림이 되도록 날짜 대신 시각을 키에 넣는다. */
        private void addInterview(Interview__c interview, String message) {
            Datetime scheduledAt = interview.Scheduled_At__c;
            List<String> keyParts = new List<String>{
                interview.Id,
                String.valueOf(scheduledAt.getTime())
            };
            put(TYPE_INTERVIEW, scheduledAt.date(), message, interview.Id, keyParts);
        }

        private void put(
            String type,
            Date dueDate,
            String message,
            Id interviewId,
            List<String> keyParts
        ) {
            String key = type + '|' + String.join(keyParts, '|');
            remindersByKey.put(
                key,
                new Reminder__c(
                    Application__c = app.Id,
                    Interview__c = interviewId,
                    Type__c = type,
                    Due_Date__c = dueDate,
                    Message__c = (app.Company_Name__c + ' ' + message).abbreviate(MESSAGE_LENGTH),
                    Unique_Key__c = key
                )
            );
        }
    }
}
