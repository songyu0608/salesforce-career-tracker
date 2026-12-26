@IsTest
private class DemoDataServiceTest {
    @IsTest
    static void reloadBuildsConsistentDemo() {
        DemoDataService.reload();

        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Company__c WHERE Is_Demo__c = FALSE WITH SYSTEM_MODE]
        );
        Assert.areEqual(10, [SELECT COUNT() FROM Application__c WITH SYSTEM_MODE]);
        Assert.areEqual(
            7,
            [SELECT COUNT() FROM Application__c WHERE Is_Active__c = TRUE WITH SYSTEM_MODE]
        );
        // 면접까지 갔던 불합격 건은 전환율 집계에 남아야 한다.
        Assert.areEqual(
            1,
            [
                SELECT COUNT()
                FROM Application__c
                WHERE
                    Stage__c = :ApplicationStage.REJECTED
                    AND Furthest_Stage__c = :ApplicationStage.INTERVIEW
                WITH SYSTEM_MODE
            ]
        );
        Assert.areNotEqual(0, [SELECT COUNT() FROM Reminder__c WITH SYSTEM_MODE]);
    }

    @IsTest
    static void reloadTwiceDoesNotDuplicate() {
        DemoDataService.reload();
        DemoDataService.reload();

        Assert.areEqual(5, [SELECT COUNT() FROM Company__c WITH SYSTEM_MODE]);
        Assert.areEqual(10, [SELECT COUNT() FROM Application__c WITH SYSTEM_MODE]);
    }

    @IsTest
    static void personalDataBlocksDemo() {
        CareerTestData.application(ApplicationStage.APPLIED);

        try {
            DemoDataService.reload();
            Assert.fail('개인 데이터가 있는데도 데모 데이터를 만들었다');
        } catch (DemoDataService.DemoDataException e) {
            Assert.isTrue(e.getMessage().contains('1건'), e.getMessage());
        }
        Assert.areEqual(
            0,
            [SELECT COUNT() FROM Company__c WHERE Is_Demo__c = TRUE WITH SYSTEM_MODE]
        );
    }

    @IsTest
    static void clearKeepsPersonalData() {
        DemoDataService.reload();
        Application__c personal = CareerTestData.application(ApplicationStage.APPLIED);

        DemoDataService.clear();

        Assert.areEqual(personal.Id, [SELECT Id FROM Application__c WITH SYSTEM_MODE].Id);
        Assert.areEqual(1, [SELECT COUNT() FROM Company__c WITH SYSTEM_MODE]);
    }
}
