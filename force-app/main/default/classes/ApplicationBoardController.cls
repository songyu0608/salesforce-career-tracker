/**
 * 전형 보드(칸반). 이동 가능한 단계를 서버 규칙 그대로 내려보내 화면에 규칙을 중복해 두지 않는다.
 */
public with sharing class ApplicationBoardController {
    private static final Integer CARD_LIMIT = 500;

    @AuraEnabled
    public static ApplicationBoardView getBoard() {
        ApplicationBoardView board = new ApplicationBoardView();
        board.isMixed = DataOrigin.isMixed();
        if (board.isMixed) {
            return board;
        }
        for (String value : ApplicationStage.PIPELINE) {
            board.stages.add(toStage(value));
        }
        for (String value : ApplicationStage.OUTCOMES) {
            board.stages.add(toStage(value));
        }
        for (Application__c app : [
            SELECT
                Id,
                Stage__c,
                Company_Name__c,
                Job_Posting__r.Name,
                Priority__c,
                Days_In_Stage__c,
                Next_Action__c,
                Next_Action_Date__c,
                (
                    SELECT Scheduled_At__c
                    FROM Interviews__r
                    WHERE Status__c = 'Scheduled' AND Scheduled_At__c >= :Datetime.now()
                    ORDER BY Scheduled_At__c, Id
                    LIMIT 1
                )
            FROM Application__c
            WITH USER_MODE
            ORDER BY Stage_Changed_At__c DESC, Id
            LIMIT :CARD_LIMIT
        ]) {
            board.cards.add(toCard(app));
        }
        return board;
    }

    @AuraEnabled
    public static void moveStage(Id applicationId, String toStage) {
        try {
            update as user new Application__c(Id = applicationId, Stage__c = toStage);
        } catch (DmlException e) {
            throw UserFacingError.wrap(e);
        }
    }

    private static BoardStage toStage(String value) {
        BoardStage stage = new BoardStage();
        stage.value = value;
        stage.label = ApplicationStage.labelOf(value);
        stage.closed = ApplicationStage.isClosed(value);
        stage.nextStages = ApplicationStage.nextStages(value);
        return stage;
    }

    private static BoardCard toCard(Application__c app) {
        BoardCard card = new BoardCard();
        card.id = app.Id;
        card.stage = app.Stage__c;
        card.companyName = app.Company_Name__c;
        card.postingName = app.Job_Posting__r.Name;
        card.priority = app.Priority__c;
        card.daysInStage = app.Days_In_Stage__c.intValue();
        card.nextAction = app.Next_Action__c;
        card.nextActionDate = app.Next_Action_Date__c;
        card.nextInterviewAt = ApplicationStage.isClosed(app.Stage__c) ||
            app.Interviews__r.isEmpty()
            ? null
            : app.Interviews__r[0].Scheduled_At__c;
        return card;
    }
}
