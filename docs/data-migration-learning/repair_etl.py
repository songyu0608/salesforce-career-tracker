"""가상 자전거 수리점의 이관 판단 연습. 모든 변경은 메모리 안에서만 일어난다."""

from collections import Counter, defaultdict
from dataclasses import dataclass, field, replace
from typing import Optional


@dataclass(frozen=True)
class Customer:
    key: str
    nickname: str


@dataclass(frozen=True)
class Ticket:
    key: str
    customer_key: str
    status: str
    # 원본 행 번호는 추적용이므로 대상의 업무 필드 대조에서 제외한다.
    source_line: Optional[int] = field(default=None, compare=False)


# 기존 대상과 새 원본을 구분한다. 원본은 중복을 잃지 않도록 리스트로 둔다.
BEFORE_CUSTOMERS = {"C01": Customer("C01", "은색벨")}
BEFORE_TICKETS = {"T01": Ticket("T01", "C01", "접수")}
CUSTOMERS = [Customer("C01", "노란벨"), Customer("C02", "파란벨")]
TICKETS = [
    Ticket("T01", "C01", "완료"),
    Ticket("T02", "C02", "수리중"),
    Ticket("T03", "C03", "접수"),
    Ticket("T04", "C01", "접수"),
    Ticket("T04", "C02", "수리중"),
    Ticket("T05", "C02", "완료!"),
]


def review_key(key):
    """충돌 검토용으로만 양끝 공백과 대소문자 차이를 무시한다."""
    return key.strip().casefold()


def prepare(rows, parents=None, *, existing=()):
    """원본과 기존 대상에서 표기가 다른 키가 충돌하면 자동 병합을 막는다."""
    counts = Counter(row.key for row in rows)
    variants = defaultdict(set)
    for key in set(counts).union(existing):
        variants[review_key(key)].add(key)

    ready, held = [], []
    for number, row in enumerate(rows, start=1):
        if isinstance(row, Ticket):
            if row.source_line is None:
                row = replace(row, source_line=number)
            else:
                number = row.source_line

        if not row.key.strip():
            reason = "빈 키"
        elif counts[row.key] > 1:
            reason = "키 중복"
        elif len(variants[review_key(row.key)]) > 1:
            reason = "정규화 충돌"
        elif parents is not None and row.customer_key not in parents:
            reason = f"부모 미확인 {row.customer_key}"
        else:
            ready.append(row)
            continue
        held.append((number, row, reason))
    return ready, held


def load(before, ready):
    """검사를 통과한 행만 받는다. 수리점의 가상 규칙으로 행 실패를 재현한다."""
    after = before.copy()
    created, updated, failed = [], [], []
    for row in ready:
        if isinstance(row, Ticket) and row.status not in {"접수", "수리중", "완료"}:
            failed.append(row)
            continue
        if row.key in after:
            updated.append(row.key)
        else:
            created.append(row.key)
        after[row.key] = row
    return after, created, updated, failed


def retry_rows(failed, approved_status):
    """실패 목록에서 수정값이 확인된 티켓만 꺼내고 부모와 키는 유지한다."""
    return [
        replace(row, status=approved_status[row.key])
        for row in failed
        if row.key in approved_status
    ]


def mismatch_keys(expected, actual):
    """누락·추가된 키와 필드가 달라진 키를 모두 찾는다."""
    keys = expected.keys() | actual.keys()
    return sorted(key for key in keys if expected.get(key) != actual.get(key))


def main():
    parent_rows, parent_hold = prepare(CUSTOMERS, existing=BEFORE_CUSTOMERS)
    customers, new, changed, parent_fail = load(BEFORE_CUSTOMERS, parent_rows)
    print(f"고객 {len(BEFORE_CUSTOMERS)} → {len(customers)} | 신규 {new} | 갱신 {changed}")
    expected_customers = {
        "C01": Customer("C01", "노란벨"),
        "C02": Customer("C02", "파란벨"),
    }
    if parent_hold or parent_fail or mismatch_keys(expected_customers, customers):
        print("고객 처리 미완료 | 티켓 적재 중단")
        return

    ready, held = prepare(TICKETS, customers, existing=BEFORE_TICKETS)
    print(f"티켓 원본 {len(TICKETS)} | 보류 {len(held)} | 제출 {len(ready)}")
    for number, row, reason in held:
        print(f"  원본 {number}행 {row.key} | {reason}")

    first, new, changed, failed = load(BEFORE_TICKETS, ready)
    print(f"1차 티켓 {len(BEFORE_TICKETS)} → {len(first)} | 신규 {new} | 갱신 {changed}")
    for row in failed:
        print(f"  실패 {row.key} | 허용되지 않은 상태 {row.status}")

    # 담당자가 원본을 대조해 T05의 올바른 상태를 확인했다고 가정한다.
    retry = retry_rows(failed, {"T05": "완료"})
    retry_ready, retry_hold = prepare(retry, customers, existing=first)
    for number, row, reason in retry_hold:
        print(f"  재처리 보류 | 원본 {number}행 {row.key} | {reason}")
    final, new, changed, retry_fail = load(first, retry_ready)
    print(f"재처리 티켓 {len(first)} → {len(final)} | 신규 {new} | 갱신 {changed}")

    # 실제 결과에서 역산하지 않고, 승인한 범위의 기대값을 따로 정한다.
    expected_tickets = {
        "T01": Ticket("T01", "C01", "완료"),
        "T02": Ticket("T02", "C02", "수리중"),
        "T05": Ticket("T05", "C02", "완료"),
    }
    differences = mismatch_keys(expected_tickets, final)
    print(
        f"대조 | 고객 {len(customers)}/{len(expected_customers)} | "
        f"티켓 {len(final)}/{len(expected_tickets)} | 티켓 불일치 키 {differences}"
    )
    unresolved = len(failed) - len(retry) + len(retry_hold) + len(retry_fail)
    pending = len(held) + unresolved
    decision = "보류" if pending or differences else "승인 가능"
    print(f"미해결 원본 {pending}행 | 전체 이관 {decision}")


if __name__ == "__main__":
    main()
