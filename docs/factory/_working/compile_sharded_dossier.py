#!/usr/bin/env python3
"""Verify shard dossiers against _working/shards.json and compile multi-part modules
into a single canonical 01-analysis/modules/<module>.md dossier."""

import argparse
import csv
import datetime
import json
import re
import sys
from pathlib import Path

WT = Path("/Users/bradstrawbridge/.agents/workspaces/coder-factory-plan-20261119")
SHARDS_PATH = WT / "docs/factory/_working/shards.json"
LEDGER_PATH = WT / "docs/factory/01-analysis/coverage-ledger.csv"
SPACED_DOUBLE_HYPHEN = " " + "-" * 2 + " "
S5_PATTERNS = [("\u2014", "em-dash"), ("\u2013", "en-dash"), (SPACED_DOUBLE_HYPHEN, "spaced-double-hyphen")]


def sanitize_s5(path: Path) -> bool:
    txt = path.read_text(encoding="utf-8")
    new_txt = txt.replace("\u2014", "-").replace("\u2013", "-").replace(SPACED_DOUBLE_HYPHEN, " - ")
    if new_txt != txt:
        path.write_text(new_txt, encoding="utf-8")
        return True
    return False


def parse_file_table(md_text: str) -> dict[str, tuple[int, int, str, str, str]]:
    """Return {path: (lines, lines_read, category, policy, summary)} from ## File by file."""
    rows: dict[str, tuple[int, int, str, str, str]] = {}
    in_section = False
    col_idx: dict[str, int] = {}
    for raw in md_text.splitlines():
        line = raw.strip()
        if re.match(r"^##\s+File by file\b", line, re.IGNORECASE):
            in_section = True
            col_idx = {}
            continue
        if in_section and line.startswith("## "):
            break
        if not in_section or not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        if not col_idx:
            lowered = [c.lower().replace(" ", "_") for c in cells]
            if "path" in lowered:
                for i, name in enumerate(lowered):
                    col_idx[name] = i
            continue
        if all(re.fullmatch(r":?-+:?", c) for c in cells if c):
            continue
        if len(cells) <= max(col_idx.get("path", 0), col_idx.get("lines_read", 2)):
            continue
        p = cells[col_idx["path"]].strip("`").strip()
        if not p or p.lower() == "path":
            continue
        try:
            lines = int(cells[col_idx.get("lines", 1)].replace(",", "").strip())
            lines_read = int(cells[col_idx.get("lines_read", 2)].replace(",", "").strip())
        except (ValueError, IndexError):
            continue
        cat = cells[col_idx["category"]].strip() if "category" in col_idx and col_idx["category"] < len(cells) else "SOURCE"
        pol = cells[col_idx["policy"]].strip() if "policy" in col_idx and col_idx["policy"] < len(cells) else "FULL"
        summary = cells[col_idx["summary"]].strip() if "summary" in col_idx and col_idx["summary"] < len(cells) else ""
        rows[p] = (lines, lines_read, cat, pol, summary)
    return rows


def extract_body_before_file_table(md_text: str) -> str:
    lines = md_text.splitlines()
    out = []
    for line in lines:
        if re.match(r"^##\s+File by file\b", line.strip(), re.IGNORECASE):
            break
        out.append(line)
    # Strip top-level H1 and Pack version header line from shard body
    cleaned = []
    for i, l in enumerate(out):
        if i < 4 and (l.startswith("# ") or l.startswith("Pack version:")):
            continue
        cleaned.append(l)
    return "\n".join(cleaned).strip()


def verify_shard(shard: dict, sanitize: bool = True) -> tuple[bool, list[str]]:
    errs: list[str] = []
    out_path = WT / shard["output_path"]
    if not out_path.exists():
        return False, [f"Missing shard output: {shard['output_path']}"]
    if sanitize:
        sanitize_s5(out_path)
    txt = out_path.read_text(encoding="utf-8")
    for ch, label in S5_PATTERNS:
        if ch in txt:
            errs.append(f"S5 {label} violation in {shard['output_path']}")
    table = parse_file_table(txt)
    for f in shard["files"]:
        p = f["path"]
        exp_lines = int(f["lines"])
        if p not in table:
            errs.append(f"Missing file row in {shard['shard_id']}: {p}")
            continue
        got_lines, got_read, _, _, _ = table[p]
        if got_lines != exp_lines or got_read != exp_lines:
            errs.append(
                f"Line mismatch in {shard['shard_id']} for {p}: expected {exp_lines}/{exp_lines}, got {got_lines}/{got_read}"
            )
    return len(errs) == 0, errs


def compile_module(module: str, shards: list[dict]) -> Path:
    mod_shards = sorted([s for s in shards if s["module"] == module], key=lambda s: s["part"])
    if not mod_shards:
        raise SystemExit(f"No shards found for module {module}")
    all_rows: dict[str, tuple[int, int, str, str, str]] = {}
    part_sections: list[str] = []
    total_files = 0
    total_lines = 0
    for s in mod_shards:
        ok, errs = verify_shard(s, sanitize=True)
        if not ok:
            raise SystemExit(f"Shard {s['shard_id']} failed verification:\n  " + "\n  ".join(errs))
        p = WT / s["output_path"]
        txt = p.read_text(encoding="utf-8")
        tbl = parse_file_table(txt)
        all_rows.update(tbl)
        body = extract_body_before_file_table(txt)
        total_files += s["file_count"]
        total_lines += s["line_count"]
        part_sections.append(
            f"## Part {s['part']} of {s['total_parts']} ({s['file_count']} FULL files, {s['line_count']} lines)\n\n{body}"
        )

    # Append any non-FULL (STRUCTURED/CATALOG) rows for this module from coverage-ledger.csv
    with LEDGER_PATH.open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["module"] == module and r["read_policy"] != "FULL" and r["path"] not in all_rows:
                note = r["notes"] or f"{r['read_policy']} asset covered in structured/catalog summary"
                all_rows[r["path"]] = (int(r["lines"]), int(r["lines_read"]), r["category"], r["read_policy"], note)

    now = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
    header = (
        f"# Module Dossier: `{module}`\n\n"
        f"Pack version: 1 | Generated: {now} | "
        f"Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | "
        f"Status: Draft | Related: [coverage-ledger.csv](../coverage-ledger.csv), [repo-census.md](../repo-census.md)\n\n"
        f"Compiled from {len(mod_shards)} verified line-by-line shards covering {total_files} FULL files ({total_lines:,} lines).\n"
    )
    table_lines = [
        "## File by file",
        "",
        "| Path | Lines | Lines Read | Category | Policy | Summary |",
        "|---|---:|---:|---|---|---|",
    ]
    for path in sorted(all_rows):
        lines, lines_read, cat, pol, summary = all_rows[path]
        safe_summary = summary.replace("|", "/").replace("\u2014", "-").replace("\u2013", "-").replace(SPACED_DOUBLE_HYPHEN, " - ")
        table_lines.append(f"| `{path}` | {lines} | {lines_read} | {cat} | {pol} | {safe_summary} |")

    compiled = header + "\n\n" + "\n\n---\n\n".join(part_sections) + "\n\n" + "\n".join(table_lines) + "\n"
    compiled = compiled.replace("\u2014", "-").replace("\u2013", "-").replace(SPACED_DOUBLE_HYPHEN, " - ")
    dest = WT / f"docs/factory/01-analysis/modules/{module}.md"
    dest.write_text(compiled, encoding="utf-8")
    return dest


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--verify-shard", nargs="*", help="Shard IDs to verify")
    ap.add_argument("--compile-module", nargs="*", help="Module names to compile from verified shards")
    args = ap.parse_args()
    shards = json.loads(SHARDS_PATH.read_text(encoding="utf-8"))
    by_id = {s["shard_id"]: s for s in shards}

    rc = 0
    if args.verify_shard:
        for sid in args.verify_shard:
            if sid not in by_id:
                print(f"ERROR: unknown shard_id {sid}", file=sys.stderr)
                rc = 1
                continue
            ok, errs = verify_shard(by_id[sid])
            print(f"SHARD {sid}: ok={ok} errors={len(errs)}")
            for e in errs[:20]:
                print("  ERR:", e)
            if not ok:
                rc = 1
    if args.compile_module:
        for mod in args.compile_module:
            dest = compile_module(mod, shards)
            print(f"COMPILED {mod} -> {dest}")
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
