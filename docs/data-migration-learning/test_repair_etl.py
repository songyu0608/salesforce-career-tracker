"""수리점 예제의 판단과 문서 출력을 검사한다. 네트워크는 사용하지 않는다."""

import io
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

import repair_etl as lab


class MigrationTests(unittest.TestCase):
    def setUp(self):
        customers, _, _, _ = lab.load(lab.BEFORE_CUSTOMERS, lab.CUSTOMERS)
        self.customers = customers

    def test_missing_parent_and_both_duplicates_are_held(self):
        ready, held = lab.prepare(lab.TICKETS, self.customers)
        self.assertEqual([row.key for row in ready], ["T01", "T02", "T05"])
        self.assertEqual(
            [(n, reason) for n, _, reason in held],
            [(3, "부모 미확인 C03"), (4, "키 중복"), (5, "키 중복")],
        )
        self.assertEqual(len(ready) + len(held), len(lab.TICKETS))

    def test_blank_key_and_blank_parent_do_not_pass(self):
        rows = [lab.Ticket(" ", "C01", "접수"), lab.Ticket("T06", "", "접수")]
        ready, held = lab.prepare(rows, self.customers)
        self.assertFalse(ready)
        self.assertEqual(len(held), 2)

    def test_ambiguous_customer_stops_ticket_load(self):
        duplicate = lab.Customer("C01", "초록벨")
        output = io.StringIO()
        with patch.object(lab, "CUSTOMERS", lab.CUSTOMERS + [duplicate]):
            with redirect_stdout(output):
                lab.main()
        self.assertIn("티켓 적재 중단", output.getvalue())
        self.assertNotIn("1차 티켓", output.getvalue())

    def test_update_changes_status_without_adding_a_ticket(self):
        ready, _ = lab.prepare(lab.TICKETS, self.customers)
        after, created, updated, failed = lab.load(lab.BEFORE_TICKETS, ready)
        self.assertEqual((created, updated), (["T02"], ["T01"]))
        self.assertEqual(after["T01"].status, "완료")
        self.assertEqual(lab.BEFORE_TICKETS["T01"].status, "접수")
        self.assertEqual(len(after), len(lab.BEFORE_TICKETS) + len(created))
        self.assertEqual([row.key for row in failed], ["T05"])
        self.assertNotIn("T05", after)

    def test_retry_requires_failure_and_approved_correction(self):
        ready, _ = lab.prepare(lab.TICKETS, self.customers)
        first, _, _, failed = lab.load(lab.BEFORE_TICKETS, ready)
        self.assertEqual(lab.retry_rows(failed, {}), [])
        retry = lab.retry_rows(failed, {"T01": "접수", "T05": "완료"})
        self.assertEqual(retry, [lab.Ticket("T05", "C02", "완료")])
        final, created, updated, errors = lab.load(first, retry)
        self.assertEqual((created, updated, errors), (["T05"], [], []))
        self.assertEqual(final["T01"], first["T01"])
        replay, created, updated, _ = lab.load(final, retry)
        self.assertEqual((replay, created, updated), (final, [], ["T05"]))

    def test_retry_keeps_source_line_when_parent_disappears(self):
        ready, held = lab.prepare(lab.TICKETS, self.customers, existing=lab.BEFORE_TICKETS)
        first, created, updated, failed = lab.load(lab.BEFORE_TICKETS, ready)
        self.assertEqual((len(lab.TICKETS), len(held), len(ready)), (6, 3, 3))
        self.assertEqual((len(created), len(updated), len(failed)), (1, 1, 1))
        self.assertEqual([(row.key, row.source_line) for row in failed], [("T05", 6)])

        retry = lab.retry_rows(failed, {"T05": "완료"})
        del self.customers["C02"]
        ready, held = lab.prepare(retry, self.customers, existing=first)
        self.assertEqual(ready, [])
        self.assertEqual(held, [(6, retry[0], "부모 미확인 C02")])
        self.assertEqual(held[0][1].source_line, 6)
        self.assertNotIn("T05", first)

    def test_normalization_collision_holds_both_spellings(self):
        for variant in ["t07", " T07 ", " t07 "]:
            with self.subTest(variant=variant):
                rows = [
                    lab.Ticket("T07", "C01", "접수"),
                    lab.Ticket(variant, "C02", "완료"),
                    lab.Ticket("T08", "C01", "접수"),
                ]
                ready, held = lab.prepare(rows, self.customers)
                self.assertEqual([row.key for row in ready], ["T08"])
                self.assertEqual(
                    [(n, row.key, reason) for n, row, reason in held],
                    [(1, "T07", "정규화 충돌"), (2, variant, "정규화 충돌")],
                )

    def test_collision_with_existing_customer_blocks_write(self):
        rows = [lab.Customer(" c01 ", "초록벨")]
        ready, held = lab.prepare(rows, existing=lab.BEFORE_CUSTOMERS)
        self.assertEqual(held, [(1, rows[0], "정규화 충돌")])
        self.assertEqual(
            lab.load(lab.BEFORE_CUSTOMERS, ready), (lab.BEFORE_CUSTOMERS, [], [], [])
        )

    def test_parent_reference_requires_exact_key(self):
        for key in ["c02", " C02 "]:
            with self.subTest(key=key):
                rows = [lab.Ticket("T07", key, "접수")]
                ready, held = lab.prepare(rows, self.customers)
                self.assertEqual(ready, [])
                self.assertEqual(held, [(1, rows[0], f"부모 미확인 {key}")])

    def test_same_count_can_hide_wrong_parent_or_status(self):
        before = lab.BEFORE_TICKETS
        for wrong in [lab.Ticket("T01", "C02", "접수"), lab.Ticket("T01", "C01", "완료")]:
            self.assertEqual(lab.mismatch_keys(before, {"T01": wrong}), ["T01"])

    def test_swapped_keys_are_reported_as_missing_and_extra(self):
        actual = {"T02": lab.Ticket("T02", "C01", "접수")}
        self.assertEqual(lab.mismatch_keys(lab.BEFORE_TICKETS, actual), ["T01", "T02"])

    def test_readme_output_matches_example(self):
        guide = Path(__file__).with_name("README.md").read_text(encoding="utf-8")
        expected = guide.split("```text\n", 1)[1].split("```", 1)[0]
        output = io.StringIO()
        with redirect_stdout(output):
            lab.main()
        self.assertEqual(output.getvalue(), expected)
        self.assertIn("미해결 원본 3행 | 전체 이관 보류", expected)


if __name__ == "__main__":
    unittest.main()
