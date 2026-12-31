@IsTest
private class CareerDashboardControllerTest {
    @IsTest
    static void interviewWindowsIncludeStartAndExcludeEnd() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Datetime anchor = Datetime.newInstanceGmt(2032, 5, 10, 9, 0, 0);
            Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
            CareerTestData.interview(app.Id, anchor.addSeconds(-1));
            Interview__c nowSlot = CareerTestData.interview(app.Id, anchor);
            Interview__c week = CareerTestData.interview(app.Id, anchor.addDays(7));
            CareerTestData.interview(app.Id, anchor.addDays(14));
            insert as system new Interview__c(
                Application__c = app.Id,
                Round__c = 'First',
                Status__c = 'Cancelled',
                Scheduled_At__c = anchor.addDays(1)
            );

            CareerDashboardView result = CareerDashboardController.dashboardAt(anchor);

            Assert.areEqual(1, result.interviewsThisWeek);
            Assert.areEqual(2, result.interviews.size());
            Assert.areEqual(nowSlot.Id, result.interviews[0].id);
            Assert.areEqual(week.Id, result.interviews[1].id);
        }
    }

    @IsTest
    static void emptyOrgReturnsZeros() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            CareerDashboardView dashboard = CareerDashboardController.getDashboard();

            Assert.isFalse(dashboard.hasDemoData);
            Assert.areEqual(0, dashboard.activeCount);
            Assert.areEqual(6, dashboard.stations.size());
            Assert.isNull(dashboard.stations[1].passRate, '분모가 0이면 비율을 계산하지 않는다');
        }
    }

    @IsTest
    static void stationsAccumulateReachedApplications() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            CareerTestData.application(ApplicationStage.WISHLIST);
            CareerTestData.application(ApplicationStage.APPLIED);
            CareerTestData.application(ApplicationStage.APPLIED);
            Application__c rejected = CareerTestData.application(ApplicationStage.INTERVIEW);
            rejected.Stage__c = ApplicationStage.REJECTED;
            update as system rejected;

            CareerDashboardView dashboard = CareerDashboardController.getDashboard();

            Assert.areEqual(3, dashboard.activeCount);
            DashboardStation wishlist = dashboard.stations[0];
            DashboardStation applied = dashboard.stations[2];
            DashboardStation screening = dashboard.stations[3];
            DashboardStation interview = dashboard.stations[4];
            Assert.areEqual(4, wishlist.reachedCount);
            Assert.areEqual(1, wishlist.currentCount);
            Assert.areEqual(3, applied.reachedCount);
            Assert.areEqual(2, applied.currentCount);
            Assert.areEqual(33, screening.passRate);
            Assert.areEqual(1, interview.reachedCount);
            Assert.areEqual(0, interview.currentCount);
            Assert.isTrue(interview.averageDays == 0);
        }
    }

    @IsTest
    static void listsShowOnlyUpcomingItems() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Application__c interviewing = CareerTestData.application(ApplicationStage.INTERVIEW);
            Interview__c soon = CareerTestData.interview(
                interviewing.Id,
                Datetime.now().addDays(2)
            );
            CareerTestData.interview(interviewing.Id, Datetime.now().addDays(10));
            CareerTestData.interview(interviewing.Id, Datetime.now().addDays(30));
            Application__c preparing = CareerTestData.application(ApplicationStage.PREPARING);
            update as system new Job_Posting__c(
                Id = preparing.Job_Posting__c,
                Deadline__c = Date.today().addDays(4)
            );

            CareerDashboardView dashboard = CareerDashboardController.getDashboard();

            Assert.areEqual(1, dashboard.interviewsThisWeek);
            Assert.areEqual(2, dashboard.interviews.size());
            Assert.areEqual(soon.Id, dashboard.interviews[0].id);
            Assert.areEqual(1, dashboard.deadlines.size());
            Assert.areEqual(preparing.Id, dashboard.deadlines[0].applicationId);
        }
    }

    @IsTest
    static void interviewsOfClosedApplicationsAreHidden() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
            CareerTestData.interview(app.Id, Datetime.now().addDays(1));
            app.Stage__c = ApplicationStage.WITHDRAWN;
            update as system app;

            CareerDashboardView dashboard = CareerDashboardController.getDashboard();

            Assert.areEqual(0, dashboard.interviewsThisWeek);
            Assert.areEqual(0, dashboard.interviews.size());
        }
    }

    @IsTest
    static void dismissedReminderDisappears() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Application__c app = CareerTestData.application(ApplicationStage.APPLIED);
            Reminder__c reminder = new Reminder__c(
                Application__c = app.Id,
                Type__c = ReminderService.TYPE_STALE,
                Due_Date__c = Date.today(),
                Message__c = '응답 지연',
                Unique_Key__c = 'dismiss-test'
            );
            insert as system reminder;
            Assert.areEqual(1, CareerDashboardController.getDashboard().reminders.size());

            CareerDashboardController.dismissReminder(reminder.Id);

            Assert.areEqual(0, CareerDashboardController.getDashboard().reminders.size());
        }
    }

    @IsTest
    static void mixedDataIsNotReturned() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            CareerTestData.application(ApplicationStage.APPLIED);
            DataOrigin.mixedInTest = true;

            CareerDashboardView dashboard = CareerDashboardController.getDashboard();

            Assert.isTrue(dashboard.isMixed);
            Assert.isNull(dashboard.activeCount);
            Assert.isNull(dashboard.stations);
            Assert.isNull(dashboard.deadlines);
        }
    }

    @IsTest
    static void demoDataIsFlagged() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            insert as system new Company__c(Name = '가상 기업', Is_Demo__c = true);

            Assert.isTrue(CareerDashboardController.getDashboard().hasDemoData);
        }
    }
}
