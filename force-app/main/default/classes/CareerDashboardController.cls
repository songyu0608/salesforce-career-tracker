/**
 * 지원 현황 대시보드. 집계는 SOQL에서 끝내고 화면에는 표시할 값만 넘긴다.
 */
public with sharing class CareerDashboardController {
    private static final Integer LOOKAHEAD_DAYS = 14;
    private static final Integer THIS_WEEK_DAYS = 7;
    private static final Integer LIST_LIMIT = 5;
    private static final Integer REMINDER_LIMIT = 20;

    @AuraEnabled
    public static CareerDashboardView getDashboard() {
        return dashboardAt(Datetime.now());
    }

    // 같은 화면의 7일 건수와 14일 목록은 동일한 기준 시각을 사용한다.
    @TestVisible
    private static CareerDashboardView dashboardAt(Datetime asOf) {
        CareerDashboardView result = new CareerDashboardView();
        result.isMixed = DataOrigin.isMixed();
        if (result.isMixed) {
            // 가상 데이터로 오해하고 공유할 수 있으므로 어떤 값도 내려보내지 않는다.
            return result;
        }
        result.hasDemoData = DataOrigin.hasDemoData();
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
                AND Application__r.Is_Active__c = TRUE
                AND Scheduled_At__c >= :asOf
                AND Scheduled_At__c < :asOf.addDays(THIS_WEEK_DAYS)
            WITH USER_MODE
        ];
        result.stations = stations();
        result.interviews = interviews(asOf);
        result.deadlines = deadlines(asOf.date());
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

    private static List<DashboardStation> stations() {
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
        List<DashboardStation> result = new List<DashboardStation>();
        Integer reached = 0;
        for (Integer i = ApplicationStage.PIPELINE.size() - 1; i >= 0; i--) {
            String stage = ApplicationStage.PIPELINE[i];
            reached += valueOrZero(furthestByStage.get(stage));
            DashboardStation station = new DashboardStation();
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

    private static List<DashboardInterview> interviews(Datetime asOf) {
        List<DashboardInterview> result = new List<DashboardInterview>();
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
                AND Application__r.Is_Active__c = TRUE
                AND Scheduled_At__c >= :asOf
                AND Scheduled_At__c < :asOf.addDays(LOOKAHEAD_DAYS)
            WITH USER_MODE
            ORDER BY Scheduled_At__c, Id
            LIMIT :LIST_LIMIT
        ]) {
            DashboardInterview item = new DashboardInterview();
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

    private static List<DashboardDeadline> deadlines(Date today) {
        List<DashboardDeadline> result = new List<DashboardDeadline>();
        for (Application__c app : [
            SELECT Id, Company_Name__c, Job_Posting__r.Name, Job_Posting__r.Deadline__c
            FROM Application__c
            WHERE
                Stage__c IN (:ApplicationStage.WISHLIST, :ApplicationStage.PREPARING)
                AND Job_Posting__r.Deadline__c >= :today
                AND Job_Posting__r.Deadline__c <= :today.addDays(LOOKAHEAD_DAYS)
            WITH USER_MODE
            ORDER BY Job_Posting__r.Deadline__c, Id
            LIMIT :LIST_LIMIT
        ]) {
            DashboardDeadline item = new DashboardDeadline();
            item.applicationId = app.Id;
            item.companyName = app.Company_Name__c;
            item.postingName = app.Job_Posting__r.Name;
            item.dueDate = app.Job_Posting__r.Deadline__c;
            result.add(item);
        }
        return result;
    }

    private static List<DashboardReminder> reminders() {
        List<DashboardReminder> result = new List<DashboardReminder>();
        for (Reminder__c reminder : [
            SELECT Id, Application__c, Interview__c, Type__c, Message__c, Due_Date__c
            FROM Reminder__c
            WHERE Is_Dismissed__c = FALSE
            WITH USER_MODE
            ORDER BY Due_Date__c, Id
            LIMIT :REMINDER_LIMIT
        ]) {
            DashboardReminder item = new DashboardReminder();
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
