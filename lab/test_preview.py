"""문서의 손풀이를 Python 모형과 대조한다."""

import unittest
from dataclasses import replace
from datetime import datetime

from preview import first_per_slot, load_tickets, ordered_tickets, ready


class PreviewTest(unittest.TestCase):
    def setUp(self):
        self.tickets = load_tickets()
        self.by_number = {t.number: t for t in self.tickets}
        self.slots = {"A", "B"}

    def test_ready_ignores_vacancies_but_requires_complete_input(self):
        self.assertEqual(len(self.tickets), 8)
        self.assertEqual(len(self.by_number), 8)
        self.assertEqual(
            {t.number for t in self.tickets if ready(t)},
            {"T02", "T03", "T04", "T05", "T07"},
        )

    def test_complete_then_withdraw_then_change_slot(self):
        ticket = self.by_number["T06"]
        self.assertFalse(ready(ticket))
        completed = replace(ticket, joined_at=datetime(2032, 5, 10, 8, 55))
        self.assertTrue(ready(completed))
        withdrawn = replace(completed, status="Withdrawn")
        self.assertFalse(ready(withdrawn))
        self.assertFalse(ready(replace(withdrawn, slot="A")))

    def test_tie_break_is_independent_of_file_order(self):
        for tickets in (self.tickets, list(reversed(self.tickets))):
            ordered = ordered_tickets(tickets, self.slots)
            self.assertEqual([t.number for t in ordered], ["T02", "T03", "T04", "T05"])

    def test_global_limit_misses_b(self):
        ordered = ordered_tickets(self.tickets, self.slots)
        self.assertEqual(first_per_slot(ordered[:2]), ["T02"])
        self.assertEqual(first_per_slot(ordered), ["T02", "T04"])

    def test_withdrawal_only_changes_a(self):
        self.by_number["T02"] = replace(self.by_number["T02"], status="Withdrawn")
        ordered = ordered_tickets(self.by_number.values(), self.slots)
        self.assertEqual(first_per_slot(ordered), ["T03", "T04"])

    def test_result_follows_time_order_not_slot_order(self):
        ordered = ordered_tickets(self.tickets, {"B", "C"})
        self.assertEqual([t.number for t in ordered], ["T07", "T04", "T05"])
        self.assertEqual(first_per_slot(ordered), ["T07", "T04"])

    def test_no_slots_or_no_waiting_tickets(self):
        for slots in (None, set()):
            self.assertEqual(ordered_tickets(self.tickets, slots), [])
        self.assertEqual(first_per_slot(ordered_tickets([], self.slots)), [])

    def test_two_hundred_tickets_and_repeated_preview(self):
        tickets = [
            replace(self.by_number["T02"], number=f"Q{i:03}", slot="A" if i < 200 else "B")
            for i in range(1, 201)
        ]
        for _ in range(2):
            ordered = ordered_tickets(tickets, self.slots)
            self.assertEqual(first_per_slot(ordered), ["Q001", "Q200"])
