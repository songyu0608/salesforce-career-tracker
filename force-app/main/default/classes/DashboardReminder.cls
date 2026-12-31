/** 대시보드의 확인할 일 한 줄. */
public class DashboardReminder {
    @AuraEnabled
    public Id id;
    @AuraEnabled
    public Id targetId;
    @AuraEnabled
    public String type;
    @AuraEnabled
    public String typeLabel;
    @AuraEnabled
    public String message;
    @AuraEnabled
    public Date dueDate;
}
