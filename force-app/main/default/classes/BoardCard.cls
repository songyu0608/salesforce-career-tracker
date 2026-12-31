/** 보드의 지원 카드 한 장. */
public class BoardCard {
    @AuraEnabled
    public Id id;
    @AuraEnabled
    public String stage;
    @AuraEnabled
    public String companyName;
    @AuraEnabled
    public String postingName;
    @AuraEnabled
    public String priority;
    @AuraEnabled
    public Integer daysInStage;
    @AuraEnabled
    public String nextAction;
    @AuraEnabled
    public Date nextActionDate;
    @AuraEnabled
    public Datetime nextInterviewAt;
}
