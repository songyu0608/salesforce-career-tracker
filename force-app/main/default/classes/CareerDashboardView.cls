/** 지원 현황 대시보드의 응답. */
public class CareerDashboardView {
    /** 데모와 일반 데이터가 섞였는지. true이면 나머지 값은 비어 있다. */
    @AuraEnabled
    public Boolean isMixed;
    @AuraEnabled
    public Boolean hasDemoData;
    @AuraEnabled
    public Integer activeCount;
    @AuraEnabled
    public Integer interviewsThisWeek;
    @AuraEnabled
    public List<DashboardStation> stations;
    @AuraEnabled
    public List<DashboardInterview> interviews;
    @AuraEnabled
    public List<DashboardDeadline> deadlines;
    @AuraEnabled
    public List<DashboardReminder> reminders;
}
