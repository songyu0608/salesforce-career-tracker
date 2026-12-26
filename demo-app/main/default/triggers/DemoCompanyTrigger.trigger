trigger DemoCompanyTrigger on Company__c(after insert, after update, after undelete) {
    DemoDataGuard.rejectMixing(Trigger.new, Trigger.oldMap);
}
