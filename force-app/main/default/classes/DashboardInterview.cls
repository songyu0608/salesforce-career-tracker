/** 대시보드의 다가오는 면접 한 줄. */
public class DashboardInterview {
    @AuraEnabled
    public Id id;
    @AuraEnabled
    public String companyName;
    @AuraEnabled
    public String roundLabel;
    @AuraEnabled
    public String formatLabel;
    @AuraEnabled
    public Datetime scheduledAt;
    @AuraEnabled
    public Integer prepDone;
    @AuraEnabled
    public Integer prepTotal;
}
