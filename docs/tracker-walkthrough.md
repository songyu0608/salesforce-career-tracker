# 면접 두 건, 단계 변경 한 번

> “서류 심사 중인 지원에 1차와 2차 면접을 차례로 등록했습니다. 보드에는 일정이 하나만 보이고, 대시보드에는 두 개가 보입니다. 두 화면 중 어디를 고쳐야 할까요?”

먼저 **화면 한 줄이 무엇을 뜻하는지** 정합니다. 보드 한 장은 지원 한 건이고, 대시보드의 면접 한 줄은 일정 한 건입니다. 따라서 아래 예에서는 두 화면 모두 예상대로입니다. 같은 일정이 두 번 등록됐는지, 정말 서로 다른 면접인지도 구분해야 합니다.

## 1. 종이에 먼저 그려 보기

기준 시각을 2032년 5월 10일 09시 UTC로 고정합니다. A와 B는 서로 다른 공고에 대한 합성 지원이며 날짜는 기준 시각에서 센 경과 일수입니다. 두 지원 모두 처음에는 `Screening`입니다. 아래 면접을 위에서부터 **한 건씩 새로** 등록합니다.

| 지원 | 면접 | 상태      | 일시 | 무엇이 바뀌어야 할까?                                           |
| ---- | ---- | --------- | ---- | --------------------------------------------------------------- |
| A    | A1   | Scheduled | +2일 | 지원은 Interview로 이동하고 첫 준비 목록이 생긴다.              |
| A    | A2   | Scheduled | +5일 | 두 번째 준비 목록이 생긴다. 이미 Interview라서 단계는 유지한다. |
| B    | B1   | Cancelled | +1일 | 준비 항목은 0개다. 지원은 Screening에 남는다.                   |
| B    | B2   | Scheduled | +7일 | 지원은 Interview로 이동한다. 7일 집계의 끝에 걸린다.            |

**직접 대조하기**　보드의 다음 일정은 A1과 B2입니다. 대시보드의 7일 건수는 2, 14일 목록은 A1·A2·B2입니다. A의 초기 등록 이력까지 세면 이력은 2개입니다. 그중 이전 단계가 있는 변경 이력은 1개입니다. A2 준비를 하나 완료해도 A1의 완료 수는 그대로여야 합니다.

이 표는 테스트를 읽기 위한 예입니다. [브라우저 예제](../README.md#앱-미리보기)는 각각 다른 지원에 연결된 두 면접으로 준비율과 철회를 연습합니다. 표의 4행을 실제 조직에 입력하는 단계는 없습니다.

## 2. 왜 지원과 면접을 나눴을까?

[관계도와 7개 객체](design.md#데이터-모델)에서 다음 세 경로를 손으로 따라갑니다.

- 기업 → 공고 → 지원은 삭제를 제한한 조회 관계입니다. 한 공고에 재지원할 수 있어 공고 번호만으로 지원을 구분할 수 없습니다. [중복 검사](../force-app/main/default/classes/ApplicationTriggerHandler.cls)는 같은 공고에 진행 중인 지원이 또 있는지 확인합니다. 이 조회만으로 동시 등록까지 막는다고 보장할 수 없습니다.
- 지원 → 면접 → 준비 항목은 주종 관계입니다. 준비 항목의 부모 키는 `Interview__c`입니다. [전체](../force-app/main/default/objects/Interview__c/fields/Prep_Total__c.field-meta.xml)와 [완료](../force-app/main/default/objects/Interview__c/fields/Prep_Done__c.field-meta.xml)를 면접별로 집계합니다. 지원 ID만 기준으로 합치면 A1과 A2의 준비율이 섞입니다.
- 지원 → 단계 이력도 주종 관계입니다. 현재 단계 `Stage__c`는 보드 위치를, `Furthest_Stage__c`는 종료 전 어느 단계까지 갔는지를, 이력은 이동 시각과 이전 단계 체류일을 설명합니다. 지원 종료 시 예정 면접은 남겨 두고 화면에서 숨기며, 연결된 알림은 삭제합니다.

## 3. 저장할 때 어느 코드가 책임질까?

| 시점                                                                                                       | 처리                                                                                                                                                      | 확인할 반례                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 지원 생성·수정, [저장 전 Flow](../force-app/main/default/flows/Application_Set_Applied_Date.flow-meta.xml) | 지원일이 비었고 단계가 Applied, Screening, Interview, Offer, Accepted, Rejected 중 하나면 오늘로 채운다. 같은 레코드를 다시 저장하지 않는다.              | 직접 입력한 과거 날짜는 유지한다. Wishlist, Preparing, Withdrawn에서는 빈 날짜를 그대로 둔다. 새 단계는 대상에 명시해야 한다. |
| 면접 생성, [after insert 트리거](../force-app/main/default/triggers/InterviewTrigger.trigger)              | [준비 서비스](../force-app/main/default/classes/InterviewPrepService.cls)가 예정 면접에 맞는 활성 공통·차수별 템플릿을 골라 항목을 모아 한 번에 저장한다. | 취소 상태로 등록하면 목록을 만들지 않는다.                                                                                    |
| 면접 생성, [저장 후 Flow](../force-app/main/default/flows/Interview_Advance_Application.flow-meta.xml)     | Scheduled일 때 부모 ID가 일치하고 부모 단계가 Applied 또는 Screening이면 Interview로 바꾼다.                                                              | A2 등록 시 부모가 이미 Interview다. 기존 취소 건을 수정해 예정으로 바꾸는 경우는 이 생성 전용 Flow의 범위 밖이다.             |
| 지원 수정, [Apex 트리거 처리기](../force-app/main/default/classes/ApplicationTriggerHandler.cls)           | 저장 전에 [전이표](../force-app/main/default/classes/ApplicationStage.cls)를 확인하고 저장 후 바뀐 건만 이력에 쓴다.                                      | Wishlist에서 Offer로 건너뛰면 거절한다. 메모만 수정하면 새 이력이 없다.                                                       |

**추가 질문**　“면접을 두 건 동시에 올려도 괜찮습니까?” 위 시나리오는 순차 등록을 검증합니다. 같은 부모를 동시에 갱신할 때 잠금과 중복 갱신이 어떻게 처리되는지는 실제 조직에서 확인하지 않았습니다. 필요하면 부모별로 작업을 묶고, 동일 일정 요청을 구별할 고유 키부터 합의합니다.

## 4. SOQL에서 LIMIT의 위치 찾기

[보드 컨트롤러](../force-app/main/default/classes/ApplicationBoardController.cls)의 조회를 짧게 옮겼습니다. `asOf`는 비교할 시각을 담은 Apex 변수입니다.

```sql
SELECT Id, Stage__c,
       (SELECT Scheduled_At__c
        FROM Interviews__r
        WHERE Status__c = 'Scheduled' AND Scheduled_At__c >= :asOf
        ORDER BY Scheduled_At__c, Id
        LIMIT 1)
FROM Application__c
WITH USER_MODE
ORDER BY Stage_Changed_At__c DESC, Id
LIMIT 500
```

안쪽의 `LIMIT 1`은 **각 지원마다** 가장 빠른 예정 면접을 고릅니다. 바깥쪽의 500은 지원 카드 수입니다. 같은 시각이면 Id로 순서를 정합니다. 면접 전체를 먼저 조회해 두 건만 고르면 A1과 A2가 모두 A에 몰립니다. [대기표 실습의 같은 함정](02-soql.md)입니다.

[대시보드](../force-app/main/default/classes/CareerDashboardController.cls)는 활성 지원의 예정 면접을 일정 단위로 조회합니다. 건수와 목록의 기준 시각은 한 번만 읽습니다. 시작 시각은 포함하고 종료 시각은 제외합니다. 정확히 7일 뒤라면 14일 목록에만 들어갑니다. 정확히 14일 뒤라면 둘 다 제외됩니다. 목록은 빠른 순으로 5건까지 표시하므로 화면의 줄 수로 7일 건수를 역산할 수 없습니다.

권한도 구별합니다. 화면 조회는 `with sharing`과 `WITH USER_MODE`, 보드 이동은 `update as user`를 사용합니다. 사용자가 직접 편집할 수 없는 이력은 트리거가 `insert as system`으로 기록합니다. 읽기 권한 오류를 ‘면접 0건’으로 취급하면 누락을 발견하기 어렵습니다.

## 5. 실패한 테스트에서 어디로 돌아갈까?

저장소 루트에서 [로컬 검증 방법](../README.md#로컬-검증)을 확인하세요. aer가 설치돼 있으면 아래 명령으로 관련 Apex 테스트만 골라 실행할 수 있습니다.

```sh
npm run test:apex:local -- -f CareerFlowTest -f ApplicationBoardControllerTest -f CareerDashboardControllerTest
```

| 먼저 읽을 테스트                                                                                                                                             | 기대와 다르면 확인할 곳                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| [CareerFlowTest](../force-app/main/default/classes/CareerFlowTest.cls) · `onlyKnownSubmittedStagesReceiveAnAppliedDate`                                      | 9단계별 빈 지원일과 저장 전 Flow의 첫 조건, OR 묶음                                                |
| 같은 파일의 `twoScheduledInterviewsAdvanceOnceAndKeepSeparateChecklists`                                                                                     | A의 변경 이력 1건, 서로 다른 면접 ID 두 개에 각 한 항목. 테스트에서는 공통 템플릿을 하나만 넣는다. |
| 같은 파일의 `cancelledInterviewDoesNotAdvanceOrCreateItems`                                                                                                  | 취소 금지 조건이 준비 서비스와 저장 후 Flow 양쪽에 있는지                                          |
| [ApplicationBoardControllerTest](../force-app/main/default/classes/ApplicationBoardControllerTest.cls) · `nearestScheduledInterviewIsSelectedPerApplication` | 과거·취소 제외, 등록 순서와 무관하게 부모별 가장 가까운 일정 선택                                  |
| [CareerDashboardControllerTest](../force-app/main/default/classes/CareerDashboardControllerTest.cls) · `interviewWindowsIncludeStartAndExcludeEnd`           | 별도 경계 예제에서 직전·정각·7일·14일·취소 중 정각만 집계되고 정각과 7일이 목록에 남는지           |

**면접에서 말해 보기**　“지원은 한 건이어도 면접은 여러 번 열립니다. 그래서 준비 항목은 면접에 연결하고, 단계 변경은 지원의 이전 값과 새 값을 대조해 한 번만 기록했습니다. 보드에서는 지원별 다음 일정, 대시보드에서는 기간 안의 전체 일정을 봅니다. 합성 데이터로 취소와 두 차례 등록, 조회 시각 경계를 확인했습니다. 브라우저는 화면 모형이고 Apex 테스트는 로컬 에뮬레이터에서 실행했습니다. 실제 Salesforce 조직에서의 배포·권한·자동화 순서와 알림 전달은 미검증입니다.”
