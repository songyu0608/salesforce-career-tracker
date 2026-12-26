@IsTest
private class ReminderTest {
    private static final Date TODAY = Date.today();

    /** 배포된 규칙 값이 바뀌어도 테스트 결과가 달라지지 않도록 기준 일수를 고정한다. */
    private static void useRules() {
        ReminderService.daysByType = new Map<String, Integer>{
            ReminderService.TYPE_INTERVIEW => 3,
            ReminderService.TYPE_DEADLINE => 5,
            ReminderService.TYPE_NEXT_ACTION => 1,
            ReminderService.TYPE_STALE => 10
        };
    }

    @IsTest
    static void interviewWithinThresholdCreatesReminder() {
        useRules();
        Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
        Interview__c near = CareerTestData.interview(app.Id, noonIn(3));
        CareerTestData.interview(app.Id, noonIn(4));

        List<Reminder__c> created = ReminderService.sync(new Set<Id>{ app.Id }, TODAY);

        Assert.areEqual(1, created.size());
        Assert.areEqual(near.Id, created[0].Interview__c);
        Assert.areEqual(TODAY.addDays(3), created[0].Due_Date__c);
        Assert.isTrue(created[0].Message__c.contains('테스트 기업'));
    }

    @IsTest
    static void runningTwiceCreatesNothingNew() {
        useRules();
        Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
        CareerTestData.interview(app.Id, noonIn(1));
        ReminderService.sync(new Set<Id>{ app.Id }, TODAY);

        List<Reminder__c> second = ReminderService.sync(new Set<Id>{ app.Id }, TODAY);

        Assert.areEqual(0, second.size());
        Assert.areEqual(1, [SELECT COUNT() FROM Reminder__c WITH SYSTEM_MODE]);
    }

    @IsTest
    static void dismissedReminderIsNotRecreated() {
        useRules();
        Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
        CareerTestData.interview(app.Id, noonIn(1));
        Reminder__c reminder = ReminderService.sync(new Set<Id>{ app.Id }, TODAY)[0];
        update as system new Reminder__c(Id = reminder.Id, Is_Dismissed__c = true);

        Assert.areEqual(0, ReminderService.sync(new Set<Id>{ app.Id }, TODAY).size());
        Assert.isTrue([SELECT Is_Dismissed__c FROM Reminder__c WITH SYSTEM_MODE].Is_Dismissed__c);
    }

    @IsTest
    static void reschedulingReplacesReminder() {
        useRules();
        Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
        Interview__c interview = CareerTestData.interview(app.Id, noonIn(1));
        ReminderService.sync(new Set<Id>{ app.Id }, TODAY);

        interview.Scheduled_At__c = noonIn(2);
        update as system interview;
        ReminderService.sync(new Set<Id>{ app.Id }, TODAY);

        Assert.areEqual(
            TODAY.addDays(2),
            [SELECT Due_Date__c FROM Reminder__c WITH SYSTEM_MODE].Due_Date__c
        );
    }

    @IsTest
    static void changingTimeOnSameDayAlertsAgain() {
        useRules();
        Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
        Interview__c interview = CareerTestData.interview(app.Id, noonIn(1));
        Reminder__c before = ReminderService.sync(new Set<Id>{ app.Id }, TODAY)[0];
        update as system new Reminder__c(Id = before.Id, Is_Dismissed__c = true);

        interview.Scheduled_At__c = noonIn(1).addHours(3);
        update as system interview;
        Integer created = ReminderService.sync(new Set<Id>{ app.Id }, TODAY).size();

        Assert.areEqual(1, created, '확인한 뒤 시각이 바뀌면 다시 알려야 한다');
        Reminder__c after = [SELECT Message__c, Is_Dismissed__c FROM Reminder__c WITH SYSTEM_MODE];
        Assert.isFalse(after.Is_Dismissed__c);
        Assert.isTrue(after.Message__c.contains('15:00'), after.Message__c);
        Assert.areEqual(0, ReminderService.sync(new Set<Id>{ app.Id }, TODAY).size());
    }

    @IsTest
    static void changingOnlyTheRoundKeepsDismissal() {
        useRules();
        Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
        Interview__c interview = CareerTestData.interview(app.Id, noonIn(1));
        Reminder__c before = ReminderService.sync(new Set<Id>{ app.Id }, TODAY)[0];
        update as system new Reminder__c(Id = before.Id, Is_Dismissed__c = true);

        interview.Round__c = 'Final';
        update as system interview;

        Assert.areEqual(0, ReminderService.sync(new Set<Id>{ app.Id }, TODAY).size());
        Reminder__c after = [SELECT Message__c, Is_Dismissed__c FROM Reminder__c WITH SYSTEM_MODE];
        Assert.isTrue(after.Is_Dismissed__c);
        Assert.areNotEqual(before.Message__c, after.Message__c);
    }

    @IsTest
    static void deadlineOnlyMattersBeforeApplying() {
        useRules();
        Application__c app = CareerTestData.application(ApplicationStage.PREPARING);
        update as system new Job_Posting__c(
            Id = app.Job_Posting__c,
            Deadline__c = TODAY.addDays(5)
        );

        List<Reminder__c> created = ReminderService.sync(new Set<Id>{ app.Id }, TODAY);
        Assert.areEqual(1, created.size());
        Assert.areEqual(ReminderService.TYPE_DEADLINE, created[0].Type__c);

        app.Stage__c = ApplicationStage.APPLIED;
        update as system app;
        ReminderService.sync(new Set<Id>{ app.Id }, TODAY);
        Assert.areEqual(0, [SELECT COUNT() FROM Reminder__c WITH SYSTEM_MODE]);
    }

    @IsTest
    static void overdueNextActionStaysVisible() {
        useRules();
        Application__c app = CareerTestData.newApplication(ApplicationStage.INTERVIEW);
        app.Next_Action__c = '감사 메일 보내기';
        app.Next_Action_Date__c = TODAY.addDays(-2);
        insert as system app;

        List<Reminder__c> created = ReminderService.sync(new Set<Id>{ app.Id }, TODAY);

        Assert.areEqual(ReminderService.TYPE_NEXT_ACTION, created[0].Type__c);
        Assert.areEqual(TODAY.addDays(-2), created[0].Due_Date__c);
    }

    @IsTest
    static void silenceAfterApplyingBecomesStale() {
        useRules();
        Application__c app = CareerTestData.newApplication(ApplicationStage.APPLIED);
        app.Stage_Changed_At__c = Datetime.now().addDays(-10);
        insert as system app;

        Assert.areEqual(0, ReminderService.sync(new Set<Id>{ app.Id }, TODAY.addDays(-1)).size());
        List<Reminder__c> created = ReminderService.sync(new Set<Id>{ app.Id }, TODAY);
        Assert.areEqual(ReminderService.TYPE_STALE, created[0].Type__c);
    }

    @IsTest
    static void disabledRuleCreatesNothing() {
        ReminderService.daysByType = new Map<String, Integer>();
        Application__c app = CareerTestData.newApplication(ApplicationStage.APPLIED);
        app.Stage_Changed_At__c = Datetime.now().addDays(-30);
        app.Next_Action__c = '문의하기';
        app.Next_Action_Date__c = TODAY;
        insert as system app;

        Assert.areEqual(0, ReminderService.sync(new Set<Id>{ app.Id }, TODAY).size());
    }

    @IsTest
    static void shippedRulesUseValidTypes() {
        Set<String> types = new Set<String>();
        for (Schema.PicklistEntry entry : Reminder__c.Type__c.getDescribe().getPicklistValues()) {
            types.add(entry.getValue());
        }
        Assert.isTrue(types.containsAll(ReminderService.daysByType.keySet()));
    }

    @IsTest
    static void digestGroupsMessagesByOwner() {
        Application__c first = CareerTestData.application(ApplicationStage.APPLIED);
        Application__c second = CareerTestData.application(ApplicationStage.APPLIED);

        List<ReminderNotifier.Digest> digests = ReminderNotifier.digests(
            new List<Reminder__c>{
                new Reminder__c(Application__c = first.Id, Message__c = '첫 번째'),
                new Reminder__c(Application__c = second.Id, Message__c = '두 번째')
            }
        );

        Assert.areEqual(1, digests.size());
        Assert.areEqual(UserInfo.getUserId(), digests[0].ownerId);
        Assert.areEqual('이직 활동 알림 2건', digests[0].title());
        Assert.areEqual('첫 번째\n두 번째', digests[0].body());
    }

    @IsTest
    static void batchCreatesRemindersForActiveApplications() {
        useRules();
        Application__c active = CareerTestData.newApplication(ApplicationStage.APPLIED);
        active.Stage_Changed_At__c = Datetime.now().addDays(-20);
        Application__c closed = CareerTestData.newApplication(ApplicationStage.REJECTED);
        closed.Stage_Changed_At__c = Datetime.now().addDays(-20);
        insert as system new List<Application__c>{ active, closed };

        Test.startTest();
        Database.executeBatch(new ReminderBatch());
        Test.stopTest();

        Assert.areEqual(
            active.Id,
            [SELECT Application__c FROM Reminder__c WITH SYSTEM_MODE].Application__c
        );
    }

    @IsTest
    static void dailyJobRunsAtEight() {
        // 조직에 실제 작업이 예약되어 있어도 이름이 겹치지 않게 한다.
        Id jobId = ReminderBatch.scheduleDaily('Career Tracker 테스트 ' + Datetime.now().getTime());

        CronTrigger job = [SELECT CronExpression FROM CronTrigger WHERE Id = :jobId];
        Assert.areEqual('0 0 8 * * ?', job.CronExpression);
    }

    private static Datetime noonIn(Integer days) {
        return Datetime.newInstance(TODAY.addDays(days), Time.newInstance(12, 0, 0, 0));
    }
}
