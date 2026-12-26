/**
 * 조직에 데모 데이터와 일반 데이터가 함께 있는지 판단한다. 기준은 Company__c.Is_Demo__c다.
 * 다른 사용자가 소유한 기업까지 확인해야 하므로 공유 규칙과 필드 권한을 적용하지 않는다. 기업
 * 내용은 돌려주지 않고 있는지 여부만 알린다.
 */
public without sharing class DataOrigin {
    /** 데모 조직에서는 섞인 데이터를 저장할 수 없으므로 화면 테스트는 결과를 지정한다. */
    @TestVisible
    private static Boolean mixedInTest;

    public static Boolean isMixed() {
        return mixedInTest ?? (hasCompany(true) && hasCompany(false));
    }

    public static Boolean hasDemoData() {
        return hasCompany(true);
    }

    private static Boolean hasCompany(Boolean isDemo) {
        return ![
                SELECT Id
                FROM Company__c
                WHERE Is_Demo__c = :isDemo
                WITH SYSTEM_MODE
                LIMIT 1
            ]
            .isEmpty();
    }
}
