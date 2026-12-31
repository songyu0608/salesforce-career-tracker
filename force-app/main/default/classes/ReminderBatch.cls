/**
 * 진행 중인 지원의 알림을 매일 동기화한다. 종료된 지원의 알림은 ApplicationTrigger가 지운다.
 */
public with sharing class ReminderBatch implements Database.Batchable<SObject>, Schedulable {
    private static final Integer SCOPE_SIZE = 100;
    private static final String JOB_NAME = 'Career Tracker 일일 알림';
    private static final String EVERY_DAY_AT_8 = '0 0 8 * * ?';

    /** 실행 사용자의 시간대로 매일 8시에 실행한다. */
    public static Id scheduleDaily() {
        return scheduleDaily(JOB_NAME);
    }

    @TestVisible
    private static Id scheduleDaily(String jobName) {
        return System.schedule(jobName, EVERY_DAY_AT_8, new ReminderBatch());
    }

    public void execute(SchedulableContext context) {
        Database.executeBatch(new ReminderBatch(), SCOPE_SIZE);
    }

    public Database.QueryLocator start(Database.BatchableContext context) {
        return Database.getQueryLocator(
            [SELECT Id FROM Application__c WHERE Is_Active__c = TRUE WITH SYSTEM_MODE]
        );
    }

    public void execute(Database.BatchableContext context, List<Application__c> scope) {
        Set<Id> applicationIds = new Map<Id, Application__c>(scope).keySet();
        ReminderNotifier.send(ReminderService.sync(applicationIds, Date.today()));
    }

    @SuppressWarnings('PMD.EmptyStatementBlock')
    public void finish(Database.BatchableContext context) {
        // 후속 작업 없음. 실패한 청크는 Apex 작업 화면에서 확인한다.
    }
}
