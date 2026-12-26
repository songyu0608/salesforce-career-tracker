/**
 * 지원 현황 대시보드. 집계는 SOQL에서 끝내고 화면에는 표시할 값만 넘긴다.
 */
public with sharing class CareerDashboardController {
    private static final Integer LOOKAHEAD_DAYS = 14;
    private static final Integer THIS_WEEK_DAYS = 7;
    private static final Integer LIST_LIMIT = 5;
    private static final Integer REMINDER_LIMIT = 20;

    public class Dashboard {
        @AuraEnabled
        public Boolean hasDemoData;
        @AuraEnabled
        public Integer activeCount;
        @AuraEnabled
        public Integer interviewsThisWeek;
        @AuraEnabled
        public List<Station> stations;
        @AuraEnabled
        public List<UpcomingInterview> interviews;
        @AuraEnabled
        public List<Deadline> deadlines;
        @AuraEnabled
        public List<ReminderItem> reminders;
    }

    /** 전형 노선도의 역 하나. */
    public class Station {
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

    public class UpcomingInterview {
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

    public class Deadline {
        @AuraEnabled
        public Id applicationId;
        @AuraEnabled
        public String companyName;
        @AuraEnabled
        public String postingName;
        @AuraEnabled
        public Date dueDate;
    }

    public class ReminderItem {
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

    @AuraEnabled
    public static Dashboard getDashboard() {
        Dashboard result = new Dashboard();
        result.hasDemoData = ![
                SELECT Id
                FROM Company__c
                WHERE Is_Demo__c = TRUE
                WITH USER_MODE
                LIMIT 1
            ]
            .isEmpty();
        result.activeCount = [
            SELECT COUNT()
            FROM Application__c
            WHERE Is_Active__c = TRUE
            WITH USER_MODE
        ];
        result.interviewsThisWeek = [
            SELECT COUNT()
            FROM Interview__c
            WHERE
                Status__c = 'Scheduled'
                AND Scheduled_At__c >= :Datetime.now()
                AND Scheduled_At__c < :Datetime.now().addDays(THIS_WEEK_DAYS)
            WITH USER_MODE
        ];
        result.stations = stations();
        result.interviews = interviews();
        result.deadlines = deadlines();
        result.reminders = reminders();
        return result;
    }

    @AuraEnabled
    public static void dismissReminder(Id reminderId) {
        try {
            update as user new Reminder__c(Id = reminderId, Is_Dismissed__c = true);
        } catch (DmlException e) {
            throw UserFacingError.wrap(e);
        }
    }

    private static List<Station> stations() {
        Map<String, Integer> currentByStage = new Map<String, Integer>();
        for (AggregateResult row : [
            SELECT Stage__c stage, COUNT(Id) total
            FROM Application__c
            WITH USER_MODE
            GROUP BY Stage__c
        ]) {
            currentByStage.put((String) row.get('stage'), (Integer) row.get('total'));
        }
        Map<String, Integer> furthestByStage = new Map<String, Integer>();
        for (AggregateResult row : [
            SELECT Furthest_Stage__c stage, COUNT(Id) total
            FROM Application__c
            WITH USER_MODE
            GROUP BY Furthest_Stage__c
        ]) {
            furthestByStage.put((String) row.get('stage'), (Integer) row.get('total'));
        }
        Map<String, Decimal> daysByStage = new Map<String, Decimal>();
        for (AggregateResult row : [
            SELECT From_Stage__c stage, AVG(Days_In_Previous_Stage__c) days
            FROM Stage_History__c
            WHERE From_Stage__c != NULL
            WITH USER_MODE
            GROUP BY From_Stage__c
        ]) {
            daysByStage.put((String) row.get('stage'), (Decimal) row.get('days'));
        }

        // 뒤 단계까지 간 지원은 앞 단계도 거친 것으로 보고, 뒤에서부터 누적한다.
        List<Station> result = new List<Station>();
        Integer reached = 0;
        for (Integer i = ApplicationStage.PIPELINE.size() - 1; i >= 0; i--) {
            String stage = ApplicationStage.PIPELINE[i];
            reached += valueOrZero(furthestByStage.get(stage));
            Station station = new Station();
            station.stage = stage;
            station.label = ApplicationStage.labelOf(stage);
            station.currentCount = valueOrZero(currentByStage.get(stage));
            station.reachedCount = reached;
            Decimal days = daysByStage.get(stage);
            station.averageDays = days == null ? null : days.setScale(1, RoundingMode.HALF_UP);
            if (result.isEmpty()) {
                result.add(station);
            } else {
                result[0].passRate = percent(result[0].reachedCount, reached);
                result.add(0, station);
            }
        }
        return result;
    }

    private static List<UpcomingInterview> interviews() {
        List<UpcomingInterview> result = new List<UpcomingInterview>();
        for (Interview__c interview : [
            SELECT
                Id,
                Application__r.Company_Name__c,
                Round__c,
                Format__c,
                Scheduled_At__c,
                Prep_Done__c,
                Prep_Total__c
            FROM Interview__c
            WHERE
                Status__c = 'Scheduled'
                AND Scheduled_At__c >= :Datetime.now()
                AND Scheduled_At__c < :Datetime.now().addDays(LOOKAHEAD_DAYS)
            WITH USER_MODE
            ORDER BY Scheduled_At__c
            LIMIT :LIST_LIMIT
        ]) {
            UpcomingInterview item = new UpcomingInterview();
            item.id = interview.Id;
            item.companyName = interview.Application__r.Company_Name__c;
            item.roundLabel = PicklistLabels.labelFor(Interview__c.Round__c, interview.Round__c);
            item.formatLabel = PicklistLabels.labelFor(Interview__c.Format__c, interview.Format__c);
            item.scheduledAt = interview.Scheduled_At__c;
            item.prepDone = interview.Prep_Done__c.intValue();
            item.prepTotal = interview.Prep_Total__c.intValue();
            result.add(item);
        }
        return result;
    }

    private static List<Deadline> deadlines() {
        List<Deadline> result = new List<Deadline>();
        for (Application__c app : [
            SELECT Id, Company_Name__c, Job_Posting__r.Name, Job_Posting__r.Deadline__c
            FROM Application__c
            WHERE
                Stage__c IN (:ApplicationStage.WISHLIST, :ApplicationStage.PREPARING)
                AND Job_Posting__r.Deadline__c >= TODAY
                AND Job_Posting__r.Deadline__c <= :Date.today().addDays(LOOKAHEAD_DAYS)
            WITH USER_MODE
            ORDER BY Job_Posting__r.Deadline__c
            LIMIT :LIST_LIMIT
        ]) {
            Deadline item = new Deadline();
            item.applicationId = app.Id;
            item.companyName = app.Company_Name__c;
            item.postingName = app.Job_Posting__r.Name;
            item.dueDate = app.Job_Posting__r.Deadline__c;
            result.add(item);
        }
        return result;
    }

    private static List<ReminderItem> reminders() {
        List<ReminderItem> result = new List<ReminderItem>();
        for (Reminder__c reminder : [
            SELECT Id, Application__c, Interview__c, Type__c, Message__c, Due_Date__c
            FROM Reminder__c
            WHERE Is_Dismissed__c = FALSE
            WITH USER_MODE
            ORDER BY Due_Date__c
            LIMIT :REMINDER_LIMIT
        ]) {
            ReminderItem item = new ReminderItem();
            item.id = reminder.Id;
            item.targetId = reminder.Interview__c == null
                ? reminder.Application__c
                : reminder.Interview__c;
            item.type = reminder.Type__c;
            item.typeLabel = PicklistLabels.labelFor(Reminder__c.Type__c, reminder.Type__c);
            item.message = reminder.Message__c;
            item.dueDate = reminder.Due_Date__c;
            result.add(item);
        }
        return result;
    }

    private static Integer valueOrZero(Integer value) {
        return value == null ? 0 : value;
    }

    private static Integer percent(Integer part, Integer whole) {
        return whole == 0 ? null : Math.round(part * 100.0 / whole);
    }
}
