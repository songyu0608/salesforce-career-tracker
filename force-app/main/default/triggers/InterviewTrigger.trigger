trigger InterviewTrigger on Interview__c(after insert) {
    InterviewPrepService.createChecklists(Trigger.new);
}
