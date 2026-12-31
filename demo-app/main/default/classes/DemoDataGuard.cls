/**
 * 데모 데이터가 있는 조직에 일반 기업이 들어오는 것을 막는다. 반대 방향도 같다.
 * demo-app에만 있으므로 개인용 조직에는 영향을 주지 않는다.
 */
public with sharing class DemoDataGuard {
    /** 저장된 뒤의 상태를 봐야 하므로 after 트리거에서 부른다. */
    public static void rejectMixing(List<Company__c> companies, Map<Id, Company__c> oldById) {
        List<Company__c> changed = new List<Company__c>();
        for (Company__c company : companies) {
            if (oldById == null || oldById.get(company.Id).Is_Demo__c != company.Is_Demo__c) {
                changed.add(company);
            }
        }
        if (changed.isEmpty() || !DataOrigin.isMixed()) {
            return;
        }
        for (Company__c company : changed) {
            company.addError(
                '데모 데이터와 일반 데이터를 한 조직에 함께 둘 수 없습니다. 실제 지원 기록은 개인용 조직에 등록하세요.'
            );
        }
    }
}
