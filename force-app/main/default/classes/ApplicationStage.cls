/**
 * 전형 단계의 순서와 전이 규칙. 트리거, 보드, 대시보드가 같은 규칙을 쓰도록 한곳에 둔다.
 */
public with sharing class ApplicationStage {
    public static final String WISHLIST = 'Wishlist';
    public static final String PREPARING = 'Preparing';
    public static final String APPLIED = 'Applied';
    public static final String SCREENING = 'Screening';
    public static final String INTERVIEW = 'Interview';
    public static final String OFFER = 'Offer';
    public static final String ACCEPTED = 'Accepted';
    public static final String REJECTED = 'Rejected';
    public static final String WITHDRAWN = 'Withdrawn';

    /** 진행 단계. 목록 순서가 곧 전형 순서다. */
    public static final List<String> PIPELINE = new List<String>{
        WISHLIST,
        PREPARING,
        APPLIED,
        SCREENING,
        INTERVIEW,
        OFFER
    };

    public static final List<String> OUTCOMES = new List<String>{ ACCEPTED, REJECTED, WITHDRAWN };

    /** 역방향 이동은 잘못 옮긴 단계를 바로잡는 용도로, 한 단계씩만 허용한다. */
    private static final Map<String, List<String>> TRANSITIONS = new Map<String, List<String>>{
        WISHLIST => new List<String>{ PREPARING, APPLIED, WITHDRAWN },
        PREPARING => new List<String>{ WISHLIST, APPLIED, WITHDRAWN },
        APPLIED => new List<String>{ PREPARING, SCREENING, INTERVIEW, REJECTED, WITHDRAWN },
        SCREENING => new List<String>{ APPLIED, INTERVIEW, REJECTED, WITHDRAWN },
        INTERVIEW => new List<String>{ SCREENING, OFFER, REJECTED, WITHDRAWN },
        OFFER => new List<String>{ INTERVIEW, ACCEPTED, REJECTED, WITHDRAWN },
        ACCEPTED => new List<String>{ OFFER },
        REJECTED => new List<String>{ APPLIED, SCREENING, INTERVIEW, OFFER },
        WITHDRAWN => new List<String>{ WISHLIST, PREPARING, APPLIED, SCREENING, INTERVIEW, OFFER }
    };

    public static Boolean isClosed(String stage) {
        return OUTCOMES.contains(stage);
    }

    public static List<String> nextStages(String stage) {
        return TRANSITIONS.containsKey(stage) ? TRANSITIONS.get(stage) : new List<String>();
    }

    public static Boolean canMove(String fromStage, String toStage) {
        return nextStages(fromStage).contains(toStage);
    }

    public static String labelOf(String stage) {
        return PicklistLabels.labelFor(Application__c.Stage__c, stage);
    }

    /** 두 진행 단계 중 더 뒤에 있는 단계. 값이 없으면 다른 쪽을 돌려준다. */
    public static String later(String left, String right) {
        return PIPELINE.indexOf(left) >= PIPELINE.indexOf(right) ? left : right;
    }
}
