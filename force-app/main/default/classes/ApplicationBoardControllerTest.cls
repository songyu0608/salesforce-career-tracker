@IsTest
private class ApplicationBoardControllerTest {
    @IsTest
    static void nearestScheduledInterviewIsSelectedPerApplication() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Application__c first = CareerTestData.application(ApplicationStage.INTERVIEW);
            Application__c other = CareerTestData.application(ApplicationStage.INTERVIEW);
            Datetime startAt = Datetime.newInstance(Date.today(), Time.newInstance(12, 0, 0, 0));
            CareerTestData.interview(first.Id, startAt.addDays(5));
            CareerTestData.interview(other.Id, startAt.addDays(3));
            CareerTestData.interview(first.Id, startAt.addDays(-1));
            CareerTestData.interview(first.Id, startAt.addDays(2));
            insert as system new Interview__c(
                Application__c = first.Id,
                Round__c = 'First',
                Status__c = 'Cancelled',
                Scheduled_At__c = startAt.addDays(1)
            );
            Map<Id, Datetime> scheduledByApplication = new Map<Id, Datetime>();
            for (BoardCard card : ApplicationBoardController.getBoard().cards) {
                scheduledByApplication.put(card.id, card.nextInterviewAt);
            }
            Assert.areEqual(2, scheduledByApplication.size());
            Assert.areEqual(startAt.addDays(2), scheduledByApplication.get(first.Id));
            Assert.areEqual(startAt.addDays(3), scheduledByApplication.get(other.Id));
        }
    }

    @IsTest
    static void boardReturnsStagesAndCards() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
            Datetime scheduledAt = Datetime.newInstance(
                Date.today().addDays(2),
                Time.newInstance(12, 0, 0, 0)
            );
            CareerTestData.interview(app.Id, scheduledAt);

            ApplicationBoardView board = ApplicationBoardController.getBoard();

            Assert.areEqual(9, board.stages.size());
            Assert.isFalse(board.stages[0].closed);
            Assert.isTrue(board.stages[8].closed);
            Assert.areEqual(1, board.cards.size());
            Assert.areEqual('테스트 기업', board.cards[0].companyName);
            Assert.areEqual(0, board.cards[0].daysInStage);
            Assert.areEqual(scheduledAt, board.cards[0].nextInterviewAt);
        }
    }

    @IsTest
    static void mixedDataIsNotReturned() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            CareerTestData.application(ApplicationStage.APPLIED);
            DataOrigin.mixedInTest = true;

            ApplicationBoardView board = ApplicationBoardController.getBoard();

            Assert.isTrue(board.isMixed);
            Assert.areEqual(0, board.cards.size());
        }
    }

    @IsTest
    static void closedCardHidesNextInterview() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Application__c app = CareerTestData.application(ApplicationStage.INTERVIEW);
            CareerTestData.interview(app.Id, Datetime.now().addDays(1));
            app.Stage__c = ApplicationStage.WITHDRAWN;
            update as system app;

            Assert.isNull(ApplicationBoardController.getBoard().cards[0].nextInterviewAt);
        }
    }

    @IsTest
    static void moveUpdatesStage() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Application__c app = CareerTestData.application(ApplicationStage.APPLIED);

            ApplicationBoardController.moveStage(app.Id, ApplicationStage.SCREENING);

            Assert.areEqual(
                ApplicationStage.SCREENING,
                ApplicationBoardController.getBoard().cards[0].stage
            );
        }
    }

    @IsTest
    static void invalidMoveReturnsReadableMessage() {
        CareerTestData.grantAccess();
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Application__c app = CareerTestData.application(ApplicationStage.WISHLIST);
            try {
                ApplicationBoardController.moveStage(app.Id, ApplicationStage.OFFER);
                Assert.fail('허용되지 않는 이동이 저장되었다');
            } catch (AuraHandledException e) {
                Assert.isTrue(e.getMessage().contains('바로 옮길 수 없습니다'), e.getMessage());
            }
        }
    }
}
