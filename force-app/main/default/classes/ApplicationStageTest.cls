@IsTest
private class ApplicationStageTest {
    @IsTest
    static void everyPicklistValueHasTransitions() {
        for (
            Schema.PicklistEntry entry : Application__c.Stage__c.getDescribe().getPicklistValues()
        ) {
            Assert.isFalse(
                ApplicationStage.nextStages(entry.getValue()).isEmpty(),
                '전이 규칙이 없는 단계: ' + entry.getValue()
            );
        }
    }

    @IsTest
    static void transitionsPointToExistingStages() {
        Set<String> known = new Set<String>(ApplicationStage.PIPELINE);
        known.addAll(ApplicationStage.OUTCOMES);
        for (String stage : known) {
            Assert.isTrue(known.containsAll(ApplicationStage.nextStages(stage)), stage);
        }
    }

    @IsTest
    static void cannotSkipToOfferBeforeInterview() {
        Assert.isFalse(ApplicationStage.canMove(ApplicationStage.APPLIED, ApplicationStage.OFFER));
        Assert.isTrue(ApplicationStage.canMove(ApplicationStage.INTERVIEW, ApplicationStage.OFFER));
    }

    @IsTest
    static void laterPicksTheFurtherStage() {
        Assert.areEqual(
            ApplicationStage.OFFER,
            ApplicationStage.later(ApplicationStage.OFFER, ApplicationStage.APPLIED)
        );
        Assert.areEqual(
            ApplicationStage.APPLIED,
            ApplicationStage.later(null, ApplicationStage.APPLIED)
        );
    }
}
