trigger ApplicationTrigger on Application__c(
    before insert,
    before update,
    after insert,
    after update,
    after undelete
) {
    switch on Trigger.operationType {
        when BEFORE_INSERT {
            ApplicationTriggerHandler.beforeInsert(Trigger.new);
        }
        when BEFORE_UPDATE {
            ApplicationTriggerHandler.beforeUpdate(Trigger.new, Trigger.oldMap);
        }
        when AFTER_INSERT {
            ApplicationTriggerHandler.afterInsert(Trigger.new);
        }
        when AFTER_UPDATE {
            ApplicationTriggerHandler.afterUpdate(Trigger.new, Trigger.oldMap);
        }
        when AFTER_UNDELETE {
            ApplicationTriggerHandler.afterUndelete(Trigger.new);
        }
    }
}
