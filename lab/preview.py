"""합성 대기표의 업무 규칙을 비교하는 오프라인 모형. Salesforce에 연결하지 않는다."""

import argparse
import csv
from dataclasses import dataclass, replace
from datetime import datetime
from pathlib import Path


@dataclass(frozen=True)
class Ticket:
    number: str
    slot: str
    status: str
    joined_at: datetime | None


def load_tickets():
    with Path(__file__).with_name("tickets.csv").open(encoding="utf-8", newline="") as file:
        return [
            Ticket(
                row["Ticket__c"],
                row["Slot__c"],
                row["Status__c"],
                datetime.strptime(row["JoinedAt__c"], "%Y-%m-%dT%H:%M:%SZ")
                if row["JoinedAt__c"] else None,
            )
            for row in csv.DictReader(file)
        ]


def ready(ticket):
    """1장. 저장할 때마다 현재 입력으로 다시 판단한다."""
    return ticket.status == "Waiting" and bool(ticket.slot) and ticket.joined_at is not None


def ordered_tickets(tickets, open_slots):
    """2장. 준비된 표 중 열린 시간대의 표만 접수 시각과 고유 번호로 정렬한다."""
    if not open_slots:
        return []
    return sorted(
        (t for t in tickets if ready(t) and t.slot in open_slots),
        key=lambda t: (t.joined_at, t.number),
    )


def first_per_slot(ordered):
    """3장. 이미 고른 시간대를 기억하고 표 번호는 순서대로 모은다."""
    seen_slots = set()
    result = []
    for ticket in ordered:
        if ticket.slot not in seen_slots:
            seen_slots.add(ticket.slot)
            result.append(ticket.number)
    return result


def main():
    tickets = load_tickets()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--slots", nargs="+", choices=("A", "B", "C"), default=["A", "B"],
                        help="빈자리가 한 자리씩 있는 시간대 (기본 A B)")
    parser.add_argument("--withdraw", choices=[t.number for t in tickets],
                        help="이번 실행에서만 철회할 대기표 한 장")
    args = parser.parse_args()
    tickets = [
        replace(t, status="Withdrawn") if t.number == args.withdraw else t
        for t in tickets
    ]
    prepared = sorted(t.number for t in tickets if ready(t))
    ordered = ordered_tickets(tickets, set(args.slots))
    print(f"1. 준비된 표 {len(prepared)}장", *prepared)
    print("2. 조회 순서", *(t.number for t in ordered))
    print("3. 미리보기", *first_per_slot(ordered))


if __name__ == "__main__":
    main()
