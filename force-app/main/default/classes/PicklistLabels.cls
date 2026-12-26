/**
 * 선택 목록 값의 표시 이름. 코드와 데이터에는 API 값만 쓰고 화면에는 라벨을 보인다.
 */
public with sharing class PicklistLabels {
    private static final Map<Schema.SObjectField, Map<String, String>> CACHE = new Map<Schema.SObjectField, Map<String, String>>();

    public static String labelFor(Schema.SObjectField field, String value) {
        if (!CACHE.containsKey(field)) {
            Map<String, String> labels = new Map<String, String>();
            for (Schema.PicklistEntry entry : field.getDescribe().getPicklistValues()) {
                labels.put(entry.getValue(), entry.getLabel());
            }
            CACHE.put(field, labels);
        }
        Map<String, String> labels = CACHE.get(field);
        return labels.containsKey(value) ? labels.get(value) : value;
    }
}
