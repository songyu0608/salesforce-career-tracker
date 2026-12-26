@IsTest
private class ApplicationTriggerTest {
    @IsTest
    static void insertRecordsFirstHistory() {
        Application__c app = CareerTestData.application(ApplicationStage.PREPARING);

        app = reload(app.Id);
        Assert.isNotNull(app.Stage_Changed_At__c);
        Assert.areEqual(ApplicationStage.PREPARING, app.Furthest_Stage__c);
        List<Stage_History__c> histories = historiesOf(app.Id);
        Assert.areEqual(1, histories.size());
        Assert.isNull(histories[0].From_Stage__c);
        Assert.areEqual(ApplicationStage.PREPARING, histories[0].To_Stage__c);
    }

    @IsTest
    static void moveRecordsHistoryWithDaysSpent() {
        Application__c app = CareerTestData.newApplication(ApplicationStage.APPLIED);
        app.Stage_Changed_At__c = Datetime.now().addDays(-6);
        insert as system app;

        app.Stage__c = ApplicationStage.SCREENING;
        update as system app;

        Stage_History__c history = [
            SELECT From_Stage__c, To_Stage__c, Days_In_Previous_Stage__c
            FROM Stage_History__c
            WHERE Application__c = :app.Id AND From_Stage__c != NULL
            WITH SYSTEM_MODE
        ];
        Assert.areEqual(ApplicationStage.APPLIED, history.From_Stage__c);
        Assert.areEqual(ApplicationStage.SCREENING, history.To_Stage__c);
        Assert.areEqual(6, history.Days_In_Previous_Stage__c);
        Assert.areEqual(Date.today(), reload(app.Id).Stage_Changed_At__c.date());
    }

    @IsTest
    static void editWithoutStageChangeKeepsHistory() {
        Application__c app = CareerTestData.application(ApplicationStage.APPLIED);

        app.Priority__c = 'High';
        update as system app;

        Assert.areEqual(1, historiesOf(app.Id).size());
    }

    @IsTest
    static void invalidMoveIsRejected() {
        Application__c app = CareerTestData.application(ApplicationStage.WISHLIST);

        app.Stage__c = ApplicationStage.OFFER;
        Database.SaveResult result = Database.update(app, false, AccessLevel.SYSTEM_MODE);

        Assert.isFalse(result.isSuccess());
        Assert.isTrue(result.getErrors()[0].getMessage().contains('바로 옮길 수 없습니다'));
        Assert.areEqual(ApplicationStage.WISHLIST, reload(app.Id).Stage__c);
    }

    @IsTest
    static void rejectionKeepsFurthestStage() {
        Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);

        app.Stage__c = ApplicationStage.REJECTED;
        update as system app;

        Assert.areEqual(ApplicationStage.INTERVIEW, reload(app.Id).Furthest_Stage__c);
    }

    @IsTest
    static void movingBackCorrectsFurthestStage() {
        Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);

        app.Stage__c = ApplicationStage.SCREENING;
        update as system app;

        Assert.areEqual(ApplicationStage.SCREENING, reload(app.Id).Furthest_Stage__c);
    }

    @IsTest
    static void reopeningKeepsFurthestStage() {
        Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
        app.Stage__c = ApplicationStage.REJECTED;
        update as system app;

        app.Stage__c = ApplicationStage.SCREENING;
        update as system app;

        Assert.areEqual(ApplicationStage.INTERVIEW, reload(app.Id).Furthest_Stage__c);
    }

    @IsTest
    static void closedOnInsertUsesAppliedDateForFurthestStage() {
        Application__c withdrawn = CareerTestData.newApplication(ApplicationStage.WITHDRAWN);
        Application__c rejected = CareerTestData.newApplication(ApplicationStage.REJECTED);
        rejected.Applied_Date__c = Date.today().addDays(-30);
        Application__c accepted = CareerTestData.newApplication(ApplicationStage.ACCEPTED);
        insert as system new List<Application__c>{ withdrawn, rejected, accepted };

        Assert.areEqual(ApplicationStage.WISHLIST, reload(withdrawn.Id).Furthest_Stage__c);
        Assert.areEqual(ApplicationStage.APPLIED, reload(rejected.Id).Furthest_Stage__c);
        Assert.areEqual(ApplicationStage.OFFER, reload(accepted.Id).Furthest_Stage__c);
    }

    @IsTest
    static void secondActiveApplicationIsRejected() {
        Application__c first = CareerTestData.application(ApplicationStage.APPLIED);
        Application__c second = new Application__c(
            Job_Posting__c = first.Job_Posting__c,
            Stage__c = ApplicationStage.WISHLIST
        );

        Database.SaveResult result = Database.insert(second, false, AccessLevel.SYSTEM_MODE);

        Assert.isFalse(result.isSuccess());
        Assert.isTrue(result.getErrors()[0].getMessage().contains('진행 중인 지원'));
    }

    @IsTest
    static void duplicatesInOneRequestAreRejected() {
        Id postingId = CareerTestData.posting('중복 공고').Id;
        List<Application__c> apps = new List<Application__c>{
            new Application__c(Job_Posting__c = postingId, Stage__c = ApplicationStage.WISHLIST),
            new Application__c(Job_Posting__c = postingId, Stage__c = ApplicationStage.WISHLIST)
        };

        List<Database.SaveResult> results = Database.insert(apps, false, AccessLevel.SYSTEM_MODE);

        Assert.isTrue(results[0].isSuccess());
        Assert.isFalse(results[1].isSuccess());
    }

    @IsTest
    static void reapplyingAfterRejectionIsAllowed() {
        Application__c first = CareerTestData.application(ApplicationStage.APPLIED);
        first.Stage__c = ApplicationStage.REJECTED;
        update as system first;

        insert as system new Application__c(
            Job_Posting__c = first.Job_Posting__c,
            Stage__c = ApplicationStage.WISHLIST
        );

        // 재지원이 진행 중이면 이전 지원을 다시 열 수 없다.
        first.Stage__c = ApplicationStage.APPLIED;
        Assert.isFalse(Database.update(first, false, AccessLevel.SYSTEM_MODE).isSuccess());
    }

    @IsTest
    static void restoringDuplicateIsRejected() {
        Application__c deleted = CareerTestData.application(ApplicationStage.APPLIED);
        delete as system deleted;
        insert as system new Application__c(
            Job_Posting__c = deleted.Job_Posting__c,
            Stage__c = ApplicationStage.APPLIED
        );

        try {
            undelete as system deleted;
            Assert.fail('진행 중인 지원이 있는 공고의 삭제된 지원이 복원되었다');
        } catch (DmlException e) {
            Assert.isTrue(e.getMessage().contains('이미 진행 중인 지원'), e.getMessage());
        }
        Assert.areEqual(1, [SELECT COUNT() FROM Application__c WITH SYSTEM_MODE]);
    }

    @IsTest
    static void restoringOnlyApplicationIsAllowed() {
        Application__c deleted = CareerTestData.application(ApplicationStage.APPLIED);
        delete as system deleted;

        Assert.isTrue(Database.undelete(deleted.Id, false, AccessLevel.SYSTEM_MODE).isSuccess());
    }

    @IsTest
    static void closingDeletesReminders() {
        Application__c app = CareerTestData.application(ApplicationStage.APPLIED);
        insert as system new Reminder__c(
            Application__c = app.Id,
            Type__c = ReminderService.TYPE_STALE,
            Due_Date__c = Date.today(),
            Unique_Key__c = 'test'
        );

        app.Stage__c = ApplicationStage.WITHDRAWN;
        update as system app;

        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Reminder__c WHERE Application__c = :app.Id WITH SYSTEM_MODE]
        );
    }

    @IsTest
    static void bulkMoveStaysWithinLimits() {
        Id companyId = CareerTestData.company('대량 테스트 기업').Id;
        List<Job_Posting__c> postings = new List<Job_Posting__c>();
        for (Integer i = 0; i < 200; i++) {
            postings.add(new Job_Posting__c(Name = '공고 ' + i, Company__c = companyId));
        }
        insert as system postings;
        List<Application__c> apps = new List<Application__c>();
        for (Job_Posting__c posting : postings) {
            apps.add(
                new Application__c(
                    Job_Posting__c = posting.Id,
                    Stage__c = ApplicationStage.PREPARING
                )
            );
        }
        insert as system apps;

        Test.startTest();
        for (Application__c app : apps) {
            app.Stage__c = ApplicationStage.APPLIED;
        }
        update as system apps;
        Integer queries = Limits.getQueries();
        Test.stopTest();

        Assert.areEqual(400, [SELECT COUNT() FROM Stage_History__c WITH SYSTEM_MODE]);
        Assert.isTrue(queries <= 5, '레코드 수에 비례해 쿼리가 늘면 안 된다: ' + queries);
    }

    private static Application__c reload(Id applicationId) {
        return [
            SELECT Stage__c, Stage_Changed_At__c, Furthest_Stage__c
            FROM Application__c
            WHERE Id = :applicationId
            WITH SYSTEM_MODE
        ];
    }

    private static List<Stage_History__c> historiesOf(Id applicationId) {
        return [
            SELECT From_Stage__c, To_Stage__c
            FROM Stage_History__c
            WHERE Application__c = :applicationId
            WITH SYSTEM_MODE
        ];
    }
}
