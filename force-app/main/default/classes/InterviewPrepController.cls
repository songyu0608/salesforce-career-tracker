/**
 * 면접 준비 체크리스트 조회. 수정과 추가는 LWC가 Lightning Data Service로 처리한다.
 */
public with sharing class InterviewPrepController {
    @AuraEnabled(cacheable=true)
    public static List<Interview_Prep_Item__c> getItems(Id interviewId) {
        return [
            SELECT Id, Name, Category__c, Is_Done__c, Answer__c, Sort_Order__c
            FROM Interview_Prep_Item__c
            WHERE Interview__c = :interviewId
            WITH USER_MODE
            ORDER BY Sort_Order__c NULLS LAST, CreatedDate
        ];
    }
}
