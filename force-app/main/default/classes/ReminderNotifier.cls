/**
 * 새 알림을 소유자별로 묶어 Salesforce 알림(종 모양 아이콘, 모바일 앱)으로 보낸다.
 */
public with sharing class ReminderNotifier {
    private static final String NOTIFICATION_TYPE = 'Career_Reminder';
    private static final Integer BODY_LENGTH = 750;

    @TestVisible
    private class Digest {
        public Id ownerId;
        public Id targetId;
        public List<String> messages = new List<String>();

        public String title() {
            return '이직 활동 알림 ' + messages.size() + '건';
        }

        public String body() {
            return String.join(messages, '\n').abbreviate(BODY_LENGTH);
        }
    }

    public static void send(List<Reminder__c> reminders) {
        if (reminders.isEmpty()) {
            return;
        }
        CustomNotificationType type = [
            SELECT Id
            FROM CustomNotificationType
            WHERE DeveloperName = :NOTIFICATION_TYPE
            WITH SYSTEM_MODE
            LIMIT 1
        ];
        for (Digest digest : digests(reminders)) {
            Messaging.CustomNotification notification = new Messaging.CustomNotification();
            notification.setNotificationTypeId(type.Id);
            notification.setTitle(digest.title());
            notification.setBody(digest.body());
            notification.setTargetId(digest.targetId);
            try {
                notification.send(new Set<String>{ digest.ownerId });
            } catch (Exception e) {
                // 푸시에 실패해도 대시보드의 알림은 남아 있어야 하므로 트랜잭션을 되돌리지 않는다.
                System.debug(LoggingLevel.ERROR, '알림 전송 실패: ' + e.getMessage());
            }
        }
    }

    @TestVisible
    private static List<Digest> digests(List<Reminder__c> reminders) {
        Set<Id> applicationIds = new Set<Id>();
        for (Reminder__c reminder : reminders) {
            applicationIds.add(reminder.Application__c);
        }
        Map<Id, Application__c> applications = new Map<Id, Application__c>(
            [SELECT Id, OwnerId FROM Application__c WHERE Id IN :applicationIds WITH SYSTEM_MODE]
        );
        Map<Id, Digest> byOwner = new Map<Id, Digest>();
        for (Reminder__c reminder : reminders) {
            Id ownerId = applications.get(reminder.Application__c).OwnerId;
            if (!byOwner.containsKey(ownerId)) {
                Digest digest = new Digest();
                digest.ownerId = ownerId;
                digest.targetId = reminder.Application__c;
                byOwner.put(ownerId, digest);
            }
            byOwner.get(ownerId).messages.add(reminder.Message__c);
        }
        return byOwner.values();
    }
}
