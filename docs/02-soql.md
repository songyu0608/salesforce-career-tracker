# 2. SOQL로 여러 장 읽고 정렬하기

SOQL(Salesforce Object Query Language)은 Salesforce 레코드를 조회하는 언어다. [1장](01-flow.md)에서 준비된 다섯 장 가운데 **지금 열린 A와 B**의 표만 접수 순으로 읽어 보자. 실습에서는 모든 표와 관련 필드를 읽을 수 있다고 가정한다.

## 쿼리를 완성해 보기

아래 빈칸을 채워 본다. 결과에는 표 번호, 시간대, 접수 시각이 필요하다. T02와 T03의 접수 시각이 같다는 점에 유의한다.

```text
SELECT Ticket__c, Slot__c, JoinedAt__c
FROM InterviewTicket__c
WHERE ______ = true AND Slot__c IN (______)
ORDER BY JoinedAt__c ASC, ______ ASC
```

<details>
<summary>완성한 SOQL과 읽는 순서</summary>

```soql
SELECT Ticket__c, Slot__c, JoinedAt__c
FROM InterviewTicket__c
WHERE Ready__c = true AND Slot__c IN ('A', 'B')
ORDER BY JoinedAt__c ASC, Ticket__c ASC
```

- `FROM`에서 대기표 객체를 찾고, `WHERE`에서 준비 표시와 시간대 조건을 **둘 다** 만족하는 행만 남긴다. `IN`은 괄호 안 값 중 하나와 일치하는지 본다. T07은 이때 빠진다.
- `SELECT`는 결과로 가져올 필드를 고른다. `Ready__c`는 조건에서만 쓰므로 여기서 읽어 올 필요가 없다.
- `ORDER BY`는 첫 필드부터 차례로 비교한다. `ASC`는 오름차순이다. 먼저 접수 시각을 보고, 같으면 고유한 표 번호를 비교한다. 입력 파일에서 T03이 먼저 나와도 T02가 앞선다.

| 순서 | Ticket__c | Slot__c | JoinedAt__c (UTC, 시각만 표시) |
| --- | --- | --- | --- |
| 1 | T02 | A | 09:00 |
| 2 | T03 | A | 09:00 |
| 3 | T04 | B | 09:10 |
| 4 | T05 | B | 09:20 |

정렬 필드가 전부 같으면 상대 순서가 달라질 수 있다. 그래서 이 예제는 고정 폭의 고유 번호를 마지막 기준으로 둔다. [Salesforce SOQL의 ORDER BY 규칙](https://developer.salesforce.com/docs/platform/salesforce-soql-sosl/guide/sforce-api-calls-soql-select-orderby.html)을 참고한다.

</details>

## 쿼리 하나씩 바꿔 보기

각 문제는 위의 완성본에서 새로 시작한다. [원본 표](../README.md)를 보며 반환되는 번호를 순서대로 써 보자.

1. 맨 아래에 `LIMIT 2`를 추가하면 A와 B에서 한 장씩 나올까?
2. `IN ('A', 'B')`를 `IN ('B', 'C')`로 바꾸면 첫 표는 무엇일까?
3. `Ready__c = true AND`를 지우면 어떤 표들이 잘못 들어올까? 이때 시각이 빈 값은 기본 오름차순에서 먼저 온다.

<details>
<summary>답을 비교하고 다음 단계 정하기</summary>

1. T02, T03이다. `LIMIT`는 전체 결과 수를 제한한다. 두 장 모두 A라서 B의 첫 표인 T04가 잘린다.
2. T07, T04, T05다. C가 열리면 08:30에 접수된 T07이 처음 온다.
3. 시각이 없는 T06과 철회한 T01이 끼어들어 T06, T01, T02, T03, T04, T05가 된다. T08은 시간대 필터가 여전히 걸러 낸다.

`LIMIT`와 `WHERE`의 예는 [Salesforce SOQL 입문](https://trailhead.salesforce.com/content/learn/modules/soql-for-admins/get-started-with-soql-queries)에서도 나란히 볼 수 있다.

</details>

이제 정렬된 행을 **끝까지 읽을 수 있게** 두고, 이미 나온 시간대를 기억하면 된다. 이 조회 자체는 어떤 표도 수정하지 않는다.

[처음으로](../README.md) · [다음 장에서 Apex로 고르기 →](03-apex.md)
