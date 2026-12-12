"""Command-line interface for the review findings ledger."""

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from ledger_lock import ledger_lock
import review_state as ledger


def _status_lines(state: dict[str, Any]) -> str:
    rows = [f"scope {state['scope']}, round {state['round']}"]
    for entry in state["findings"]:
        why = (
            f" ({entry['resolution']['by']}: {entry['resolution']['reason']})"
            if entry.get("resolution")
            else ""
        )
        where = f"{entry['file']}:{entry['start_line']}"
        rows.append(
            f"{entry['id']}  {entry['status']:<8} s{entry['severity']} {where}  "
            f"{entry['title']}{why}"
        )
    return "\n".join(rows)


def build_parser() -> argparse.ArgumentParser:
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--scope", help="ledger name; default: the current branch")
    parser = argparse.ArgumentParser(
        description=ledger.__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("prior", "status", "forget"):
        sub.add_parser(name, parents=[common])
    for name in ("reconcile", "record", "threads"):
        cmd = sub.add_parser(name, parents=[common])
        cmd.add_argument(
            "--allow-dirty", action="store_true", help="compare with files that are not committed"
        )
        if name == "record":
            cmd.add_argument("--min-confidence", type=int, default=ledger.DEFAULT_MIN_CONFIDENCE)
            cmd.add_argument(
                "--reviewed",
                required=True,
                metavar="SHA",
                help="the commit the review was made against",
            )
    link_cmd = sub.add_parser("link", parents=[common])
    link_cmd.add_argument("id")
    link_cmd.add_argument("--thread", required=True)
    for name in ("reject", "fix", "reopen"):
        cmd = sub.add_parser(name, parents=[common])
        cmd.add_argument("id")
        cmd.add_argument("--by", help="who decided; default: git user.name")
        if name != "reopen":
            cmd.add_argument("--reason", required=name == "reject", default="")
    return parser


def _stdin_json() -> Any:
    try:
        return json.load(sys.stdin)
    except ValueError as error:
        raise ledger.LedgerError(f"stdin is not JSON: {error}") from error


def _person(args: argparse.Namespace) -> str:
    return args.by or ledger._git_config("user.name") or "operator"


def run(args: argparse.Namespace) -> Any:
    path = ledger._ledger_path(args.scope)
    with ledger_lock(path):
        if args.command == "forget":
            path.unlink(missing_ok=True)
            return {"forgotten": path.name}
        state = ledger.load(path, args.scope)
        if args.command == "status":
            return _status_lines(state)
        if args.command == "prior":
            return ledger.prior(state)
        if args.command in ("reconcile", "record", "threads"):
            ledger._require_clean(args.allow_dirty)
        if args.command == "reconcile":
            result = ledger.reconcile(state)
        elif args.command == "record":
            if not ledger.DEFAULT_MIN_CONFIDENCE <= args.min_confidence <= 10:
                raise ledger.LedgerError("--min-confidence must be from 7 to 10")
            head = ledger._reviewed_head(args.reviewed)
            raw = _stdin_json()
            if not isinstance(raw, list):
                raise ledger.LedgerError("stdin must be a JSON array of findings")
            findings = [ledger.parse_finding(item, i) for i, item in enumerate(raw)]
            ledger._reviewed_head(head)
            result = ledger.record(state, findings, args.min_confidence, head)
        elif args.command == "threads":
            result = ledger.apply_threads(state, ledger.parse_thread_states(_stdin_json()))
        else:
            entry = ledger._find(state, args.id)
            if args.command == "link":
                result = ledger.link(state, entry, args.thread)
            elif args.command == "reopen":
                entry["status"] = ledger.OPEN
                entry.pop("resolution", None)
                entry["thread"] = None
                result = ledger._summary(entry)
            else:
                status = ledger.REJECTED if args.command == "reject" else ledger.FIXED
                ledger._resolve(state, entry, status, _person(args), args.reason or "marked fixed")
                result = ledger._summary(entry)
        ledger.save(path, state)
        return result


def main(argv: list[str] | None = None) -> int:
    try:
        result = run(build_parser().parse_args(argv))
    except ledger.LedgerError as error:
        print(f"review-state: {error}", file=sys.stderr)
        return 2
    print(result if isinstance(result, str) else json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
