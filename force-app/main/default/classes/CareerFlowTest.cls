/**
 * 레코드 트리거 Flow 두 개와 유효성 검사 규칙을 검증한다.
 */
@IsTest
private class CareerFlowTest {
    @IsTest
    static void onlyKnownSubmittedStagesReceiveAnAppliedDate() {
        List<String> stages = new List<String>();
        stages.addAll(ApplicationStage.PIPELINE);
        stages.addAll(ApplicationStage.OUTCOMES);
        Set<String> submitted = new Set<String>{
            ApplicationStage.APPLIED,
            ApplicationStage.SCREENING,
            ApplicationStage.INTERVIEW,
            ApplicationStage.OFFER,
            ApplicationStage.ACCEPTED,
            ApplicationStage.REJECTED
        };
        Id companyId = CareerTestData.company('지원일 실습').Id;
        List<Job_Posting__c> postings = new List<Job_Posting__c>();
        for (String stage : stages) {
            postings.add(new Job_Posting__c(Name = '합성 공고 ' + stage, Company__c = companyId));
        }
        insert as system postings;
        List<Application__c> apps = new List<Application__c>();
        for (Integer i = 0; i < stages.size(); i++) {
            apps.add(new Application__c(Job_Posting__c = postings[i].Id, Stage__c = stages[i]));
        }
        insert as system apps;

        List<Application__c> saved = [
            SELECT Stage__c, Applied_Date__c
            FROM Application__c
            WHERE Id IN :apps
            WITH SYSTEM_MODE
        ];
        Assert.areEqual(stages.size(), saved.size());
        for (Application__c app : saved) {
            Date expected = submitted.contains(app.Stage__c) ? Date.today() : null;
            Assert.areEqual(expected, app.Applied_Date__c, app.Stage__c);
        }
    }

    @IsTest
    static void twoScheduledInterviewsAdvanceOnceAndKeepSeparateChecklists() {
        Application__c app = CareerTestData.application(ApplicationStage.SCREENING);
        InterviewPrepService.templates = new List<Prep_Template__mdt>{
            new Prep_Template__mdt(
                Item__c = '합성 발표 연습',
                Category__c = 'Question',
                Sort_Order__c = 10,
                Is_Active__c = true
            )
        };
        Interview__c first = CareerTestData.interview(app.Id, Datetime.now().addDays(2));
        Assert.areEqual(ApplicationStage.INTERVIEW, stageOf(app.Id));
        Interview__c second = new Interview__c(
            Application__c = app.Id,
            Round__c = 'Second',
            Status__c = 'Scheduled',
            Scheduled_At__c = Datetime.now().addDays(5)
        );
        insert as system second;

        Assert.areEqual(ApplicationStage.INTERVIEW, stageOf(app.Id));
        List<Stage_History__c> changes = [
            SELECT From_Stage__c, To_Stage__c
            FROM Stage_History__c
            WHERE Application__c = :app.Id AND From_Stage__c != NULL
            WITH SYSTEM_MODE
        ];
        Assert.areEqual(1, changes.size());
        Assert.areEqual(ApplicationStage.SCREENING, changes[0].From_Stage__c);
        Assert.areEqual(ApplicationStage.INTERVIEW, changes[0].To_Stage__c);
        List<Interview_Prep_Item__c> items = [
            SELECT Interview__c
            FROM Interview_Prep_Item__c
            WHERE Interview__c IN (:first.Id, :second.Id)
            WITH SYSTEM_MODE
        ];
        Assert.areEqual(2, items.size());
        Assert.areNotEqual(items[0].Interview__c, items[1].Interview__c);
    }

    @IsTest
    static void cancelledInterviewDoesNotAdvanceOrCreateItems() {
        Application__c app = CareerTestData.application(ApplicationStage.SCREENING);
        insert as system new Interview__c(
            Application__c = app.Id,
            Round__c = 'First',
            Status__c = 'Cancelled',
            Scheduled_At__c = Datetime.now().addDays(1)
        );
        Assert.areEqual(ApplicationStage.SCREENING, stageOf(app.Id));
        Assert.areEqual(0, [SELECT COUNT() FROM Interview_Prep_Item__c WITH SYSTEM_MODE]);
    }

    @IsTest
    static void applyingFillsAppliedDate() {
        Application__c app = CareerTestData.application(ApplicationStage.PREPARING);
        Assert.isNull(appliedDateOf(app.Id));

        app.Stage__c = ApplicationStage.APPLIED;
        update as system app;

        Assert.areEqual(Date.today(), appliedDateOf(app.Id));
    }

    @IsTest
    static void enteredAppliedDateIsKept() {
        Application__c app = CareerTestData.newApplication(ApplicationStage.APPLIED);
        app.Applied_Date__c = Date.today().addDays(-10);
        insert as system app;

        Assert.areEqual(Date.today().addDays(-10), appliedDateOf(app.Id));
    }

    @IsTest
    static void schedulingInterviewMovesApplicationAndRecordsHistory() {
        Application__c app = CareerTestData.application(ApplicationStage.APPLIED);

        CareerTestData.interview(app.Id, Datetime.now().addDays(3));

        Assert.areEqual(ApplicationStage.INTERVIEW, stageOf(app.Id));
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Stage_History__c
                WHERE Application__c = :app.Id AND To_Stage__c = :ApplicationStage.INTERVIEW
                WITH SYSTEM_MODE
            ]
        );
    }

    @IsTest
    static void casualTalkBeforeApplyingKeepsStage() {
        Application__c app = CareerTestData.application(ApplicationStage.WISHLIST);

        CareerTestData.interview(app.Id, Datetime.now().addDays(3));

        Assert.areEqual(ApplicationStage.WISHLIST, stageOf(app.Id));
    }

    @IsTest
    static void futureInterviewCannotBeCompleted() {
        Application__c app = CareerTestData.application(ApplicationStage.APPLIED);
        Interview__c interview = CareerTestData.interview(app.Id, Datetime.now().addDays(1));

        interview.Status__c = 'Completed';

        Assert.isFalse(Database.update(interview, false, AccessLevel.SYSTEM_MODE).isSuccess());
    }

    @IsTest
    static void salaryRangeMustBeOrdered() {
        Job_Posting__c posting = CareerTestData.posting('연봉 범위 공고');
        posting.Salary_Min__c = 70000000;
        posting.Salary_Max__c = 60000000;

        Assert.isFalse(Database.update(posting, false, AccessLevel.SYSTEM_MODE).isSuccess());
    }

    @IsTest
    static void nextActionDateNeedsNextAction() {
        Application__c app = CareerTestData.application(ApplicationStage.APPLIED);
        app.Next_Action_Date__c = Date.today();

        Assert.isFalse(Database.update(app, false, AccessLevel.SYSTEM_MODE).isSuccess());
    }

    private static Date appliedDateOf(Id applicationId) {
        return [
            SELECT Applied_Date__c
            FROM Application__c
            WHERE Id = :applicationId
            WITH SYSTEM_MODE
        ]
        .Applied_Date__c;
    }

    private static String stageOf(Id applicationId) {
        return [SELECT Stage__c FROM Application__c WHERE Id = :applicationId WITH SYSTEM_MODE]
        .Stage__c;
    }
}
