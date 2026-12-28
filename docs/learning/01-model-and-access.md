# ① 지역을 조회하면 그 지역의 요청도 보일까?

[실습 개요와 9건의 입력](README.md) · 다음 단계는 [자동화 설계](02-automation.md)

## 과제 A · 한도 변경과 과거 기록

북부에서 접수한 R01과 R03은 같은 한도를 참조한다. 다음 달 한도가 바뀌어도 이미 심사에 들어간 R01이 왜 본부로 갔는지 설명할 수 있어야 한다.

1. 지역 하나와 요청 여러 건을 그린 뒤 어느 쪽에 관계 필드를 둘지 표시한다.
2. 요청의 소유자는 접수 담당자다. 지역이 운영을 종료해도 기존 요청은 남는다. Lookup과 Master-Detail 중 하나를 고르고, 삭제와 공유에 어떤 차이가 생기는지 설명한다.
3. 운영팀이 한도를 바꾸면 함께 바뀔 값과 그대로 남아야 할 값을 나눈다.

<details>
<summary>설계 예시 펼치기</summary>

```text
ServiceRegion__c   1 ───── 0..N  ServiceRequest__c
                                  └─ Region__c (필수 Lookup → ServiceRegion__c)
```

| 객체 | 필드와 형식 | 합의한 의미 |
| --- | --- | --- |
| `ServiceRegion__c` | `Code__c` Text, 고유·필수 | 변경하지 않는 지역 코드 N, S, W |
| `ServiceRegion__c` | `Cap__c` Number(9,0) | 현재 전결 한도. 비어 있으면 제출 보류 |
| `ServiceRequest__c` | `Name` Auto Number, `OwnerId` | 요청 번호와 소유자. R01 등은 실습용 표기 |
| `ServiceRequest__c` | `Region__c` Lookup, `Amount__c` Number(9,0) | 요청의 지역과 견적 금액 |
| `ServiceRequest__c` | `RegionCode__c` Picklist, `AppliedCap__c` Number(9,0) | 제출 시 확정한 지역 코드와 한도 사본 |
| `ServiceRequest__c` | `Route__c`, `Status__c` 각각 Picklist | 심사 경로와 진행 상태를 분리 |
| `ServiceRequest__c` | `InternalNote__c` Long Text Area | 접수팀 전용 메모. 합성 입력에는 넣지 않는다 |

- 지역과 요청은 소유자와 공개 범위가 다르다. 요청의 `Region__c`는 **필수 Lookup**이므로 저장하려면 지역이 필요하다. 운영을 종료한 지역은 기존 요청이 참조할 수 있게 남겨 두고 신규 선택만 막는다. 공식 문서에서 참조 대상의 삭제 동작을 고르는 옵션은 **입력이 선택 사항인 Lookup**에 한정된다.
- Master-Detail을 쓰면 상세 레코드의 접근이 상위에 종속되고 상위를 삭제할 때 상세도 함께 삭제된다. 예컨대 요청과 항상 함께 공개·삭제해도 되는 점검 항목이라면 요청을 상위로 한 Master-Detail을 검토할 수 있다.
- R01은 제출 당시 `N / 100 / CENTRAL`을 저장한다. 다음 달 북부 한도가 120이 되어도 이 세 값은 그대로다. 현재 한도를 보여 주는 관계 수식만으로는 이전 기준을 복원하기 어렵다.
- `cases.json`의 `region`은 지역 레코드를 찾아 변환한 코드다. 실제 Lookup이 보관하는 레코드 ID와 구분한다. 지역을 못 찾으면 저장 전 변환 단계에서 보류한다. R05는 W 지역이 존재하고 한도만 비어 있으므로 지역을 찾지 못한 경우와 구별한다.

실무에서는 먼저 표준 **Case**가 서비스 접수와 처리 이력을 충족하는지 확인한다. 이 실습에서는 지출 승인 단위를 독립적으로 소유·공유하는 경우를 가정해 가상 객체를 사용한다.

</details>

## 과제 B · 심사팀별로 볼 수 있는 행과 열

심사 대기 중인 건만 팀에 공개한다. 경로가 유효한 여섯 건은 모두 `Pending`, 보류 세 건은 `Draft`라고 가정한다. 심사자는 요청 소유자가 아니고 두 팀에 겸직하지 않는다. 상위 역할, 추가 공유, 전체 레코드 열람 권한으로 얻는 접근은 없다고 가정한다.

| 확인할 층 | 이 사례의 설계 |
| --- | --- |
| 객체 권한(CRUD) | 접수팀에는 요청 생성·읽기·수정, 심사팀에는 요청 읽기만 부여한다. 양쪽 모두 삭제 권한은 없다. |
| 필드 수준 보안(FLS) | 심사팀은 금액과 적용 한도를 읽고 내부 메모는 읽지 못한다. 경로·상태·확정 지역·적용 한도는 양쪽 모두 직접 수정할 수 없다. |
| 레코드 공유 | 요청의 조직 전체 기본값(OWD)은 Private이다. 소유자는 자기 요청을 보고 심사팀은 아래 조건에 맞는 건의 읽기 접근을 추가로 얻는다. |
| 업무 규칙 | 접수팀도 초안에서만 지역과 금액을 바꿀 수 있게 검증한다. 승인·반려에는 별도의 작업 배정과 해당 채널의 실행 권한이 필요하다. |

**심사자가 읽기만 할 수 있는 대상**은 `ServiceRequest__c` 객체와 해당 요청 레코드다. 아래 표는 요청을 누가 읽을 수 있는지만 정한다. 승인 작업은 별도 객체다. 같은 그룹을 공유 대상과 심사 담당자로 쓰더라도 승인 단계에서 그 그룹을 따로 지정해야 한다. [승인 채널과 권한 비교](02-automation.md)에서 읽기 전용으로 업무를 마칠 수 있는지 검토한다.

세 가지 조건 기반 공유 규칙을 제안한다. 각 행의 조건은 모두 동시에 맞아야 한다.

| 상태 | 경로 | 확정 지역 코드 | 읽기 전용으로 공유할 공개 그룹 |
| --- | --- | --- | --- |
| Pending | LOCAL | N | 북부 심사팀 |
| Pending | LOCAL | S | 남부 심사팀 |
| Pending | CENTRAL | 제한 없음 | 본부 심사팀 |

**왜 지역 필드가 두 개인가?** 조건 기반 공유 규칙에는 Lookup이나 수식 필드를 직접 쓸 수 없다. 그래서 제출 처리가 신뢰할 수 있는 지역 원본에서 코드를 읽어 일반 선택 목록에 기록한다. 접수자가 이 복사본을 임의로 바꾸거나 허용되지 않은 지역을 선택하지 못하게 서버에서도 검사한다. 서부는 아직 한도와 심사팀 규칙이 없다. 둘 다 준비되기 전에는 서부 제출을 열지 않는다.

다음 세 질문에 먼저 답해 보자.

1. 북부 심사팀은 R01과 R03 중 무엇을 볼 수 있을까? 내부 메모도 읽을 수 있을까?
2. 남부와 본부가 볼 수 있는 요청 번호는 무엇일까? 지역 목록을 읽을 수 있는 사람은 모든 요청도 읽을 수 있을까?
3. R03이 승인되면 북부 심사팀과 요청 소유자의 접근은 각각 어떻게 달라질까?

<details>
<summary>공유 결과와 오답 짚기</summary>

- 북부는 R03, R08을 읽는다. R01은 본부 심사 대상이다. R03에 대한 읽기 접근이 있어도 내부 메모는 FLS로 가려진다.
- 남부는 R02, R09를, 본부는 R01, R04를 읽는다. 이 모델에서 `Region__c`로 연결된 지역의 열람 권한만으로는 해당 요청까지 공유되지 않는다. R05~R07은 어떤 심사팀에도 공유되지 않는다.
- R03이 `Approved`로 바뀌고 공유 재계산이 끝나면 북부 팀은 이 규칙으로 얻었던 접근을 잃는다. 소유자는 계속 읽는다. 공유 규칙은 접근을 추가하므로 다른 경로로 얻은 접근까지 회수하지는 않는다.

이는 설계상 예상이다. 실제 검토에서는 그룹 구성원, 역할 계층, 권한 세트, 승인 담당자 배정으로 생기는 접근도 따로 확인한다. 레코드 공유만으로 승인 작업이 배정되지는 않는다.

</details>

## Salesforce 공식 자료

- [Salesforce 표준 객체 Case 참조](https://developer.salesforce.com/docs/platform/object-reference/references/standard-objects/object-case.html), [객체 관계와 종속성](https://trailhead.salesforce.com/content/learn/modules/data_modeling/object_relationships), [Lookup의 필수 여부와 삭제 옵션](https://help.salesforce.com/s/articleView?id=platform.overview_of_custom_object_relationships.htm&language=en_US&type=5)
- [객체·필드·레코드 접근의 구분](https://architect.salesforce.com/docs/architect/well-architected/guide/trust-identity-access-patterns.html), [OWD와 공유](https://trailhead.salesforce.com/content/learn/modules/data_security/data_security_records)
- [조건 기반 공유 예시](https://help.salesforce.com/s/articleView?id=security_sharing_cbs_about.htm&language=en_US&type=5), [공유 조건으로 사용할 수 없는 필드](https://help.salesforce.com/s/articleView?id=platform.security_sharing_rule_considerations.htm&language=en_US&type=5)
