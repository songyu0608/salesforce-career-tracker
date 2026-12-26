/** 전형 노선도의 역 하나. */
public class DashboardStation {
    @AuraEnabled
    public String stage;
    @AuraEnabled
    public String label;
    /** 지금 이 단계에 있는 지원 수 */
    @AuraEnabled
    public Integer currentCount;
    /** 이 단계까지 도달한 적이 있는 지원 수 */
    @AuraEnabled
    public Integer reachedCount;
    /** 이전 단계 도달 건 중 이 단계까지 온 비율(%). 첫 단계이거나 분모가 0이면 null */
    @AuraEnabled
    public Integer passRate;
    /** 이 단계를 떠날 때까지 걸린 평균 일수. 기록이 없으면 null */
    @AuraEnabled
    public Decimal averageDays;
}
