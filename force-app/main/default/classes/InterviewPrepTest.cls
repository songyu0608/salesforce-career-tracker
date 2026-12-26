@IsTest
private class InterviewPrepTest {
    @IsTest
    static void checklistFollowsActiveTemplatesForTheRound() {
        InterviewPrepService.templates = new List<Prep_Template__mdt>{
            template('자기소개', null, 20, true),
            template('기업 조사', null, 10, true),
            template('희망 조건', 'Final', 30, true),
            template('사용 안 함', null, 40, false)
        };
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Application__c app = CareerTestData.application(ApplicationStage.SCREENING);
            Interview__c interview = CareerTestData.interview(app.Id, Datetime.now().addDays(3));

            List<Interview_Prep_Item__c> items = InterviewPrepController.getItems(interview.Id);

            Assert.areEqual(2, items.size());
            Assert.areEqual('기업 조사', items[0].Name);
            Assert.areEqual('자기소개', items[1].Name);
        }
    }

    @IsTest
    static void pastInterviewGetsNoChecklist() {
        Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
        insert as system new Interview__c(
            Application__c = app.Id,
            Round__c = 'First',
            Status__c = 'Completed',
            Scheduled_At__c = Datetime.now().addDays(-3)
        );

        Assert.areEqual(0, [SELECT COUNT() FROM Interview_Prep_Item__c WITH SYSTEM_MODE]);
    }

    @IsTest
    static void prepRateIsRolledUp() {
        InterviewPrepService.templates = new List<Prep_Template__mdt>{
            template('항목 1', null, 10, true),
            template('항목 2', null, 20, true)
        };
        Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
        Interview__c interview = CareerTestData.interview(app.Id, Datetime.now().addDays(3));

        Interview_Prep_Item__c item = [
            SELECT Id
            FROM Interview_Prep_Item__c
            WITH SYSTEM_MODE
            ORDER BY Sort_Order__c
            LIMIT 1
        ];
        item.Is_Done__c = true;
        update as system item;

        interview = [
            SELECT Prep_Done__c, Prep_Total__c, Prep_Rate__c
            FROM Interview__c
            WHERE Id = :interview.Id
            WITH SYSTEM_MODE
        ];
        Assert.areEqual(1, interview.Prep_Done__c);
        Assert.areEqual(2, interview.Prep_Total__c);
        Assert.areEqual(50, interview.Prep_Rate__c);
    }

    @IsTest
    static void shippedTemplatesUseValidCategories() {
        Set<String> categories = new Set<String>();
        for (
            Schema.PicklistEntry entry : Interview_Prep_Item__c.Category__c.getDescribe()
                .getPicklistValues()
        ) {
            categories.add(entry.getValue());
        }
        for (Prep_Template__mdt template : Prep_Template__mdt.getAll().values()) {
            Assert.isTrue(categories.contains(template.Category__c), template.DeveloperName);
        }
    }

    private static Prep_Template__mdt template(
        String item,
        String round,
        Integer sortOrder,
        Boolean active
    ) {
        return new Prep_Template__mdt(
            Item__c = item,
            Category__c = 'Question',
            Round__c = round,
            Sort_Order__c = sortOrder,
            Is_Active__c = active
        );
    }
}
