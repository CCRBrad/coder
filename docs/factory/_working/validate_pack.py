#!/usr/bin/env python3
"""Coverage ledger, dossier integrity, and S5 hygiene validator (Part D1)."""

from __future__ import annotations

import argparse
import csv
import os
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

S5_FORBIDDEN_RE = re.compile(r"(?:\u2014|\u2013| \x2d\x2d )")
SECRET_PATTERNS = [
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bghp_[A-Za-z0-9]{36}\b"),
    re.compile(r"\bgithub_pat_[A-Za-z0-9_]{22,}\b"),
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
]


def load_ledger(ledger_path: Path) -> list[dict[str, str]]:
    with ledger_path.open("r", newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def verify_module_dossier(wt: Path, rows: list[dict[str, str]], module: str) -> tuple[bool, list[str], int, int]:
    errors: list[str] = []
    mod_rows = [r for r in rows if r["module"] == module]
    if not mod_rows:
        return False, [f"Module '{module}' has 0 rows in ledger"], 0, 0

    dossier_rel = mod_rows[0]["dossier"]
    dossier_path = wt / "docs" / "factory" / dossier_rel
    if not dossier_path.exists():
        return False, [f"Missing dossier file: {dossier_rel}"], 0, 0

    text = dossier_path.read_text(encoding="utf-8")
    if S5_FORBIDDEN_RE.search(text):
        errors.append(f"S5 punctuation violation in {dossier_rel}")

    for pat in SECRET_PATTERNS:
        if pat.search(text):
            errors.append(f"Potential secret pattern matched in {dossier_rel}")

    # Parse File by file markdown table rows dynamically by header column names
    parsed_files: dict[str, tuple[int, int]] = {}
    in_file_section = False
    file_col = 0
    lines_col = 1
    read_col = 2
    for line in text.splitlines():
        s = line.strip()
        if s.lower().startswith("## file by file"):
            in_file_section = True
            continue
        if in_file_section and s.startswith("## "):
            in_file_section = False
            continue
        if not in_file_section or not s.startswith("|"):
            continue
        cells = [c.strip() for c in s.strip("|").split("|")]
        if len(cells) < 3:
            continue
        low = [c.lower().replace("_", " ").strip("` ") for c in cells]
        if any(h in ("file", "path") for h in low) and any("lines" in h for h in low):
            for idx, h in enumerate(low):
                if h in ("file", "path"):
                    file_col = idx
                elif h == "lines":
                    lines_col = idx
                elif h in ("lines read", "read"):
                    read_col = idx
            continue
        if all(set(c) <= {"-", ":", " "} for c in cells):
            continue
        if max(file_col, lines_col, read_col) >= len(cells):
            continue
        raw_file = cells[file_col].strip("`").strip()
        try:
            l_total = int(cells[lines_col].replace(",", "").strip("` "))
            l_read = int(cells[read_col].replace(",", "").strip("` "))
        except ValueError:
            continue
        parsed_files[raw_file] = (l_total, l_read)

    full_verified = 0
    full_lines = 0
    for r in mod_rows:
        p = r["path"]
        exp_lines = int(r["lines"])
        pol = r["read_policy"]
        if p not in parsed_files:
            # Also allow basename only if unique? Require exact path!
            errors.append(f"{module}: missing file in dossier table: {p}")
            continue
        got_lines, got_read = parsed_files[p]
        if pol == "FULL":
            if got_lines != exp_lines:
                errors.append(f"{module}: {p} lines mismatch (dossier={got_lines}, ledger={exp_lines})")
            if got_read != exp_lines:
                errors.append(f"{module}: {p} incomplete read (lines_read={got_read}, expected={exp_lines})")
            else:
                full_verified += 1
                full_lines += exp_lines

    return (len(errors) == 0), errors, full_verified, full_lines


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Factory Planning Pack coverage and hygiene.")
    parser.add_argument("--worktree", default="/Users/bradstrawbridge/.agents/workspaces/coder-factory-plan-20261119")
    parser.add_argument("--verify-modules", nargs="*", default=[], help="Verify dossiers for specific modules.")
    parser.add_argument("--apply-verified", action="store_true", help="Mark verified FULL module rows READ_FULL in coverage-ledger.csv.")
    args = parser.parse_args()

    wt = Path(args.worktree).resolve()
    factory_dir = wt / "docs" / "factory"
    ledger_path = factory_dir / "01-analysis" / "coverage-ledger.csv"
    rows = load_ledger(ledger_path)

    # 1. Verify ledger matches git ls-files -z + untracked exactly
    tracked = [
        p
        for p in subprocess.check_output(["git", "-C", str(wt), "ls-files", "-z"]).decode("utf-8", errors="surrogateescape").split("\0")
        if p and not p.startswith("docs/factory/")
    ]
    untracked = [
        p
        for p in subprocess.check_output(["git", "-C", str(wt), "ls-files", "-z", "--others", "--exclude-standard"]).decode("utf-8", errors="surrogateescape").split("\0")
        if p and not p.startswith("docs/factory/")
    ]
    expected_set = set(tracked) | set(untracked)
    ledger_set = {r["path"] for r in rows}

    all_errors: list[str] = []
    missing_from_ledger = expected_set - ledger_set
    extra_in_ledger = ledger_set - expected_set
    if missing_from_ledger:
        all_errors.append(f"Missing from ledger: {len(missing_from_ledger)} files (sample: {sorted(missing_from_ledger)[:5]})")
    if extra_in_ledger:
        all_errors.append(f"Extra in ledger: {len(extra_in_ledger)} files (sample: {sorted(extra_in_ledger)[:5]})")

    # 2. Check S5 + secrets across docs/factory/
    s5_bad = []
    secret_bad = []
    for p in sorted(factory_dir.rglob("*")):
        if not p.is_file() or p.name == "validate_pack.py":
            continue
        txt = p.read_text(encoding="utf-8", errors="replace")
        if S5_FORBIDDEN_RE.search(txt):
            s5_bad.append(str(p.relative_to(factory_dir)))
        for pat in SECRET_PATTERNS:
            if pat.search(txt):
                secret_bad.append(str(p.relative_to(factory_dir)))
    if s5_bad:
        all_errors.append(f"S5 violations in: {s5_bad}")
    if secret_bad:
        all_errors.append(f"Secret pattern hits in: {secret_bad}")

    # 3. Verify requested modules
    verified_mods: set[str] = set()
    for mod in args.verify_modules:
        ok, errs, f_cnt, l_cnt = verify_module_dossier(wt, rows, mod)
        print(f"MODULE {mod}: ok={ok} full_files={f_cnt} full_lines={l_cnt} errors={len(errs)}")
        for e in errs[:15]:
            print("  ERR:", e)
        if ok:
            verified_mods.add(mod)
        else:
            all_errors.extend(errs)

    if args.apply_verified and verified_mods:
        updated = 0
        for r in rows:
            if r["module"] in verified_mods and r["read_policy"] == "FULL":
                r["status"] = "READ_FULL"
                r["lines_read"] = r["lines"]
                updated += 1
        fieldnames = ["path", "bytes", "lines", "language", "category", "read_policy", "status", "lines_read", "module", "dossier", "notes"]
        with ledger_path.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=fieldnames)
            w.writeheader()
            w.writerows(rows)
        print(f"LEDGER_UPDATED: marked {updated} FULL rows READ_FULL across {len(verified_mods)} verified modules")

    status_counts = Counter(r["status"] for r in rows)
    full_done_lines = sum(int(r["lines_read"]) for r in rows if r["read_policy"] == "FULL" and r["status"] in ("READ_FULL", "VERIFIED"))
    full_total_lines = sum(int(r["lines"]) for r in rows if r["read_policy"] == "FULL")
    print(f"LEDGER_SUMMARY: total={len(rows)} statuses={dict(status_counts)} full_lines_read={full_done_lines}/{full_total_lines}")
    if all_errors:
        print(f"VALIDATION_ERRORS={len(all_errors)}")
        for e in all_errors[:25]:
            print("  ERR:", e)
        return 1
    print("VALIDATION_OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
