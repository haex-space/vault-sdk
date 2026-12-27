"""Focused regression tests for the review ledger's identity and state transitions."""

import fcntl
import importlib.util
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.dont_write_bytecode = True

MODULE_PATH = Path(__file__).with_name("review_state.py")
sys.path.insert(0, str(MODULE_PATH.parent))
from ledger_store import locked

SPEC = importlib.util.spec_from_file_location("review_state", MODULE_PATH)
review_state = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(review_state)


class ReviewStateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.source = self.root / "src" / "item.py"
        self.source.parent.mkdir()
        self.source.write_text("return None\n", encoding="utf-8")
        self.git = patch.object(review_state, "_git", side_effect=self.git_command)
        self.git.start()

    def tearDown(self):
        self.git.stop()
        self.temp.cleanup()

    def git_command(self, *args):
        if args == ("rev-parse", "--show-toplevel"):
            return str(self.root)
        if args[:2] == ("ls-files", "--error-unmatch"):
            return args[-1]
        if args[:2] == ("status", "--porcelain"):
            return "?? untracked.txt\n"
        raise AssertionError(f"unexpected git command: {args}")

    def finding(self, file="src/item.py", anchor="return None", key="early-return"):
        return review_state.parse_finding(
            {
                "file": file,
                "key": key,
                "anchor": anchor,
                "title": "Unexpected return",
                "details": "The branch exits early.",
                "tag": "bug",
                "severity": 3,
                "confidence": 9,
                "start_line": 1,
            },
            0,
        )

    def test_findings_use_stable_keys_when_the_anchor_moves(self):
        original = self.finding()
        self.source.write_text("if condition:\n    return None\n", encoding="utf-8")
        moved = self.finding(anchor="if condition:\n    return None")
        ledger = {"findings": [], "round": 0}

        first = review_state.record(ledger, [original], 7, "abc")
        second = review_state.record(ledger, [moved], 7, "def")

        self.assertEqual(len(first["new"]), 1)
        self.assertEqual(len(second["still_open"]), 1)
        self.assertEqual(len(ledger["findings"]), 1)

    def test_repeated_anchor_requires_more_context(self):
        self.source.write_text("return None\n\ndef other():\n    return None\n", encoding="utf-8")

        with self.assertRaisesRegex(review_state.LedgerError, "multiple locations"):
            self.finding()

    def test_clean_tree_check_counts_untracked_files(self):
        with self.assertRaisesRegex(review_state.LedgerError, "uncommitted changes"):
            review_state._require_clean(False)

    def test_thread_resolution_only_affects_the_linked_finding(self):
        finding = self.finding()
        entry = {
            "id": "RV-1",
            "file": finding["file"],
            "anchor": finding["anchor"],
            "problem_key": finding["problem_key"],
            "title": finding["title"],
            "details": finding["details"],
            "tag": finding["tag"],
            "severity": finding["severity"],
            "confidence": finding["confidence"],
            "start_line": finding["start_line"],
            "end_line": finding["end_line"],
            "status": review_state.OPEN,
            "thread": None,
            "seen": 1,
            "reopened": 0,
            "proposal": None,
        }
        ledger = {"findings": [entry], "round": 1}
        result = review_state.apply_threads(
            ledger, [{"thread": "T1", "resolved": True, "resolved_by": "author"}],
            review_state._located,
        )
        self.assertEqual(entry["status"], review_state.OPEN)
        self.assertEqual(result["unknown"], ["T1"])

        review_state.link(ledger, entry, "T2")
        result = review_state.apply_threads(
            ledger, [{"thread": "T2", "resolved": True, "resolved_by": "author"}],
            review_state._located,
        )
        self.assertEqual(entry["status"], review_state.REJECTED)
        self.assertEqual(len(result["rejected"]), 1)

    def test_ambiguous_anchor_does_not_settle_a_thread(self):
        self.source.write_text("return None\n\ndef other():\n    return None\n", encoding="utf-8")
        entry = {
            "id": "RV-1",
            "problem_key": "early-return",
            "file": "src/item.py",
            "anchor": ["return None"],
            "title": "Unexpected return",
            "details": "The branch exits early.",
            "tag": "bug",
            "severity": 3,
            "confidence": 9,
            "start_line": 1,
            "end_line": 1,
            "status": review_state.OPEN,
            "thread": "T1",
            "seen": 1,
            "reopened": 0,
            "proposal": None,
        }
        ledger = {"findings": [entry], "round": 1}

        result = review_state.apply_threads(
            ledger, [{"thread": "T1", "resolved": True, "resolved_by": "author"}],
            review_state._located,
        )

        self.assertEqual(entry["status"], review_state.OPEN)
        self.assertEqual(result["ambiguous"], [review_state.summary(entry)])

    def test_ledger_lock_excludes_a_second_writer(self):
        path = self.root / "state.json"
        with locked(path):
            lock_path = path.with_suffix(path.suffix + ".lock")
            second_fd = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o600)
            try:
                with self.assertRaises(BlockingIOError):
                    fcntl.flock(second_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            finally:
                os.close(second_fd)

    def test_automatic_reopen_clears_old_resolution(self):
        finding = self.finding()
        entry = {
            "id": "RV-1",
            "problem_key": finding["problem_key"],
            "file": finding["file"],
            "anchor": finding["anchor"],
            "fingerprint": finding["fingerprint"],
            "title": finding["title"],
            "details": finding["details"],
            "tag": finding["tag"],
            "severity": finding["severity"],
            "confidence": finding["confidence"],
            "proposal": None,
            "start_line": finding["start_line"],
            "end_line": finding["end_line"],
            "status": review_state.FIXED,
            "reopened": 0,
            "seen": 1,
            "thread": "T1",
            "resolution": {"by": "author", "reason": "old", "round": 1, "at": "now"},
        }
        ledger = {"findings": [entry], "round": 1}

        review_state.record(ledger, [finding], 7, "abc")

        self.assertEqual(entry["status"], review_state.OPEN)
        self.assertNotIn("resolution", entry)
        self.assertIsNone(entry["thread"])
        self.assertEqual(entry["reopened"], 1)


if __name__ == "__main__":
    unittest.main()
