/** 전형 보드의 응답. */
public class ApplicationBoardView {
    /** 데모와 일반 데이터가 섞였는지. true이면 나머지 값은 비어 있다. */
    @AuraEnabled
    public Boolean isMixed;
    @AuraEnabled
    public List<BoardStage> stages = new List<BoardStage>();
    @AuraEnabled
    public List<BoardCard> cards = new List<BoardCard>();
}
