# ② 제출 버튼을 두 번 누르면 어떻게 될까?

[이전 단계 · 관계와 공유](01-model-and-access.md) · [실습 개요](README.md) · [다음 단계 · 코드 읽기](03-code-review.md)

## 과제 A · 경로와 상태를 분리하기

현업에서 “한도 이하면 바로 승인”이라는 새 요청이 왔다. 먼저 **지역 담당자가 심사한다는 뜻인지, 사람의 심사 없이 승인 완료한다는 뜻인지** 확인하자. 이 실습에서는 전자로 합의했다.

```text
Draft ── 제출 시 입력 불충분 ──→ Draft    (HOLD, 보완 안내)
  │
  └── 유효한 제출과 심사 배정 성공 ──→ Pending (LOCAL 또는 CENTRAL)
                                          ├── 담당자가 승인 ──→ Approved
                                          └── 담당자가 반려 ──→ Rejected
```

이번 실습은 **제출 한 번에 승인 단계 하나, 내부 사용자 그룹 한 곳, 최초 응답으로 완료**를 가정한다. 여기서 세는 것은 Approval Work Item이다. 알림 수나 연결된 Orchestration Work Item 수는 세지 않는다.

| 북부 심사자 3명으로 구성된 그룹의 응답 방식 | 생성되는 승인 작업 | 단계가 끝나는 조건 |
| --- | --- | --- |
| 최초 응답 방식(실습 기본값) | 그룹 공용 1개 | 첫 승인 또는 반려로 끝난다. 같은 작업을 뒤늦게 처리해도 결정을 덮어쓸 수 없다. |
| 전원 승인 방식(`Require unanimous approval`) | 그룹 상위 1개와 구성원별 하위 3개로 총 4개 | 하위 3개를 모두 승인해야 통과한다. 한 명이 반려하면 남은 대기 작업은 철회되고 단계가 반려된다. |

전원 승인에서 상위 작업은 진행 상황을 집계하고 심사자 3명은 각자 하위 작업에 응답한다. **중복 제출**은 같은 제출 회차에 승인 절차가 두 번 시작된 경우다. 하위 작업이 여러 개라는 이유만으로 중복이라 판단하지 않는다.

R05가 보류된 직후, R03이 제출된 직후, R03의 메모만 다시 저장한 직후를 순서대로 따라가자. 각 단계에서 상태와 새로 생기는 승인 작업 수를 적는다.

<details>
<summary>상태와 작업 수 확인</summary>

1. R05는 서부 한도가 비어 있다. `Draft / HOLD`이고 새 작업은 0개다.
2. R03은 북부 한도와 견적이 같다. 배정이 성공하면 `Pending / LOCAL`이고 새 작업은 1개다.
3. 메모 수정이 허용돼 저장되더라도 R03은 이미 `Pending`이다. 제출 조건을 다시 만족하지 않으므로 새 작업은 0개다. 레코드 잠금으로 수정을 막는 구성에서도 추가 심사는 없다.

명시적인 제출 동작에서만 초안 여부와 제출 권한을 확인한다. 상태만 비교하면 동시 클릭 두 건이 모두 초안을 읽을 수 있다. 운영 설계에서는 요청별 제출 회차를 식별하고 잠금 뒤 상태를 다시 읽거나 중복 제출 키를 차단하는 방법을 검토한다. 배정 실패 시에는 대기 상태만 남지 않도록 되돌리거나 복구 절차를 정한다. 이번 모형은 제출 전 계산까지만 한다.

</details>

## 과제 B · Flow와 Apex 중 어디에 맡길까?

어느 도구를 먼저 선택할지와 그 결정을 바꾸는 조건을 한 문장씩 말해 보자.

| 요구 사항 | 우선 검토할 방법 | 근거와 주의점 |
| --- | --- | --- |
| 초안 한 건을 저장할 때 같은 요청의 `Route__c`에 예상 경로만 표시 | 저장 전 레코드 트리거 Flow | 지역을 읽고 Decision으로 분기한 뒤 Assignment로 현재 레코드를 변경한다. 현재 건을 다시 Update할 필요가 없다. 미리 보기는 제출 시 재검증한다. |
| 사람에게 심사를 맡기고 승인·반려 결과를 기록 | 읽기 전용으로 심사를 끝낼 수 있는지 확인한 뒤 Flow Approval Process 채택 여부 결정 | 심사 단계에 그룹을 배정하고 결과에 따라 후속 단계에서 상태를 바꾼다. 지역 그룹과 본부 그룹 중 한 곳만 선택한다. 배정 대상이 없으면 보류한다. |
| 다수의 접수 채널이 같은 복잡한 규칙을 재사용하고, 일괄 조회·오류 처리·잠금 순서를 직접 제어 | 공통 Apex 서비스 | 입출력과 오류 계약을 명시하고 테스트하기 쉽다. 코드 검토와 유지보수 담당자가 필요하다. |

**한도 비교**는 분기가 단순해 Flow로 시작한다. 한 단계 심사에 Flow Approval Process를 쓸지는 아래 권한 검토를 거쳐 결정한다. 입력이 200건이라는 사실만으로 Apex를 선택하지 않는다. 복잡도가 커져 계산을 Apex로 옮긴다면 같은 조건식을 Flow에도 유지하지 않는다. 다음 장의 Apex는 그때의 계산 부분을 읽는 연습이다.

### 읽기 전용인 심사자는 어느 화면에서 결정할까?

심사팀은 요청을 읽을 수 있지만 편집할 수 없다. 먼저 해당 에디션이 기능을 지원하는지, 심사자가 배정된 그룹에 속하는지, 작업 목록과 판단에 필요한 요청 필드가 보이는지 확인한다. Salesforce는 아래 두 경로에서 배정된 작업을 완료할 때 `Run Flows` 권한을 명시한다.

| 진입 경로 | 실행되는 화면과 조건 | 이 설계의 판단 |
| --- | --- | --- |
| 요청 레코드의 Orchestration Work Guide | 승인 단계에 연결한 화면 Flow를 실행한다. 공식 개요는 담당자나 대리인에게 대상 레코드의 **편집 접근**을 전제한다. | 요청 읽기 전용 정책과 맞지 않아 채택하지 않는다. 목록에서 `Related Record` 링크를 열어 Work Guide로 가도 같다. |
| Approval Work Items 목록에서 배정된 행의 `Review` | 기본 승인 화면 Flow가 열린다. 단계에 연결한 화면 Flow는 실행되지 않는다. Winter ’27부터 작업 탭을 보려면 **Approval Work Item 객체**에 최소 `Read`가 필요하다. | 읽기 전용 유지 가능성을 확인할 **후보**다. 탭이 보이고 `Run Flows`가 있어도 요청 편집 없이 승인·반려가 끝난다고 보장할 수 없다. |

따라서 단계에 연결한 화면에만 필수 검증이나 상태 변경을 두지 않는다. 제출 시 입력과 권한을 검사하고, 승인 단계의 결과에 따라 후속 백그라운드 단계가 요청 상태를 갱신하도록 설계한다. 이때 실행 주체와 쓰기 범위도 점검한다.

**채택 조건**은 [역할별 인수 기준](04-interview.md)을 만족하는 것이다. 현재 목록 경로는 미검증이다. 읽기 전용으로 처리가 불가능하면 도입을 보류하고 채널과 업무 요건을 재검토한다. 이 실습에서는 권한을 늘리거나 다른 채널의 성공을 가정하지 않는다.

**실행 주체도 따진다.** 레코드 트리거 Flow는 공유를 적용하지 않는 시스템 컨텍스트에서 실행된다. 조회할 지역과 쓸 필드를 최소화하고, 제출자가 허용된 지역의 자기 초안을 제출하는지 확인한다. Apex의 `with sharing` 선언은 레코드 공유를 다룬다. 객체 권한과 FLS까지 확인하려면 사용자 요청을 대신하는 조회·저장에 명시적 사용자 모드 등을 검토한다. 사용자가 수정할 수 없는 상태와 확정값은 검증을 거친 승인 처리만 변경하도록 분리한다.

## 과제 C · 200건에서 쿼리 수 세기

벌크 처리(bulkification)는 여러 레코드를 묶어 조회하고 저장하는 설계다. 운영팀이 지역 3곳에서 온 **이미 저장된 초안** 200건의 경로를 일괄 재계산한다고 하자. 호출자가 요청 목록을 전달하고, 그중 160건의 예상 경로가 바뀐다. 심사 배정은 하지 않는다.

```text
안 A
  요청마다 지역 1건을 조회한다.
  직전 경로와 다르면 해당 요청 1건을 업데이트한다.

안 B
  요청 목록에서 지역 ID를 Set으로 모은다.
  Set이 비어 있지 않으면 지역들을 한 번에 조회하고 ID를 키로 Map을 만든다.
  요청 순서대로 Map에서 한도를 읽고 새 경로를 계산한다.
  달라진 요청만 모아 목록이 비어 있지 않으면 한 번에 업데이트한다.
```

1. 각 안에서 시도할 SOQL 횟수와 DML **문장 수**를 계산한다.
2. 안 B에서 실제 수정할 **행 수**를 적는다. 아무것도 달라지지 않으면 어떻게 될까?
3. 같은 계산을 저장 전 현재 레코드 변경으로 처리한다면 추가 DML이 필요한가?

<details>
<summary>계산과 면접에서 놓치기 쉬운 부분</summary>

| 방식 | 지역 조회 | 업데이트 문장 | 변경 대상 행 |
| --- | ---: | ---: | ---: |
| 안 A의 이론상 필요량 | 200 | 160 | 160 |
| 안 B | 1 | 1 | 160 |
| 안 B에서 변경이 없을 때 | 1 | 0 | 0 |

안 A는 일반적인 동기 Apex 트랜잭션 한도인 SOQL 100회, DML 150문장을 넘기므로 끝까지 실행된다는 보장이 없다. 안 B도 조회 결과 행 수, CPU, 다른 자동화가 함께 쓰는 한도를 점검해야 한다. 수치는 단일 호출에서 이 로직만 센 것이다.

저장 전 현재 레코드의 필드를 바꿀 때는 추가 업데이트가 필요 없다. 안 B처럼 **이미 저장된** 요청을 따로 갱신하는 작업과 구분한다. 다음 장에서는 조회와 저장 사이의 계산만 떼어 읽으므로 그 함수 내부의 SOQL과 DML은 모두 0회다.

</details>

## Salesforce 공식 자료

- [레코드 트리거 자동화 선택 기준](https://architect.salesforce.com/docs/architect/decision-guides/guide/record-triggered), [Flow 승인 개요와 Work Guide 편집 접근](https://help.salesforce.com/s/articleView?id=platform.automate_automated_approvals.htm&language=en_US&type=5)
- [승인 작업 배정과 실행 권한](https://help.salesforce.com/s/articleView?id=platform.automate_automated_approvals_build_create_step_to_interact_with_reviewers.htm&language=en_US&type=5), [목록에서 Review와 레코드 열기의 차이](https://help.salesforce.com/s/articleView?id=platform.automated_approvals_complete_approval_work_item_from_list_view.htm&language=en_US&type=5), [Winter ’27 이후 작업 탭 표시 요건](https://help.salesforce.com/s/articleView?id=005461270&language=en_US&type=1)
- [그룹별 승인 작업과 최초 응답](https://help.salesforce.com/s/articleView?id=platform.automate_automated_approvals_concepts_work_items.htm&language=en_US&type=5), [전원 승인과 후속 단계](https://help.salesforce.com/s/articleView?id=platform.automate_automated_approvals_concepts_approval_step.htm&language=en_US&type=5)
- [Flow 실행 컨텍스트](https://help.salesforce.com/s/articleView?id=flow_distribute_context.htm&language=en_US&type=5), [Apex 접근 제어](https://developer.salesforce.com/docs/platform/lwc/guide/apex-security)
- [Apex 컬렉션 일괄 처리](https://trailhead.salesforce.com/content/learn/modules/apex_triggers/apex_triggers_bulk), [실행 컨텍스트와 트랜잭션 한도](https://trailhead.salesforce.com/content/learn/modules/apex_basics_dotnet/execution_context)
