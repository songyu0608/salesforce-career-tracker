/**
 * DML 오류에서 사용자가 읽을 문장만 꺼내 LWC로 넘긴다.
 */
public with sharing class UserFacingError {
    public static AuraHandledException wrap(DmlException source) {
        AuraHandledException error = new AuraHandledException(source.getDmlMessage(0));
        // 메시지를 다시 지정하지 않으면 Apex에서 읽을 때 'Script-thrown exception'으로 보인다.
        error.setMessage(source.getDmlMessage(0));
        return error;
    }
}
