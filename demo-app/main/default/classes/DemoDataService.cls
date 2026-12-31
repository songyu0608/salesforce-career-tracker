/**
 * 공개 데모용 가상 데이터. 개인용 조직에는 demo-app 폴더를 배포하지 않는다.
 * 데모가 아닌 기업이 하나라도 있으면 실행을 거부해 개인 데이터와 섞이지 않게 한다.
 */
public with sharing class DemoDataService {
    public class DemoDataException extends Exception {
    }

    /** 지원 한 건의 시나리오. 단계는 거쳐 간 순서대로, 값은 며칠 전에 들어갔는지를 뜻한다. */
    private class Scenario {
        private final Job_Posting__c posting;
        private final List<String> path = new List<String>();
        private final List<Integer> daysAgo = new List<Integer>();
        private final Application__c app = new Application__c();

        private Scenario(Job_Posting__c posting) {
            this.posting = posting;
        }

        private Scenario step(String stage, Integer days) {
            path.add(stage);
            daysAgo.add(days);
            return this;
        }

        private Scenario priority(String value) {
            app.Priority__c = value;
            return this;
        }

        private Scenario todo(String action, Integer dueInDays) {
            app.Next_Action__c = action;
            app.Next_Action_Date__c = Date.today().addDays(dueInDays);
            return this;
        }

        private Scenario closed(String reason) {
            app.Closed_Reason__c = reason;
            return this;
        }

        private Application__c build() {
            app.Job_Posting__c = posting.Id;
            app.Stage__c = path[path.size() - 1];
            app.Stage_Changed_At__c = Datetime.now().addDays(-daysAgo[daysAgo.size() - 1]);
            Integer appliedAt = path.indexOf(ApplicationStage.APPLIED);
            if (appliedAt >= 0) {
                app.Applied_Date__c = Date.today().addDays(-daysAgo[appliedAt]);
            }
            return app;
        }

        private String furthestStage() {
            String result;
            for (String stage : path) {
                result = ApplicationStage.later(stage, result);
            }
            return result;
        }

        private List<Stage_History__c> histories() {
            List<Stage_History__c> result = new List<Stage_History__c>();
            for (Integer i = 0; i < path.size(); i++) {
                Boolean first = i == 0;
                result.add(
                    new Stage_History__c(
                        Application__c = app.Id,
                        From_Stage__c = first ? null : path[i - 1],
                        To_Stage__c = path[i],
                        Changed_At__c = Datetime.now().addDays(-daysAgo[i]),
                        Days_In_Previous_Stage__c = first ? null : daysAgo[i - 1] - daysAgo[i]
                    )
                );
            }
            return result;
        }
    }

    /** 기존 데모 데이터를 지우고 오늘 날짜 기준으로 다시 만든다. */
    public static void reload() {
        assertNoPersonalData();
        clear();

        List<Scenario> scenarios = scenarios(insertPostings(insertCompanies()));
        List<Application__c> apps = new List<Application__c>();
        for (Scenario scenario : scenarios) {
            apps.add(scenario.build());
        }
        insert as system apps;
        replaceHistories(scenarios);
        insertInterviews(apps);
        ReminderService.sync(new Map<Id, Application__c>(apps).keySet(), Date.today());
    }

    /** 데모 표시가 있는 기업과 그 하위 레코드만 지운다. */
    public static void clear() {
        // 면접, 이력, 알림은 지원과 주종 관계라 함께 삭제된다.
        delete as system [
            SELECT Id
            FROM Application__c
            WHERE Job_Posting__r.Company__r.Is_Demo__c = TRUE
            WITH SYSTEM_MODE
        ];
        delete as system [
            SELECT Id
            FROM Job_Posting__c
            WHERE Company__r.Is_Demo__c = TRUE
            WITH SYSTEM_MODE
        ];
        delete as system [SELECT Id FROM Company__c WHERE Is_Demo__c = TRUE WITH SYSTEM_MODE];
    }

    private static void assertNoPersonalData() {
        Integer personal = new PersonalDataCounter().count();
        if (personal > 0) {
            throw new DemoDataException(
                '데모가 아닌 기업이 ' +
                    personal +
                    '건 있습니다. 개인 데이터가 있는 조직에는 데모 데이터를 넣을 수 없습니다.'
            );
        }
    }

    /** 다른 사용자가 소유한 기업까지 세기 위해 공유 규칙을 적용하지 않는다. */
    private without sharing class PersonalDataCounter {
        private Integer count() {
            return [SELECT COUNT() FROM Company__c WHERE Is_Demo__c = FALSE WITH SYSTEM_MODE];
        }
    }

    private static List<Company__c> insertCompanies() {
        List<Company__c> companies = new List<Company__c>{
            company('샘플클라우드', 'SaaS', '서울 강남구', 'High'),
            company('데모테크 컨설팅', 'IT_Services', '서울 중구', 'High'),
            company('가상모빌리티', 'Manufacturing', '경기 성남시', 'Medium'),
            company('예시파이낸스', 'Finance', '서울 영등포구', 'Medium'),
            company('견본커머스', 'Retail', '원격 근무', 'Low')
        };
        insert as system companies;
        return companies;
    }

    private static Company__c company(
        String name,
        String industry,
        String location,
        String interest
    ) {
        return new Company__c(
            Name = name,
            Industry__c = industry,
            Location__c = location,
            Interest_Level__c = interest,
            Website__c = 'https://example.com',
            Notes__c = '공개 데모를 위해 만든 가상 기업입니다.',
            Is_Demo__c = true
        );
    }

    private static List<Job_Posting__c> insertPostings(List<Company__c> companies) {
        List<Job_Posting__c> postings = new List<Job_Posting__c>{
            posting(companies[0], 'Salesforce 개발자', 'Hybrid', 'Direct', 65, 85, null),
            posting(companies[0], '플랫폼 엔지니어', 'Remote', 'Referral', 70, 90, null),
            posting(companies[1], 'Salesforce 컨설턴트', 'Hybrid', 'Agent', 60, 80, null),
            posting(companies[1], 'CRM 솔루션 아키텍트', 'Onsite', 'Scout', 80, 110, null),
            posting(companies[2], 'CRM 시스템 담당자', 'Onsite', 'Job_Site', 55, 70, 4),
            posting(companies[2], '사내 시스템 개발자', 'Hybrid', 'Job_Site', 55, 75, 12),
            posting(companies[3], 'Apex 백엔드 개발자', 'Hybrid', 'Agent', 65, 90, null),
            posting(companies[3], '업무 자동화 엔지니어', 'Hybrid', 'Direct', 60, 80, null),
            posting(companies[4], 'LWC 프런트엔드 개발자', 'Remote', 'Job_Site', 55, 75, null),
            posting(companies[4], 'Commerce Cloud 개발자', 'Remote', 'Scout', 60, 85, null)
        };
        insert as system postings;
        return postings;
    }

    private static Job_Posting__c posting(
        Company__c company,
        String name,
        String workStyle,
        String source,
        Integer minMillion,
        Integer maxMillion,
        Integer deadlineInDays
    ) {
        return new Job_Posting__c(
            Company__c = company.Id,
            Name = name,
            Work_Style__c = workStyle,
            Source__c = source,
            Salary_Min__c = minMillion * 1000000,
            Salary_Max__c = maxMillion * 1000000,
            Deadline__c = deadlineInDays == null ? null : Date.today().addDays(deadlineInDays),
            Posting_URL__c = 'https://example.com/jobs',
            Required_Skills__c = 'Apex, SOQL, LWC, Flow'
        );
    }

    private static List<Scenario> scenarios(List<Job_Posting__c> postings) {
        return new List<Scenario>{
            new Scenario(postings[0])
                .step(ApplicationStage.WISHLIST, 32)
                .step(ApplicationStage.APPLIED, 28)
                .step(ApplicationStage.SCREENING, 24)
                .step(ApplicationStage.INTERVIEW, 15)
                .priority('High'),
            new Scenario(postings[1])
                .step(ApplicationStage.PREPARING, 20)
                .step(ApplicationStage.APPLIED, 14)
                .step(ApplicationStage.SCREENING, 9)
                .priority('Medium'),
            new Scenario(postings[2])
                .step(ApplicationStage.WISHLIST, 45)
                .step(ApplicationStage.APPLIED, 41)
                .step(ApplicationStage.SCREENING, 36)
                .step(ApplicationStage.INTERVIEW, 27)
                .step(ApplicationStage.OFFER, 3)
                .priority('High')
                .todo('처우 조건 회신', 2),
            new Scenario(postings[3])
                .step(ApplicationStage.APPLIED, 22)
                .step(ApplicationStage.SCREENING, 18)
                .step(ApplicationStage.INTERVIEW, 6)
                .priority('High'),
            new Scenario(postings[4])
                .step(ApplicationStage.WISHLIST, 6)
                .step(ApplicationStage.PREPARING, 2)
                .priority('Medium')
                .todo('이력서에 자동화 사례 추가', 1),
            new Scenario(postings[5]).step(ApplicationStage.WISHLIST, 3).priority('Low'),
            new Scenario(postings[6])
                .step(ApplicationStage.PREPARING, 18)
                .step(ApplicationStage.APPLIED, 13)
                .priority('Medium'),
            new Scenario(postings[7])
                .step(ApplicationStage.APPLIED, 50)
                .step(ApplicationStage.SCREENING, 46)
                .step(ApplicationStage.INTERVIEW, 35)
                .step(ApplicationStage.REJECTED, 26)
                .closed('실무 경험 연차 부족'),
            new Scenario(postings[8])
                .step(ApplicationStage.APPLIED, 38)
                .step(ApplicationStage.REJECTED, 30)
                .closed('서류 불합격'),
            new Scenario(postings[9])
                .step(ApplicationStage.WISHLIST, 25)
                .step(ApplicationStage.PREPARING, 21)
                .step(ApplicationStage.WITHDRAWN, 17)
                .closed('희망 직무와 다름')
        };
    }

    /** 트리거는 등록 시점의 이력 1건만 남기므로, 데모에서는 시나리오의 전체 경로로 바꾼다. */
    private static void replaceHistories(List<Scenario> scenarios) {
        Set<Id> applicationIds = new Set<Id>();
        List<Application__c> furthest = new List<Application__c>();
        List<Stage_History__c> histories = new List<Stage_History__c>();
        for (Scenario scenario : scenarios) {
            applicationIds.add(scenario.app.Id);
            furthest.add(
                new Application__c(
                    Id = scenario.app.Id,
                    Furthest_Stage__c = scenario.furthestStage()
                )
            );
            histories.addAll(scenario.histories());
        }
        delete as system [
            SELECT Id
            FROM Stage_History__c
            WHERE Application__c IN :applicationIds
            WITH SYSTEM_MODE
        ];
        update as system furthest;
        insert as system histories;
    }

    private static void insertInterviews(List<Application__c> apps) {
        List<Interview__c> interviews = new List<Interview__c>{
            interview(apps[0], 'First', 'Online', -8, 14, 'Completed', 'Passed', '개발 팀장'),
            interview(apps[0], 'Second', 'Onsite', 2, 15, 'Scheduled', 'Pending', '개발 본부장'),
            interview(apps[2], 'First', 'Online', -21, 10, 'Completed', 'Passed', '컨설팅 매니저'),
            interview(apps[2], 'Final', 'Onsite', -10, 16, 'Completed', 'Passed', '사업부장'),
            interview(apps[3], 'First', 'Online', 5, 11, 'Scheduled', 'Pending', '아키텍트'),
            interview(apps[7], 'First', 'Online', -28, 14, 'Completed', 'Failed', '개발 팀장')
        };
        insert as system interviews;
        completePrepItems(interviews[1].Id, 5);
        completePrepItems(interviews[4].Id, 2);
    }

    private static Interview__c interview(
        Application__c app,
        String round,
        String format,
        Integer dayOffset,
        Integer hour,
        String status,
        String result,
        String interviewerRole
    ) {
        return new Interview__c(
            Application__c = app.Id,
            Round__c = round,
            Format__c = format,
            Scheduled_At__c = Datetime.newInstance(
                Date.today().addDays(dayOffset),
                Time.newInstance(hour, 0, 0, 0)
            ),
            Status__c = status,
            Result__c = result,
            Interviewer_Role__c = interviewerRole,
            Location__c = format == 'Online' ? 'https://example.com/meeting' : '가상 회의실 A'
        );
    }

    private static void completePrepItems(Id interviewId, Integer count) {
        List<Interview_Prep_Item__c> items = [
            SELECT Id
            FROM Interview_Prep_Item__c
            WHERE Interview__c = :interviewId
            WITH SYSTEM_MODE
            ORDER BY Sort_Order__c
            LIMIT :count
        ];
        for (Interview_Prep_Item__c item : items) {
            item.Is_Done__c = true;
        }
        update as system items;
    }
}
