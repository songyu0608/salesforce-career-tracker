/**
 * Apex 컨트롤러의 가상 구현. 응답 모양은 Apex 클래스와 같고 값은 모두 가상이다.
 * 전형 전이 규칙은 ApplicationStage.cls를 옮긴 것이므로 규칙을 바꾸면 함께 고친다.
 */
import { createAdapter } from './wire.js';

export const INTERVIEW_ID = 'interview-1';

const STAGES = [
    ['Wishlist', '관심', ['Preparing', 'Applied', 'Withdrawn']],
    ['Preparing', '지원 준비', ['Wishlist', 'Applied', 'Withdrawn']],
    ['Applied', '지원 완료', ['Preparing', 'Screening', 'Interview', 'Rejected', 'Withdrawn']],
    ['Screening', '서류 심사', ['Applied', 'Interview', 'Rejected', 'Withdrawn']],
    ['Interview', '면접', ['Screening', 'Offer', 'Rejected', 'Withdrawn']],
    ['Offer', '오퍼', ['Interview', 'Accepted', 'Rejected', 'Withdrawn']],
    ['Accepted', '입사 확정', ['Offer']],
    ['Rejected', '불합격', ['Applied', 'Screening', 'Interview', 'Offer']],
    [
        'Withdrawn',
        '지원 철회',
        ['Wishlist', 'Preparing', 'Applied', 'Screening', 'Interview', 'Offer']
    ]
].map(([value, label, nextStages], index) => ({ value, label, nextStages, closed: index > 5 }));

const AVERAGE_DAYS = {
    Wishlist: 4.2,
    Preparing: 5,
    Applied: 4.8,
    Screening: 9.5,
    Interview: 16.5
};

function dateIn(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((part) => String(part).padStart(2, '0'))
        .join('-');
}

function timeIn(days, hour) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    date.setHours(hour, 0, 0, 0);
    return date.toISOString();
}

const cards = [
    ['Interview', 'Interview', '샘플클라우드', 'Salesforce 개발자', 'High', 15],
    ['Screening', 'Screening', '샘플클라우드', '플랫폼 엔지니어', 'Medium', 9],
    [
        'Offer',
        'Offer',
        '데모테크 컨설팅',
        'Salesforce 컨설턴트',
        'High',
        3,
        { nextAction: '처우 조건 회신', nextActionDate: dateIn(2) }
    ],
    ['Interview', 'Interview', '데모테크 컨설팅', 'CRM 솔루션 아키텍트', 'High', 6],
    [
        'Preparing',
        'Preparing',
        '가상모빌리티',
        'CRM 시스템 담당자',
        'Medium',
        2,
        { nextAction: '이력서에 자동화 사례 추가', nextActionDate: dateIn(1), deadline: dateIn(4) }
    ],
    [
        'Wishlist',
        'Wishlist',
        '가상모빌리티',
        '사내 시스템 개발자',
        'Low',
        3,
        { deadline: dateIn(12) }
    ],
    ['Applied', 'Applied', '예시파이낸스', 'Apex 백엔드 개발자', 'Medium', 13],
    ['Rejected', 'Interview', '예시파이낸스', '업무 자동화 엔지니어', 'Medium', 26],
    ['Rejected', 'Applied', '견본커머스', 'LWC 프런트엔드 개발자', 'Medium', 30],
    ['Withdrawn', 'Preparing', '견본커머스', 'Commerce Cloud 개발자', 'Medium', 17]
].map(([stage, furthest, companyName, postingName, priority, daysInStage, extra], index) => ({
    id: `application-${index}`,
    stage,
    furthest,
    companyName,
    postingName,
    priority,
    daysInStage,
    ...extra
}));

let reminders = [
    ['application-4', 'Next_Action', '할 일 기한', '가상모빌리티 이력서에 자동화 사례 추가', 1],
    ['application-0', 'Interview', '면접 임박', '샘플클라우드 2차 면접 15:00', 2],
    ['application-4', 'Deadline', '공고 마감 임박', '가상모빌리티 CRM 시스템 담당자 지원 마감', 4],
    [
        'application-6',
        'Stale',
        '응답 지연',
        '예시파이낸스 지원 완료 단계에서 10일 이상 변동 없음',
        -3
    ]
]
    .map(([applicationId, type, typeLabel, message, days]) => ({
        applicationId,
        id: `reminder-${type}`,
        targetId: 'preview',
        type,
        typeLabel,
        message,
        dueDate: dateIn(days)
    }))
    .sort((left, right) => left.dueDate.localeCompare(right.dueDate));

const PREP_TEMPLATE = [
    ['사업 내용과 최근 발표 확인', 'Research'],
    ['공고 요구 역량과 내 경험 연결하기', 'Research'],
    ['1분 자기소개', 'Question', '경력 요약, 대표 프로젝트, 지원 이유 순서로 말한다.'],
    ['이직 사유와 지원 동기', 'Question'],
    ['대표 프로젝트의 설계 판단 설명', 'Technical'],
    ['역질문 3개 준비', 'Reverse_Question'],
    ['접속 환경 또는 이동 경로 확인', 'Logistics']
];

const checklist = (doneCount) =>
    PREP_TEMPLATE.map(([Name, Category__c, Answer__c], index) => ({
        Id: `prep-${index}`,
        Name,
        Category__c,
        Is_Done__c: index < doneCount,
        Answer__c,
        Sort_Order__c: (index + 1) * 10
    }));

/** 면접 준비 화면에서 여는 면접의 체크리스트. 대시보드의 준비율도 이 목록에서 계산한다. */
export const prepItems = checklist(5);

const interviews = [
    {
        id: INTERVIEW_ID,
        applicationId: 'application-0',
        roundLabel: '2차 면접',
        formatLabel: '대면',
        scheduledAt: timeIn(2, 15),
        items: prepItems
    },
    {
        id: 'interview-2',
        applicationId: 'application-3',
        roundLabel: '1차 면접',
        formatLabel: '온라인',
        scheduledAt: timeIn(5, 11),
        items: checklist(2)
    }
];

const isActive = (card) => !STAGES.find((stage) => stage.value === card.stage).closed;
const cardOf = (interview) => cards.find((card) => card.id === interview.applicationId);
/** 종료된 지원의 면접은 레코드가 남아 있어도 일정에 표시하지 않는다. */
const upcomingInterviews = () => interviews.filter((interview) => isActive(cardOf(interview)));
const copy = (value) => JSON.parse(JSON.stringify(value));

function stations() {
    const pipeline = STAGES.filter((stage) => !stage.closed);
    const order = (value) => pipeline.findIndex((stage) => stage.value === value);
    const reachedAt = (index) => cards.filter((card) => order(card.furthest) >= index).length;
    return pipeline.map(({ value, label }, index) => {
        const reachedCount = reachedAt(index);
        const previous = index === 0 ? 0 : reachedAt(index - 1);
        return {
            stage: value,
            label,
            currentCount: cards.filter((card) => card.stage === value).length,
            reachedCount,
            passRate: previous === 0 ? null : Math.round((reachedCount / previous) * 100),
            averageDays: AVERAGE_DAYS[value] ?? null
        };
    });
}

export async function getDashboard() {
    return copy({
        isMixed: false,
        hasDemoData: true,
        activeCount: cards.filter(isActive).length,
        interviewsThisWeek: upcomingInterviews().length,
        stations: stations(),
        interviews: upcomingInterviews().map((interview) => ({
            id: interview.id,
            companyName: cardOf(interview).companyName,
            roundLabel: interview.roundLabel,
            formatLabel: interview.formatLabel,
            scheduledAt: interview.scheduledAt,
            prepDone: interview.items.filter((item) => item.Is_Done__c).length,
            prepTotal: interview.items.length
        })),
        deadlines: cards
            .filter((card) => card.deadline && order(card) < 2)
            .map(({ id, companyName, postingName, deadline }) => ({
                applicationId: id,
                companyName,
                postingName,
                dueDate: deadline
            })),
        reminders
    });
}

const order = (card) => STAGES.findIndex((stage) => stage.value === card.stage);

export async function dismissReminder({ reminderId }) {
    reminders = reminders.filter((reminder) => reminder.id !== reminderId);
}

export async function getBoard() {
    return copy({
        isMixed: false,
        stages: STAGES,
        cards: cards.map((card) => ({
            ...card,
            nextInterviewAt: upcomingInterviews().find(
                ({ applicationId }) => applicationId === card.id
            )?.scheduledAt
        }))
    });
}

export async function moveStage({ applicationId, toStage }) {
    const card = cards.find(({ id }) => id === applicationId);
    const target = STAGES.find((stage) => stage.value === toStage);
    if (!target.closed) {
        card.furthest = toStage;
    } else if (toStage === 'Accepted') {
        card.furthest = 'Offer';
    }
    if (target.closed) {
        // ApplicationTriggerHandler와 같이 종료된 지원의 알림을 바로 지운다.
        reminders = reminders.filter((reminder) => reminder.applicationId !== applicationId);
    }
    card.stage = toStage;
    card.daysInStage = 0;
}

export const getItems = createAdapter(() => copy(prepItems));
