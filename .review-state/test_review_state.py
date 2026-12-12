"""Focused regression tests for the review ledger's identity and state transitions."""

import fcntl
import importlib.util
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

MODULE_PATH = Path(__file__).with_name("review_state.py")
sys.path.insert(0, str(MODULE_PATH.parent))
from ledger_lock import ledger_lock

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
        self.git = patch.object(
            review_state, "_git", side_effect=lambda *args: str(self.root)
        )
        self.git.start()

    def tearDown(self):
        self.git.stop()
        self.temp.cleanup()

    def finding(self, file="src/item.py", anchor="return None"):
        return review_state.parse_finding(
            {
                "file": file,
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

    def test_repeated_anchor_is_rejected_as_ambiguous(self):
        self.source.write_text("return None\n\ndef other():\n    return None\n", encoding="utf-8")
        with self.assertRaisesRegex(review_state.LedgerError, "multiple locations"):
            self.finding()

    def test_finding_paths_are_canonical_before_fingerprinting(self):
        absolute = self.finding(str(self.source))
        relative = self.finding("src/./item.py")
        self.assertEqual(absolute["file"], "src/item.py")
        self.assertEqual(absolute["fingerprint"], relative["fingerprint"])

    def test_old_thread_resolution_does_not_close_reopened_finding(self):
        finding = self.finding()
        entry = {
            "id": "RV-1",
            "file": finding["file"],
            "anchor": finding["anchor"],
            "title": finding["title"],
            "tag": finding["tag"],
            "severity": finding["severity"],
            "start_line": finding["start_line"],
            "end_line": finding["end_line"],
            "status": review_state.OPEN,
            "thread": None,
            "seen": 1,
        }
        ledger = {"findings": [entry], "round": 1}
        result = review_state.apply_threads(
            ledger, [{"thread": "T1", "resolved": True, "resolved_by": "author"}]
        )
        self.assertEqual(entry["status"], review_state.OPEN)
        self.assertEqual(result["unknown"], ["T1"])
        review_state.link(ledger, entry, "T2")
        result = review_state.apply_threads(
            ledger, [{"thread": "T2", "resolved": True, "resolved_by": "author"}]
        )
        self.assertEqual(entry["status"], review_state.REJECTED)
        self.assertEqual(len(result["rejected"]), 1)

    def test_ledger_lock_excludes_a_second_writer(self):
        path = self.root / "state.json"
        with ledger_lock(path):
            second_fd = os.open(path.with_suffix(".lock"), os.O_CREAT | os.O_RDWR, 0o600)
            try:
                with self.assertRaises(BlockingIOError):
                    fcntl.flock(second_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            finally:
                os.close(second_fd)

    def test_automatic_reopen_clears_old_resolution(self):
        finding = self.finding()
        entry = {
            "id": "RV-1",
            "file": finding["file"],
            "anchor": finding["anchor"],
            "fingerprint": finding["fingerprint"],
            "title": finding["title"],
            "details": finding["details"],
            "tag": finding["tag"],
            "severity": finding["severity"],
            "proposal": finding["proposal"],
            "start_line": finding["start_line"],
            "end_line": finding["end_line"],
            "status": review_state.FIXED,
            "reopened": 0,
            "seen": 1,
            "resolution": {"reason": "old"},
        }
        ledger = {"findings": [entry], "round": 1}
        review_state.record(ledger, [finding], 7, "abc")
        self.assertEqual(entry["status"], review_state.OPEN)
        self.assertNotIn("resolution", entry)
        self.assertEqual(entry["reopened"], 1)


if __name__ == "__main__":
    unittest.main()
