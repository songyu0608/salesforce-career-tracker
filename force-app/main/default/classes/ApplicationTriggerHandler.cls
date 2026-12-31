/**
 * 지원의 단계 전이를 검증하고, 전환율과 체류 기간 계산에 필요한 값과 이력을 남긴다.
 */
public with sharing class ApplicationTriggerHandler {
    private static final Long MILLISECONDS_PER_DAY = 24L * 60 * 60 * 1000;

    public static void beforeInsert(List<Application__c> applications) {
        for (Application__c app : applications) {
            // 과거에 시작한 지원을 나중에 등록할 수 있으므로 입력된 시각은 유지한다.
            if (app.Stage_Changed_At__c == null) {
                app.Stage_Changed_At__c = Datetime.now();
            }
            app.Furthest_Stage__c = furthestOnInsert(app);
        }
        rejectDuplicates(applications);
    }

    public static void beforeUpdate(
        List<Application__c> applications,
        Map<Id, Application__c> oldById
    ) {
        List<Application__c> toCheckForDuplicates = new List<Application__c>();
        for (Application__c app : applications) {
            Application__c old = oldById.get(app.Id);
            Boolean stageChanged = app.Stage__c != old.Stage__c;
            if (stageChanged && !ApplicationStage.canMove(old.Stage__c, app.Stage__c)) {
                app.Stage__c.addError(
                    String.format(
                        '{0} 단계에서 {1} 단계로 바로 옮길 수 없습니다.',
                        new List<String>{
                            ApplicationStage.labelOf(old.Stage__c),
                            ApplicationStage.labelOf(app.Stage__c)
                        }
                    )
                );
                continue;
            }
            if (stageChanged) {
                app.Stage_Changed_At__c = Datetime.now();
                app.Furthest_Stage__c = furthestOnMove(old, app.Stage__c);
            }
            Boolean reopened = stageChanged && ApplicationStage.isClosed(old.Stage__c);
            if (reopened || app.Job_Posting__c != old.Job_Posting__c) {
                toCheckForDuplicates.add(app);
            }
        }
        rejectDuplicates(toCheckForDuplicates);
    }

    public static void afterInsert(List<Application__c> applications) {
        List<Stage_History__c> histories = new List<Stage_History__c>();
        for (Application__c app : applications) {
            histories.add(
                new Stage_History__c(
                    Application__c = app.Id,
                    To_Stage__c = app.Stage__c,
                    Changed_At__c = app.Stage_Changed_At__c
                )
            );
        }
        insert as system histories;
    }

    public static void afterUpdate(
        List<Application__c> applications,
        Map<Id, Application__c> oldById
    ) {
        List<Stage_History__c> histories = new List<Stage_History__c>();
        Set<Id> closedIds = new Set<Id>();
        for (Application__c app : applications) {
            Application__c old = oldById.get(app.Id);
            if (app.Stage__c == old.Stage__c) {
                continue;
            }
            histories.add(
                new Stage_History__c(
                    Application__c = app.Id,
                    From_Stage__c = old.Stage__c,
                    To_Stage__c = app.Stage__c,
                    Changed_At__c = app.Stage_Changed_At__c,
                    Days_In_Previous_Stage__c = daysBetween(
                        old.Stage_Changed_At__c,
                        app.Stage_Changed_At__c
                    )
                )
            );
            if (ApplicationStage.isClosed(app.Stage__c)) {
                closedIds.add(app.Id);
            }
        }
        if (!histories.isEmpty()) {
            insert as system histories;
        }
        if (!closedIds.isEmpty()) {
            // 끝난 지원의 알림은 다음 배치를 기다리지 않고 바로 지운다.
            delete as system [
                SELECT Id
                FROM Reminder__c
                WHERE Application__c IN :closedIds
                WITH SYSTEM_MODE
            ];
        }
    }

    /** 삭제된 사이에 같은 공고에 새로 지원했을 수 있다. */
    public static void afterUndelete(List<Application__c> applications) {
        rejectDuplicates(applications);
    }

    private static String furthestOnInsert(Application__c app) {
        if (app.Stage__c == ApplicationStage.ACCEPTED) {
            return ApplicationStage.OFFER;
        }
        if (ApplicationStage.isClosed(app.Stage__c)) {
            return app.Applied_Date__c == null
                ? ApplicationStage.WISHLIST
                : ApplicationStage.APPLIED;
        }
        return app.Stage__c;
    }

    private static String furthestOnMove(Application__c old, String toStage) {
        if (ApplicationStage.isClosed(toStage)) {
            return old.Furthest_Stage__c;
        }
        // 진행 단계 사이의 이동은 역방향이면 정정으로 본다. 종료된 지원을 다시 열 때만 기존 최고 단계를 유지한다.
        return ApplicationStage.isClosed(old.Stage__c)
            ? ApplicationStage.later(old.Furthest_Stage__c, toStage)
            : toStage;
    }

    /** 시간대 경계의 영향을 받지 않도록 날짜 차이가 아니라 지난 시간으로 계산한다. */
    private static Integer daysBetween(Datetime startAt, Datetime endAt) {
        return startAt == null
            ? null
            : ((endAt.getTime() - startAt.getTime()) / MILLISECONDS_PER_DAY).intValue();
    }

    /** 같은 공고에 진행 중인 지원은 하나만 허용한다. 종료된 뒤의 재지원은 막지 않는다. */
    private static void rejectDuplicates(List<Application__c> applications) {
        Map<Id, Application__c> firstByPosting = new Map<Id, Application__c>();
        Set<Id> checkedIds = new Set<Id>();
        for (Application__c app : applications) {
            if (ApplicationStage.isClosed(app.Stage__c)) {
                continue;
            }
            if (firstByPosting.containsKey(app.Job_Posting__c)) {
                addDuplicateError(app);
                continue;
            }
            firstByPosting.put(app.Job_Posting__c, app);
            if (app.Id != null) {
                checkedIds.add(app.Id);
            }
        }
        if (firstByPosting.isEmpty()) {
            return;
        }
        for (Application__c existing : [
            SELECT Job_Posting__c
            FROM Application__c
            WHERE
                Job_Posting__c IN :firstByPosting.keySet()
                AND Is_Active__c = TRUE
                AND Id NOT IN :checkedIds
            WITH SYSTEM_MODE
        ]) {
            addDuplicateError(firstByPosting.get(existing.Job_Posting__c));
        }
    }

    private static void addDuplicateError(Application__c app) {
        app.Job_Posting__c.addError('이 공고에 이미 진행 중인 지원이 있습니다.');
    }
}
