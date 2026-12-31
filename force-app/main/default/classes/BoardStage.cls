/** 보드의 열 하나. 옮길 수 있는 단계를 함께 담는다. */
public class BoardStage {
    @AuraEnabled
    public String value;
    @AuraEnabled
    public String label;
    @AuraEnabled
    public Boolean closed;
    @AuraEnabled
    public List<String> nextStages;
}
