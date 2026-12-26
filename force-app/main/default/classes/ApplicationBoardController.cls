/**
 * 전형 보드(칸반). 이동 가능한 단계를 서버 규칙 그대로 내려보내 화면에 규칙을 중복해 두지 않는다.
 */
public with sharing class ApplicationBoardController {
    private static final Integer CARD_LIMIT = 500;

    public class Board {
        @AuraEnabled
        public List<Stage> stages = new List<Stage>();
        @AuraEnabled
        public List<Card> cards = new List<Card>();
    }

    public class Stage {
        @AuraEnabled
        public String value;
        @AuraEnabled
        public String label;
        @AuraEnabled
        public Boolean closed;
        @AuraEnabled
        public List<String> nextStages;
    }

    public class Card {
        @AuraEnabled
        public Id id;
        @AuraEnabled
        public String stage;
        @AuraEnabled
        public String companyName;
        @AuraEnabled
        public String postingName;
        @AuraEnabled
        public String priority;
        @AuraEnabled
        public Integer daysInStage;
        @AuraEnabled
        public String nextAction;
        @AuraEnabled
        public Date nextActionDate;
        @AuraEnabled
        public Datetime nextInterviewAt;
    }

    @AuraEnabled
    public static Board getBoard() {
        Board board = new Board();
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
                    ORDER BY Scheduled_At__c
                    LIMIT 1
                )
            FROM Application__c
            WITH USER_MODE
            ORDER BY Stage_Changed_At__c DESC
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

    private static Stage toStage(String value) {
        Stage stage = new Stage();
        stage.value = value;
        stage.label = ApplicationStage.labelOf(value);
        stage.closed = ApplicationStage.isClosed(value);
        stage.nextStages = ApplicationStage.nextStages(value);
        return stage;
    }

    private static Card toCard(Application__c app) {
        Card card = new Card();
        card.id = app.Id;
        card.stage = app.Stage__c;
        card.companyName = app.Company_Name__c;
        card.postingName = app.Job_Posting__r.Name;
        card.priority = app.Priority__c;
        card.daysInStage = app.Days_In_Stage__c.intValue();
        card.nextAction = app.Next_Action__c;
        card.nextActionDate = app.Next_Action_Date__c;
        card.nextInterviewAt = app.Interviews__r.isEmpty()
            ? null
            : app.Interviews__r[0].Scheduled_At__c;
        return card;
    }
}
