# 1. Flow로 대기표 한 장 판별하기

[시작 표](../README.md)에서 T07은 C를 희망한다. 오늘 C에 빈자리가 없어도 이 표의 입력은 완전하다. **대기할 준비가 됐는가**와 **지금 빈자리가 있는가**를 구분해 보자. 첫 질문만 이 장의 Flow가 맡는다.

Flow는 조건과 동작을 요소로 연결하는 자동화 도구다. 여기서는 레코드를 만들거나 고치는 시점에 실행되는 **Record-Triggered Flow**를 종이에 그린다. `$Record`는 지금 저장하려는 한 장이다.

## 그려 보기

먼저 `Start → Decision`을 그리고, Decision에서 나가는 두 화살표 끝에 각각 `Assignment → End`를 적는다. 아래 설정으로 빈칸을 채운다.

| 요소 | 설정 | 이유 |
| --- | --- | --- |
| Start | `InterviewTicket__c` · `A record is created or updated` | 새 표와 이미 있는 표의 정정을 모두 받는다. |
| 진입 조건 | `None` | 철회하거나 값을 지운 경우에도 다시 판정한다. |
| Optimize the Flow For | `Fast Field Updates` | 저장 전에 같은 표의 체크박스만 고친다. |
| Decision | `Ready` 결과에 아래 세 조건 모두 적용(AND) | 세 값 중 하나라도 조건을 어기면 기본 경로로 보낸다. |
| Ready → Assignment | `$Record.Ready__c` Equals `True` | 준비 표시를 켠다. |
| Default Outcome → Assignment | `$Record.Ready__c` Equals `False` | 남아 있던 표시도 끈다. |

| Decision 대상 | 연산자 | 비교값 |
| --- | --- | --- |
| `$Record.Status__c` | Equals | `Waiting` |
| `$Record.Slot__c` | Is Null | `False` |
| `$Record.JoinedAt__c` | Is Null | `False` |

`Is Null = False`는 값이 있다는 뜻이다. Assignment의 True와 False는 Boolean 값이다. 저장 전 Flow에서 바꾼 `$Record` 값은 원래 저장에 반영되므로 이 표를 다시 조회하거나 별도의 Update Records로 저장할 필요가 없다. [Salesforce의 저장 전 Flow 설명](https://help.salesforce.com/s/articleView?id=platform.flow_concepts_trigger_record.htm&language=en_US&type=5)과 [Decision 연산자 표](https://help.salesforce.com/s/articleView?id=platform.flow_ref_operators_condition.htm&language=en_US&type=5)에서 확인할 수 있다.

## 한 장씩 추적하기

원본 여덟 장을 각각 처음 저장한다고 가정한다. 준비 표시가 켜질 표를 적은 뒤, 다음 세 번의 저장을 **순서대로** 따라가 보자.

| 저장 | 바뀐 값 | 저장 뒤 `Ready__c` 예상 |
| --- | --- | --- |
| T06 접수 시각 보완 | 같은 날 08:55 UTC | ? |
| T06 철회 | `Status__c = Withdrawn` | ? |
| T06 시간대 정정 | `Slot__c = A`, 여전히 철회 상태 | ? |

<details>
<summary>정답과 자주 생기는 오류</summary>

원본에서 T02, T03, T04, T05, T07이 준비된다. T01은 철회, T06은 시각 누락, T08은 시간대 누락이다. T06은 보완하면 true, 철회하면 false, 철회 상태에서 시간대만 바꿔도 false다.

Start에 `Status__c = Waiting`을 넣으면 철회 시 Flow에 들어오지 못한다. 또 기본 경로에서 아무 일도 하지 않으면 이전 true가 그대로 남는다. 두 실수 모두 철회한 표를 다음 조회에 섞는다.

[조건을 새로 충족할 때만 실행하는 설정](https://trailhead.salesforce.com/content/learn/modules/record-triggered-flows/build-a-record-triggered-flow)은 조건 진입 시 한 번 일할 때 유용하다. 여기서는 조건을 벗어나는 변경까지 처리해야 한다.

</details>

다음 장에서는 **변경 전 원본**으로 돌아간다. 모든 표에 위 판별이 적용됐다고 가정한다. 실제로 저장형 체크박스를 나중에 추가하면 기존 표의 값이 저절로 채워지지는 않는다.

[처음으로](../README.md) · [다음 장에서 SOQL로 조회하기 →](02-soql.md)
