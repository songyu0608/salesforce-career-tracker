# ③ Apex 테스트가 실패한 이유를 말로 설명하기

[이전 단계 · 자동화](02-automation.md) · [실습 개요](README.md) · [다음 단계 · PL 면접](04-interview.md)

여기서는 이미 조회한 지역 한도와 요청 목록을 받는다. 요청마다 **같은 위치에 결과 하나**를 돌려주는 것이 함수의 약속이다. 아래 두 클래스는 독해용 예시다. Salesforce에서 컴파일하거나 실행한 결과는 없다.

## 1. 코드를 읽기 전에 입력을 적는다

| 목록 위치 | 요청 | 지역 | 금액 | 한도 |
| ---: | --- | --- | ---: | ---: |
| 0 | R01 | N | 120 | 100 |
| 1 | R03 | N | 100 | 100 |
| 2 | R05 | W | 40 | 없음 |
| 3 | R02 | S | 120 | 150 |

우선 출력 네 개를 적는다. 세 번째 요청의 한도를 못 찾았을 때 네 번째 결과가 어느 위치에 남아야 할지도 표시한다.

## 2. 입력 한 건씩 따라간다

```apex
public with sharing class RegionalRouting {
    public class Item {
        public String regionCode;
        public Decimal amount;

        public Item(String regionCode, Decimal amount) {
            this.regionCode = regionCode;
            this.amount = amount;
        }
    }

    public static List<String> plan(List<Item> items, Map<String, Decimal> caps) {
        List<String> routes = new List<String>();
        for (Item item : items) {
            Decimal cap = caps.get(item.regionCode);
            if (cap == null || cap <= 0 || item.amount == null || item.amount <= 0) {
                routes.add('HOLD');
            } else if (item.amount > cap) {
                routes.add('CENTRAL');
            } else {
                routes.add('LOCAL');
            }
        }
        return routes;
    }
}
```

- `Item`은 지역 코드와 금액 한 쌍이다. `List`는 입력 순서를 유지한다. `Map`은 지역 코드로 한도를 찾는다. 비어 있지 않은 지역 코드를 키로 쓴다. 목록과 각 항목, 한도 맵 자체는 항상 전달된다고 가정한다.
- `||`는 왼쪽부터 검사해 참인 조건을 만나면 뒤 조건을 평가하지 않는다. 한도나 금액이 비었을 때는 바로 첫 분기로 간다.
- 각 분기에서 `add`는 한 번만 실행된다. 마지막에는 목록을 반환한다. 이 메서드 자체는 로그를 출력하거나 레코드를 저장하거나 승인 작업을 만들지 않는다.

<details>
<summary>반환값과 중간 과정을 확인한다</summary>

| 행 | 판단 | 이번에 붙는 값 | 누적 길이 |
| --- | --- | --- | ---: |
| R01 | 120 > 100 | CENTRAL | 1 |
| R03 | 100 > 100은 거짓 | LOCAL | 2 |
| R05 | W의 한도가 null | HOLD | 3 |
| R02 | 120 > 150은 거짓 | LOCAL | 4 |

반환값은 `[CENTRAL, LOCAL, HOLD, LOCAL]`이다. 보류 건을 건너뛰면 R02의 결과가 R05 위치에 들어간다. 호출자가 위치로 결과를 연결할 때 엉뚱한 요청을 심사에 보낼 수 있다.

</details>

## 3. 테스트 클래스에서 준비·실행·검증을 찾는다

```apex
@IsTest
private class RegionalRoutingTest {
    @IsTest
    static void keepsThresholdAndPositions() {
        Map<String, Decimal> caps = new Map<String, Decimal>{
            'N' => 100, 'S' => 150, 'W' => null
        };
        List<RegionalRouting.Item> items = new List<RegionalRouting.Item>{
            new RegionalRouting.Item('N', 120),
            new RegionalRouting.Item('N', 100),
            new RegionalRouting.Item('W', 40),
            new RegionalRouting.Item('S', 120)
        };

        Test.startTest();
        List<String> actual = RegionalRouting.plan(items, caps);
        Test.stopTest();

        System.Assert.areEqual(4, actual.size(), 'One route per request');
        System.Assert.areEqual('CENTRAL', actual[0], 'N above cap');
        System.Assert.areEqual('LOCAL', actual[1], 'N at cap');
        System.Assert.areEqual('HOLD', actual[2], 'W missing cap');
        System.Assert.areEqual('LOCAL', actual[3], 'S below cap');
    }

    @IsTest
    static void holdsMissingAmount() {
        List<RegionalRouting.Item> items = new List<RegionalRouting.Item>{
            new RegionalRouting.Item('N', null)
        };
        Map<String, Decimal> caps = new Map<String, Decimal>{ 'N' => 100 };
        List<String> actual = RegionalRouting.plan(items, caps);
        System.Assert.areEqual('HOLD', actual[0], 'No estimate');
    }
}
```

1. `@IsTest` 표식이 있는 클래스에서 두 테스트 메서드의 목적을 각각 한 줄로 쓴다.
2. 첫 메서드에서 준비한 값, 실제 호출, 기대값과 실제값을 비교하는 줄을 구분한다.
3. 개발자가 `>`를 `>=`로 바꾸면 첫 메서드에서 어느 단언문이 가장 먼저 실패할까? 기대값과 실제값을 적는다.
4. `routes.add('HOLD');`만 `continue;`로 바꾼 경우도 풀어 본다. 앞의 변경은 원복했다고 가정한다.
5. 아직 확인하지 못한 입력을 하나 골라 추가 테스트의 입력과 기대값을 말한다.

<details>
<summary>리뷰어의 답변과 실패 원인</summary>

- 첫 테스트는 경계값, 지역 차이, 보류 위치를 함께 검사한다. 둘째는 R06처럼 견적이 빠진 경우를 분리한다. 둘 다 메모리에서 입력을 만들어 기존 레코드가 필요 없다.
- `Test.startTest()`와 `Test.stopTest()`는 준비 코드와 테스트 대상의 한도 사용을 분리하는 구간을 만든다. 성공 여부를 판단하는 줄은 `areEqual(기대값, 실제값, 실패 메시지)`이다. 단순 동기 계산은 둘째 메서드처럼 직접 호출해서도 비교할 수 있다.
- `>=`라면 길이와 0번은 그대로다. 1번 R03에서 `N at cap`이 실패한다. 기대값은 `LOCAL`, 실제값은 `CENTRAL`이다. 경계값을 포함할 팀을 합의한 뒤 비교식을 고친다.
- 보류를 건너뛰면 첫 테스트의 길이 검사가 먼저 실패한다. 기대한 4개 대신 3개가 나온다. 두 번째 테스트에서도 빈 목록의 0번을 읽을 수 없다. 서로 다른 테스트 메서드의 실행 순서에는 의존하지 않는다.
- 추가 예시로 `S / 0`은 `HOLD`여야 한다. 빈 입력은 빈 목록이어야 한다. 200건을 넣을 때는 개수와 각 위치를 모두 확인한다. [로컬 테스트](test_routing.py)에서 이 세 경우를 찾아보자.

</details>

## 4. 로컬에서 한 번 더 대조한다

저장소 루트에서 아래 셸 명령을 실행해 네 줄을 읽는다. 지역별 한도가 비어 있는 경우와 한도 맵에 키가 없는 경우는 모두 보류한다.

```sh
cd docs/learning
python3 -B - <<'PY'
from routing import load_cases, route

cases = load_cases()
by_key = {row["key"]: row for row in cases["requests"]}
keys = ["R01", "R03", "R05", "R02"]
results = route([by_key[key] for key in keys], cases["caps"])
for key, result in zip(keys, results):
    print(key, result)
PY
cd ../..
```

이 출력은 **Python 모형**의 결과다. 독해한 Apex와 같은 규칙을 비교하기 위한 자료이며 Apex 테스트 통과나 플랫폼의 실행 환경까지 입증하지 않는다.

## Salesforce 공식 자료

- [List 순서와 인덱스](https://developer.salesforce.com/docs/platform/apex-dev/references/apex-dev/langcon-apex-collections-lists.html), [Map의 키와 값](https://developer.salesforce.com/docs/platform/apex-dev/references/apex-dev/langcon-apex-collections-maps.html), [논리 연산자](https://developer.salesforce.com/docs/platform/apex-dev/references/apex-dev/langcon-apex-expressions-operators-understanding.html)
- [Apex 테스트의 구조](https://trailhead.salesforce.com/content/learn/modules/apex_testing/apex_testing_intro), [기대값과 단언문](https://trailhead.salesforce.com/content/learn/modules/apex-testing-prepare-for-unit-testing/prepare-to-build-your-apex-tests)
- [테스트 대상의 한도 사용을 분리하는 방법](https://developer.salesforce.com/docs/platform/apex-dev/references/apex-dev/v68.0/apex-testing-tools-start-stop-test.html), [테스트 설계 원칙](https://developer.salesforce.com/docs/platform/apex-dev/references/apex-dev/apex-testing-best-practices.html)
