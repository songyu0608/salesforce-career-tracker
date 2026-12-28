# 3. Apex 반복문 손으로 실행하기

Apex는 Salesforce에서 실행되는 프로그래밍 언어다. [2장의 조회 결과](02-soql.md)에서 시간대별로 한 장만 남기는 일을 코드로 읽어 보자. 가상 객체와 필드가 있다고 가정한 **독해용 예제**다. 실제 Org에서 컴파일하거나 실행한 코드는 아니다.

## 종이에 변수 두 개 그리기

- `seenSlots`는 이미 고른 **시간대**를 담는 `Set<String>`이다. Set은 같은 값을 두 번 담지 않는다. `add`는 처음 넣어 집합이 바뀌면 true, 이미 있으면 false를 돌려준다. [Apex Set 메서드](https://developer.salesforce.com/docs/platform/apex-ref/references/apex-ref/apex-methods-system-set.html)
- `result`는 돌려줄 **대기표 번호**를 담는 `List<String>`이다. List는 넣은 순서를 유지한다. `String`은 문자열이다.

`InterviewPreview.choose(new Set<String>{'A', 'B'})`를 호출했다고 가정한다. ①에서 출발해 ③의 조건을 읽을 때마다 종이의 집합에 먼저 값을 넣어 본다.

```apex
public with sharing class InterviewPreview {
    public static List<String> choose(Set<String> openSlots) {
        List<String> result = new List<String>();
        if (openSlots == null || openSlots.isEmpty()) {
            return result; // ① 열린 시간대가 없으면 조회도 생략한다.
        }

        List<InterviewTicket__c> tickets = [
            SELECT Ticket__c, Slot__c, JoinedAt__c
            FROM InterviewTicket__c
            WHERE Ready__c = true AND Slot__c IN :openSlots
            WITH USER_MODE
            ORDER BY JoinedAt__c ASC, Ticket__c ASC
        ]; // ② 여러 시간대를 한 번에 조회한다.

        Set<String> seenSlots = new Set<String>();
        for (InterviewTicket__c ticket : tickets) {
            if (seenSlots.add(ticket.Slot__c)) { // ③ 처음 보는 시간대인가?
                result.add(ticket.Ticket__c);   // ④ 표 번호를 맨 뒤에 붙인다.
            }
        }
        return result;
    }
}
```

`static` 메서드는 객체를 따로 만들지 않고 클래스 이름으로 호출한다. `||`는 둘 중 하나라도 참이면 참이다. 왼쪽이 참이면 오른쪽은 평가하지 않으므로 `null`에 `isEmpty()`를 호출하지 않는다.

대괄호 안은 Apex에 넣은 SOQL이다. `:openSlots`는 2장의 고정된 두 값을 메서드 입력에 연결하는 **바인드 변수**다. 독립 SOQL 예제에는 이 Apex 변수가 없다. `WITH USER_MODE`는 이 조회에 실행 사용자의 권한을 적용한다. [Trailhead의 SOQL 변수 설명](https://trailhead.salesforce.com/content/learn/modules/apex_database/apex_database_soql)과 [Apex의 데이터 접근 모드](https://developer.salesforce.com/docs/platform/apex-dev/references/apex-dev/v68.0/apex-classes-enforce-usermode.html)를 참고한다.

## 네 번의 반복 추적하기

첫 표 T02를 읽기 전에는 집합과 목록이 모두 비어 있다. 두 번째 표 T03에서 ③은 어떤 값을 돌려줄까? T04를 읽었을 때 `result`의 두 번째 값은 무엇일까?

<details>
<summary>각 반복이 끝난 직후의 변수 확인</summary>

| 읽은 표 | ③의 반환값 | seenSlots의 원소 | result의 순서 |
| --- | --- | --- | --- |
| T02 · A | true | A | T02 |
| T03 · A | false | A | T02 |
| T04 · B | true | A, B | T02, T04 |
| T05 · B | false | A, B | T02, T04 |

T03은 T02와 표 번호가 다르지만 시간대가 같다. ③이 false라서 ④를 건너뛴다. T04에서 처음으로 B를 보므로 T04를 붙인다. 최종 순서는 집합을 열거해서 얻은 것이 아니라 정렬된 행을 읽으며 목록에 추가한 순서다.

</details>

## 한 줄 고쳐 보기

동료가 ③의 조건을 `seenSlots.add(ticket.Ticket__c)`로 바꿨다. 먼저 네 행의 반환값을 적는다. 다음으로 ③을 원래대로 고치고, 입력만 `{'B', 'C'}`로 바꿔 결과를 예상한다.

<details>
<summary>실패 원인과 확인할 명령</summary>

표 번호가 모두 고유하므로 네 번 다 true가 되어 네 장이 전부 남는다. 한 시간대에서 한 장만 뽑는 규칙의 기준은 `Slot__c`다. 원상 복구 후 B와 C가 열리면 T07, T04 순이다. 입력에서 B를 먼저 적어도 접수 시각이 빠른 C가 먼저 나온다.

저장소 최상위에서 `python3 lab/preview.py --slots B C`로 업무 규칙을 대조한다. [Python 모형](../lab/preview.py)에서는 집합에 이미 있는지를 먼저 검사한다. Python의 `set.add`는 Apex와 달리 참·거짓을 반환하지 않는다.

</details>

이 메서드가 하는 데이터베이스 작업은 입력에 따라 SOQL 0회 또는 1회다. 레코드를 생성·수정·삭제하는 DML 문은 없다. 같은 스냅샷에서 미리보기를 두 번 호출해도 자리는 줄어들지 않는다.

[처음으로](../README.md) · [다음 장에서 설계 판단하기 →](04-design.md)
