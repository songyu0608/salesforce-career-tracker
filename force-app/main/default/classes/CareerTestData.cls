/**
 * 테스트용 레코드. 모든 값은 가상이다.
 *
 * API 67.0부터 접근 모드를 적지 않은 SOQL과 DML은 사용자 모드로 실행된다. 테스트 준비와 검증은
 * 실행 사용자의 권한과 무관해야 하므로 시스템 모드를 명시한다.
 */
@IsTest
public with sharing class CareerTestData {
    /** USER_MODE 쿼리가 필드 권한을 확인하므로 실행 사용자에게 권한 집합을 할당한다. */
    public static void grantAccess() {
        System.runAs(new User(Id = UserInfo.getUserId())) {
            PermissionSet access = [
                SELECT Id
                FROM PermissionSet
                WHERE Name = 'Career_Tracker_User'
            ];
            Boolean assigned = ![
                    SELECT Id
                    FROM PermissionSetAssignment
                    WHERE PermissionSetId = :access.Id AND AssigneeId = :UserInfo.getUserId()
                ]
                .isEmpty();
            if (!assigned) {
                insert new PermissionSetAssignment(
                    PermissionSetId = access.Id,
                    AssigneeId = UserInfo.getUserId()
                );
            }
        }
    }

    public static Company__c company(String name) {
        Company__c company = new Company__c(Name = name);
        insert as system company;
        return company;
    }

    public static Job_Posting__c posting(String name) {
        Job_Posting__c posting = new Job_Posting__c(
            Name = name,
            Company__c = company('테스트 기업').Id
        );
        insert as system posting;
        return posting;
    }

    public static Application__c application(String stage) {
        Application__c app = newApplication(stage);
        insert as system app;
        return app;
    }

    public static Application__c newApplication(String stage) {
        return new Application__c(
            Job_Posting__c = posting('Salesforce 개발자').Id,
            Stage__c = stage
        );
    }

    public static Interview__c interview(Id applicationId, Datetime scheduledAt) {
        Interview__c interview = new Interview__c(
            Application__c = applicationId,
            Round__c = 'First',
            Status__c = 'Scheduled',
            Scheduled_At__c = scheduledAt
        );
        insert as system interview;
        return interview;
    }
}
