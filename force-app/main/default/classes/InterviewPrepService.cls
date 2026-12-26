/**
 * 면접을 등록하면 Prep_Template__mdt에 정의된 준비 항목을 만든다.
 */
public with sharing class InterviewPrepService {
    @TestVisible
    private static List<Prep_Template__mdt> templates {
        get {
            if (templates == null) {
                templates = Prep_Template__mdt.getAll().values();
            }
            return templates;
        }
        set;
    }

    public static void createChecklists(List<Interview__c> interviews) {
        List<Interview_Prep_Item__c> items = new List<Interview_Prep_Item__c>();
        for (Interview__c interview : interviews) {
            if (interview.Status__c != 'Scheduled') {
                continue;
            }
            for (Prep_Template__mdt template : templates) {
                if (appliesTo(template, interview)) {
                    items.add(
                        new Interview_Prep_Item__c(
                            Interview__c = interview.Id,
                            Name = template.Item__c,
                            Category__c = template.Category__c,
                            Sort_Order__c = template.Sort_Order__c
                        )
                    );
                }
            }
        }
        insert as system items;
    }

    private static Boolean appliesTo(Prep_Template__mdt template, Interview__c interview) {
        return template.Is_Active__c &&
            (String.isBlank(template.Round__c) || template.Round__c == interview.Round__c);
    }
}
