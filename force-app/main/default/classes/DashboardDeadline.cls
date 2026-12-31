/** 대시보드의 지원 마감 한 줄. */
public class DashboardDeadline {
    @AuraEnabled
    public Id applicationId;
    @AuraEnabled
    public String companyName;
    @AuraEnabled
    public String postingName;
    @AuraEnabled
    public Date dueDate;
}
