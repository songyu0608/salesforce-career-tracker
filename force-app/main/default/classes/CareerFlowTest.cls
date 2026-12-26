/**
 * 레코드 트리거 Flow 두 개와 유효성 검사 규칙을 검증한다.
 */
@IsTest
private class CareerFlowTest {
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
