#!/usr/bin/env python3
"""Complete Part D1 Validator: Coverage/Evidence (D1.1) and Plan Integrity (D1.2)."""

from __future__ import annotations

import argparse
import csv
import re
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

import yaml

S5_FORBIDDEN_RE = re.compile(r"(?:\u2014|\u2013| \x2d\x2d )")
SECRET_PATTERNS = [
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bghp_[A-Za-z0-9]{36}\b"),
    re.compile(r"\bgithub_pat_[A-Za-z0-9_]{22,}\b"),
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
]

REQUIRED_PACK_FILES = [
    "00-INDEX.md",
    "01-analysis/repo-census.md",
    "01-analysis/coverage-ledger.csv",
    "01-analysis/intent-inventory.md",
    "01-analysis/claims-register.md",
    "01-analysis/prior-plan-reconciliation.md",
    "01-analysis/cross-cutting.md",
    "01-analysis/git-history.md",
    "01-analysis/build-and-run-report.md",
    "01-analysis/test-assessment.md",
    "01-analysis/feature-inventory.md",
    "01-analysis/drift-report.md",
    "01-analysis/findings-register.md",
    "01-analysis/architecture-current.md",
    "02-product/PRD.md",
    "02-product/requirements.md",
    "02-product/user-stories.md",
    "02-product/ux-spec.md",
    "02-product/glossary.md",
    "03-architecture/architecture-target.md",
    "03-architecture/data-model.md",
    "03-architecture/threat-model.md",
    "04-engineering/constitution.md",
    "04-engineering/conventions.md",
    "04-engineering/repo-structure.md",
    "04-engineering/testing-strategy.md",
    "04-engineering/ci-cd-and-environments.md",
    "04-engineering/definition-of-ready-and-done.md",
    "05-plan/master-build-plan.md",
    "05-plan/backlog.yaml",
    "05-plan/traceability.md",
    "05-plan/risk-register.md",
    "05-plan/open-questions.md",
    "05-plan/assumptions.md",
    "05-plan/inbox.md",
    "06-factory/AGENTS.md",
    "06-factory/orchestration-guide.md",
    "06-factory/handoff-protocol.md",
    "06-factory/dispatch-prompts.md",
]

REQUIRED_TASK_SECTIONS = [
    "## Objective",
    "## Context",
    "## Starting state",
    "## Target state",
    "## Scope",
    "## Required reading",
    "## Owns",
    "## Contracts to honor",
    "## Implementation notes",
    "## Acceptance criteria",
    "## Tests to write first",
    "## Verification",
    "## Definition of Done",
    "## Escalate: stop and report instead of guessing if",
    "## Rollback",
    "## Completion report",
]


def load_ledger(ledger_path: Path) -> list[dict[str, str]]:
    with ledger_path.open("r", newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def verify_module_dossier(wt: Path, rows: list[dict[str, str]], module: str) -> tuple[bool, list[str], int, int, set[str]]:
    errors: list[str] = []
    mod_rows = [r for r in rows if r["module"] == module]
    if not mod_rows:
        return False, [f"Module '{module}' has 0 rows in ledger"], 0, 0, set()

    dossier_rel = mod_rows[0]["dossier"]
    dossier_path = wt / "docs" / "factory" / dossier_rel
    if not dossier_path.exists():
        return False, [f"Missing dossier file: {dossier_rel}"], 0, 0, set()

    text = dossier_path.read_text(encoding="utf-8")
    if S5_FORBIDDEN_RE.search(text):
        errors.append(f"S5 punctuation violation in {dossier_rel}")

    for pat in SECRET_PATTERNS:
        if pat.search(text):
            errors.append(f"Potential secret pattern matched in {dossier_rel}")

    parsed_files: dict[str, tuple[int, int]] = {}
    in_file_section = False
    file_col, lines_col, read_col = 0, 1, 2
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

    return (len(errors) == 0), errors, full_verified, full_lines, set(parsed_files.keys())


def paths_overlap(a: str, b: str) -> bool:
    a_clean = a.rstrip("*").rstrip("/")
    b_clean = b.rstrip("*").rstrip("/")
    if a == b or a_clean == b_clean:
        return True
    a_is_glob = "*" in a
    b_is_glob = "*" in b
    if a_is_glob and (b == a_clean or b.startswith(a_clean + "/") or b_clean.startswith(a_clean + "/")):
        return True
    if b_is_glob and (a == b_clean or a.startswith(b_clean + "/") or a_clean.startswith(b_clean + "/")):
        return True
    return False


def validate_plan_integrity(wt: Path, factory_dir: Path, rows: list[dict[str, str]]) -> tuple[list[str], dict[str, int]]:
    errs: list[str] = []
    stats: dict[str, int] = {}

    for rel in REQUIRED_PACK_FILES:
        p = factory_dir / rel
        if not p.exists() or p.stat().st_size == 0:
            errs.append(f"Missing or empty required pack file: {rel}")

    # D1.1 Claim verdicts check
    claims_txt = (factory_dir / "01-analysis/claims-register.md").read_text(encoding="utf-8")
    if "PENDING_A8" in claims_txt:
        errs.append("claims-register.md still contains PENDING_A8 rows")
    clm_rows = [l for l in claims_txt.splitlines() if l.startswith("| CLM-")]
    stats["claims"] = len(clm_rows)
    for l in clm_rows:
        cells = [c.strip() for c in l.strip("|").split("|")]
        if len(cells) < 5 or cells[4] not in ("CONFIRMED", "PARTIAL", "CONTRADICTED", "UNVERIFIABLE"):
            errs.append(f"Invalid verdict in claims-register: {l[:80]}")

    # D1.1 Prior-plan dispositions check
    ppr_txt = (factory_dir / "01-analysis/prior-plan-reconciliation.md").read_text(encoding="utf-8")
    ppr_rows = [l for l in ppr_txt.splitlines() if l.startswith("| PPR-")]
    stats["prior_plan_items"] = len(ppr_rows)
    for l in ppr_rows:
        cells = [c.strip() for c in l.strip("|").split("|")]
        if len(cells) < 6 or not any(k in cells[5] for k in ("CARRIED FORWARD", "MODIFIED", "DROPPED")):
            errs.append(f"Missing disposition in prior-plan-reconciliation: {l[:80]}")

    # D1.1 Existing intent/architecture records verdict check
    intent_txt = (factory_dir / "01-analysis/intent-inventory.md").read_text(encoding="utf-8")
    intent_rows = [
        l for l in intent_txt.splitlines()
        if l.startswith("| [") or l.startswith("| .github/CODEOWNERS")
    ]
    stats["intent_records"] = len(intent_rows)
    for l in intent_rows:
        cells = [c.strip() for c in l.strip("|").split("|")]
        if len(cells) < 7 or cells[6] not in ("CURRENT", "STALE", "SUPERSEDED", "CONTRADICTED", "UNIMPLEMENTED"):
            errs.append(f"Missing/invalid status verdict in intent-inventory: {l[:80]}")

    # D1.1 / C4 ADR files check
    adr_files = sorted((factory_dir / "03-architecture/adr").glob("ADR-*.md"))
    stats["adrs"] = len(adr_files)
    if len(adr_files) < 6:
        errs.append(f"Expected >= 6 ADR files, found {len(adr_files)}")
    for af in adr_files:
        atxt = af.read_text(encoding="utf-8")
        if "One-way door" not in atxt and "Two-way door" not in atxt:
            errs.append(f"ADR missing One-way/Two-way door classification: {af.name}")

    # Load backlog.yaml
    backlog = yaml.safe_load((factory_dir / "05-plan/backlog.yaml").read_text(encoding="utf-8"))
    phases = {p["id"]: p for p in backlog.get("phases", [])}
    epics = {e["id"]: e for e in backlog.get("epics", [])}
    stories = {s["id"]: s for s in backlog.get("stories", [])}
    sprints_list = backlog.get("sprints", [])
    sprints = {s["id"]: s for s in sprints_list}
    sprint_order = {s["id"]: idx for idx, s in enumerate(sprints_list)}
    tasks_list = backlog.get("tasks", [])
    tasks = {t["id"]: t for t in tasks_list}

    stats["phases"] = len(phases)
    stats["epics"] = len(epics)
    stats["stories"] = len(stories)
    stats["sprints"] = len(sprints)
    stats["tasks"] = len(tasks)

    if len(tasks_list) != len(tasks):
        errs.append("Duplicate task IDs in backlog.yaml")

    # Collect known valid IDs across requirements, findings, risks, ADRs
    req_txt = (factory_dir / "02-product/requirements.md").read_text(encoding="utf-8")
    fr_ids = set(re.findall(r"\bFR-\d{3}\b", req_txt))
    nfr_ids = set(re.findall(r"\bNFR-\d{3}\b", req_txt))
    must_frs = set()
    for l in req_txt.splitlines():
        if l.startswith("| FR-"):
            cells = [c.strip() for c in l.strip("|").split("|")]
            if len(cells) >= 3 and cells[2] == "Must":
                must_frs.add(cells[0])

    fnd_txt = (factory_dir / "01-analysis/findings-register.md").read_text(encoding="utf-8")
    fnd_ids = set(re.findall(r"\b(?:SEC|BUG|PERF|DEBT|DEAD|A11Y)-\d{3}\b", fnd_txt))
    crit_high_fnds = set()
    for l in fnd_txt.splitlines():
        m = re.match(r"^\|\s*((?:SEC|BUG|PERF|DEBT|DEAD|A11Y)-\d{3})\s*\|\s*([^|]+)\|", l)
        if m and ("Critical" in m.group(2) or "High" in m.group(2)):
            crit_high_fnds.add(m.group(1))

    risk_txt = (factory_dir / "05-plan/risk-register.md").read_text(encoding="utf-8")
    risk_ids = set(re.findall(r"\bRISK-\d{3}\b", risk_txt))
    crit_high_risks = set()
    for l in risk_txt.splitlines():
        if l.startswith("| RISK-"):
            cells = [c.strip() for c in l.strip("|").split("|")]
            if len(cells) >= 5 and ("Critical" in cells[4] or "High" in cells[4]):
                crit_high_risks.add(cells[0])

    adr_ids = {af.name.split("-")[0] + "-" + af.name.split("-")[1] for af in adr_files}
    clm_ids = set(re.findall(r"\bCLM-\d{3}\b", claims_txt))
    drf_ids = set(re.findall(r"\bDRF-\d{3}\b", (factory_dir / "01-analysis/drift-report.md").read_text(encoding="utf-8")))
    ppr_ids = set(re.findall(r"\bPPR-\d{3}\b", ppr_txt))
    valid_trace_ids = fr_ids | nfr_ids | fnd_ids | risk_ids | adr_ids | clm_ids | drf_ids | ppr_ids

    # Track covered trace IDs & created files across sprints
    covered_traces: set[str] = set()
    created_files_by_task: dict[str, set[str]] = defaultdict(set)
    for t in tasks_list:
        for o in t["owns"]:
            if "*" not in o:
                created_files_by_task[t["id"]].add(o)

    # Check task files 1:1 with backlog.yaml
    task_md_files = sorted((factory_dir / "05-plan/tasks").glob("T-*.md"))
    if {p.stem for p in task_md_files} != set(tasks.keys()):
        errs.append(f"Mismatch between backlog.yaml tasks and tasks/*.md files")

    # Lane positions per sprint
    task_sprint_pos: dict[str, tuple[int, str, int]] = {}
    max_lanes = int(backlog["meta"]["parallel_agents"])
    for sp in sprints_list:
        sp_id = sp["id"]
        if sp["phase"] not in phases:
            errs.append(f"Sprint {sp_id} references unknown phase {sp['phase']}")
        lanes = sp.get("lanes", {})
        if len(lanes) > max_lanes:
            errs.append(f"Sprint {sp_id} has {len(lanes)} lanes > parallel_agents={max_lanes}")
        # Check disjoint Owns across lanes in the same sprint!
        lane_owns: dict[str, list[tuple[str, str]]] = defaultdict(list)
        for lane_name, t_ids in lanes.items():
            for idx, tid in enumerate(t_ids):
                if tid not in tasks:
                    errs.append(f"Sprint {sp_id} lane {lane_name} references unknown task {tid}")
                    continue
                task_sprint_pos[tid] = (sprint_order[sp_id], lane_name, idx)
                for o in tasks[tid]["owns"]:
                    lane_owns[lane_name].append((tid, o))
        lane_names = sorted(lane_owns.keys())
        for i in range(len(lane_names)):
            for j in range(i + 1, len(lane_names)):
                l1, l2 = lane_names[i], lane_names[j]
                for tid1, p1 in lane_owns[l1]:
                    for tid2, p2 in lane_owns[l2]:
                        if paths_overlap(p1, p2):
                            errs.append(f"Sprint {sp_id} path conflict between {l1} ({tid1}: {p1}) and {l2} ({tid2}: {p2})")

    if set(task_sprint_pos.keys()) != set(tasks.keys()):
        errs.append("Some tasks in backlog.yaml are missing from sprint lane assignments")

    # Cycle detection & per-task D1.1/D1.2 rules
    visiting: set[str] = set()
    visited: set[str] = set()

    def dfs(tid: str) -> None:
        if tid in visiting:
            errs.append(f"Dependency cycle involving {tid}")
            return
        if tid in visited:
            return
        visiting.add(tid)
        for dep in tasks[tid].get("depends_on", []):
            if dep in tasks:
                dfs(dep)
        visiting.remove(tid)
        visited.add(tid)

    for tid in tasks:
        dfs(tid)

    valid_top_roots = {
        "AGENTS.md", ".claude", "cmd", "coderd", "enterprise", "aibridge",
        "agent", "cli", "codersdk", "provisioner", "provisionerd", "provisionersdk",
        "tailnet", "vpn", "pty", "cryptorand", "site", "docs", "scripts", "helm", "support", "testutil", "scaletest"
    }

    for t in tasks_list:
        tid = t["id"]
        if t["epic"] not in epics:
            errs.append(f"{tid}: unknown epic {t['epic']}")
        if t["story"] not in stories:
            errs.append(f"{tid}: unknown story {t['story']}")
        if t["phase"] not in phases:
            errs.append(f"{tid}: unknown phase {t['phase']}")
        if t["sprint"] not in sprints:
            errs.append(f"{tid}: unknown sprint {t['sprint']}")
        if t["size"] not in ("XS", "S", "M"):
            errs.append(f"{tid}: invalid size {t['size']} (no task > M)")
        if not t.get("traces_to"):
            errs.append(f"{tid}: empty traces_to")
        for tr in t.get("traces_to", []):
            covered_traces.add(tr)
            if tr not in valid_trace_ids:
                errs.append(f"{tid}: traces_to unknown ID {tr}")
        if not t.get("verify"):
            errs.append(f"{tid}: empty verify commands")

        # Every Owns conforms to repo-structure.md roots & does not touch forbidden paths
        for o in t["owns"]:
            top = o.split("/")[0]
            if top not in valid_top_roots:
                errs.append(f"{tid}: Owns path '{o}' outside valid repo-structure roots")
            if o.startswith(".github/workflows") or o == "coderd/x/chatd/ARCHITECTURE.md":
                errs.append(f"{tid}: Owns forbidden guarded path '{o}'")

        sp_idx, lane_name, lane_idx = task_sprint_pos[tid]
        # Dependencies earlier sprint or earlier in same lane
        for dep in t["depends_on"]:
            if dep not in tasks:
                errs.append(f"{tid}: depends_on unknown {dep}")
                continue
            d_sp, d_lane, d_idx = task_sprint_pos[dep]
            if not (d_sp < sp_idx or (d_sp == sp_idx and d_lane == lane_name and d_idx < lane_idx)):
                errs.append(f"{tid} ({t['sprint']}/{lane_name}) depends_on {dep} ({tasks[dep]['sprint']}/{d_lane}) which is not earlier")

        # Refactor task MUST depend on a characterization test task (type == test)
        if t["type"] == "refactor":
            if not any(tasks[d]["type"] == "test" for d in t["depends_on"] if d in tasks):
                errs.append(f"Refactor task {tid} does not depend on any characterization test task")

        # Exemplar precedes tasks that follow it
        for ex in t.get("follows", []):
            if ex not in tasks or not tasks[ex].get("exemplar"):
                errs.append(f"{tid}: follows {ex} which is not marked exemplar: true")
                continue
            ex_sp, ex_lane, ex_idx = task_sprint_pos[ex]
            if not (ex_sp < sp_idx or (ex_sp == sp_idx and ex_lane == lane_name and ex_idx < lane_idx)):
                errs.append(f"{tid}: follows exemplar {ex} which does not precede it")

        # Validate task spec markdown agreement with backlog.yaml
        md_path = factory_dir / t["spec"]
        md_txt = md_path.read_text(encoding="utf-8")
        for sec in REQUIRED_TASK_SECTIONS:
            if sec not in md_txt:
                errs.append(f"{tid}.md missing required section: {sec}")
        if "- AC-1" not in md_txt:
            errs.append(f"{tid}.md missing AC-1 acceptance criterion")

        # Parse Owns, Depends on, Verification from markdown and check agreement
        md_owns = re.findall(r"^- `([^`]+)`$", md_txt.split("## Owns")[1].split("## Contracts to honor")[0], flags=re.M)
        if md_owns != t["owns"]:
            errs.append(f"{tid}: Owns mismatch between backlog.yaml and {tid}.md")

        ver_block = md_txt.split("## Verification")[1].split("## Definition of Done")[0]
        md_vers = [m.group(1) for m in re.finditer(r"^\|\s*`([^`]+)`\s*\|", ver_block, flags=re.M)]
        if md_vers != t["verify"]:
            errs.append(f"{tid}: verify commands mismatch between backlog.yaml and {tid}.md")

        dep_line = [l for l in md_txt.splitlines() if l.startswith("| Depends on · Blocks |")]
        if dep_line:
            dep_cell = dep_line[0].split("|")[2].split("·")[0].strip()
            md_deps = [] if dep_cell == "none" else [x.strip() for x in dep_cell.split(",")]
            if md_deps != t["depends_on"]:
                errs.append(f"{tid}: depends_on mismatch between backlog.yaml and {tid}.md")

        # Required reading paths exist on disk, in pinned baseline commit, or created by upstream dependency
        pinned_sha = (backlog.get("meta", {}).get("source", {}) or {}).get("commit")
        rr_block = md_txt.split("## Required reading")[1].split("## Owns")[0]
        rr_paths = re.findall(r"^\d+\.\s+`([^`]+)`$", rr_block, flags=re.M)
        if len(rr_paths) > 15:
            errs.append(f"{tid}: {len(rr_paths)} required_reading files exceeds 15 limit")
        for rrp in rr_paths:
            if not (wt / rrp).exists():
                in_pinned = bool(
                    pinned_sha
                    and subprocess.run(
                        ["git", "-C", str(wt), "cat-file", "-e", f"{pinned_sha}:{rrp}"],
                        capture_output=True,
                    ).returncode == 0
                )
                if not in_pinned and not any(rrp in created_files_by_task[d] for d in t["depends_on"]):
                    errs.append(f"{tid}: required_reading '{rrp}' does not exist and is not created by direct depends_on")

    # Check coverage of Must FRs, Critical/High Findings, and Critical/High Risks
    also_traced_txt = (factory_dir / "05-plan/traceability.md").read_text(encoding="utf-8")
    traced_anywhere = covered_traces | set(re.findall(r"\b(?:FR|NFR|SEC|BUG|PERF|DEBT|DEAD|A11Y|RISK)-\d{3}\b", also_traced_txt))
    uncovered_must_frs = sorted(must_frs - covered_traces)
    uncovered_ch_fnds = sorted(crit_high_fnds - covered_traces)
    uncovered_ch_risks = sorted(crit_high_risks - traced_anywhere)
    if uncovered_must_frs:
        errs.append(f"Uncovered Must FRs in backlog tasks: {uncovered_must_frs}")
    if uncovered_ch_fnds:
        errs.append(f"Uncovered Critical/High findings in backlog tasks: {uncovered_ch_fnds}")
    if uncovered_ch_risks:
        errs.append(f"Uncovered Critical/High risks: {uncovered_ch_risks}")

    # D1.2 Hot-file designated owners check (04-engineering/repo-structure.md §5)
    hot_file_owners = {
        "AGENTS.md": {"T-0001", "T-0009"},
        "coderd/exp_chats.go": {"T-0002"},
        "coderd/exp_chats_test.go": {"T-0002"},
        "coderd/database/dbauthz/dbauthz.go": {"T-0004", "T-0011", "T-0031"},
        "coderd/database/dbauthz/dbauthz_test.go": {"T-0004", "T-0010", "T-0011", "T-0031"},
        "coderd/x/chatd/chatd.go": {"T-0019", "T-0020"},
        "coderd/x/chatd/chatd_test.go": {"T-0006", "T-0019", "T-0020"},
        "enterprise/coderd/coderd.go": {"T-0016", "T-0022"},
        "coderd/database/queries.sql.go": {"T-0018"},
        "coderd/database/querier.go": {"T-0018"},
        "coderd/database/models.go": {"T-0018"},
        "coderd/database/dump.sql": {"T-0018"},
        "enterprise/audit/table.go": {"T-0018"},
        "coderd/apidoc/docs.go": {"T-0029"},
        "coderd/apidoc/swagger.json": {"T-0029"},
        "site/src/api/typesGenerated.ts": {"T-0029"},
        "docs/reference/api/schemas.md": {"T-0029"},
        "docs/manifest.json": {"T-0030"},
        "docs/redirects.json": {"T-0030"},
    }
    for t in tasks_list:
        tid = t["id"]
        for o in t["owns"]:
            for hf, allowed_owners in hot_file_owners.items():
                if paths_overlap(o, hf) and tid not in allowed_owners:
                    errs.append(f"{tid}: Owns '{o}' overlaps hot file '{hf}' without designated ownership ({sorted(allowed_owners)})")

    # D1.2 Blocking Q-### precedence check (Q-001/Q-002 gated at T-0009 before T-0011/T-0018)
    oq_txt = (factory_dir / "05-plan/open-questions.md").read_text(encoding="utf-8")
    q_ids = re.findall(r"^\|\s*(Q-\d{3})\s*\|", oq_txt, flags=re.M)
    if len(q_ids) != len(set(q_ids)):
        errs.append("Duplicate Q-### IDs in open-questions.md")
    stats["open_questions"] = len(q_ids)
    gate_sp = task_sprint_pos["T-0009"][0]
    for gated_tid in ("T-0011", "T-0018"):
        if task_sprint_pos[gated_tid][0] <= gate_sp:
            errs.append(f"Blocking Q-002 gate T-0009 must precede {gated_tid}")

    # Check AGENTS.md <= 150 lines in 06-factory/AGENTS.md
    f_agents_lines = len((factory_dir / "06-factory/AGENTS.md").read_text(encoding="utf-8").splitlines())
    if f_agents_lines > 150:
        errs.append(f"06-factory/AGENTS.md has {f_agents_lines} lines (> 150 limit)")

    return errs, stats


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Factory Planning Pack (Part D1.1 + D1.2).")
    parser.add_argument("--worktree", default="/Users/bradstrawbridge/.agents/workspaces/coder-factory-plan-20261119")
    parser.add_argument("--verify-modules", nargs="*", default=[], help="Verify dossiers for specific modules.")
    parser.add_argument("--apply-verified", action="store_true", help="Mark verified FULL module rows READ_FULL in coverage-ledger.csv.")
    parser.add_argument("--skip-plan", action="store_true", help="Skip D1.2 plan integrity checks.")
    args = parser.parse_args()

    wt = Path(args.worktree).resolve()
    factory_dir = wt / "docs" / "factory"
    ledger_path = factory_dir / "01-analysis" / "coverage-ledger.csv"
    rows = load_ledger(ledger_path)

    backlog_meta = yaml.safe_load((factory_dir / "05-plan/backlog.yaml").read_text(encoding="utf-8")).get("meta", {})
    pinned_sha = (backlog_meta.get("source", {}) or {}).get("commit")
    use_pinned = bool(
        pinned_sha
        and subprocess.run(
            ["git", "-C", str(wt), "cat-file", "-e", f"{pinned_sha}^{{commit}}"],
            capture_output=True,
        ).returncode == 0
    )

    if use_pinned:
        tracked = [
            p
            for p in subprocess.check_output(["git", "-C", str(wt), "ls-tree", "-r", "-z", str(pinned_sha), "--name-only"]).decode("utf-8", errors="surrogateescape").split("\0")
            if p and not p.startswith("docs/factory/")
        ]
        expected_set = set(tracked)
    else:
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
    if len(rows) != len(ledger_set):
        all_errors.append("Duplicate file paths in coverage-ledger.csv")
    missing_from_ledger = expected_set - ledger_set
    extra_in_ledger = ledger_set - expected_set
    if missing_from_ledger:
        all_errors.append(f"Missing from ledger: {len(missing_from_ledger)} files (sample: {sorted(missing_from_ledger)[:5]})")
    if extra_in_ledger:
        all_errors.append(f"Extra in ledger: {len(extra_in_ledger)} files (sample: {sorted(extra_in_ledger)[:5]})")

    # D1.1 Ledger row checks
    pending_rows = [r["path"] for r in rows if r["status"] == "PENDING"]
    if pending_rows:
        all_errors.append(f"PENDING rows remain in ledger: {len(pending_rows)}")
    bad_full = [r["path"] for r in rows if r["read_policy"] == "FULL" and int(r["lines_read"]) != int(r["lines"])]
    if bad_full:
        all_errors.append(f"FULL rows with lines_read != lines: {len(bad_full)}")
    bad_non_full = [r["path"] for r in rows if r["read_policy"] != "FULL" and not r["notes"].strip()]
    if bad_non_full:
        all_errors.append(f"Non-FULL rows missing reason in notes: {len(bad_non_full)}")

    # Verify all 80 modules (or requested subset) and exact 1-dossier uniqueness
    mods_to_check = args.verify_modules if args.verify_modules else sorted({r["module"] for r in rows})
    verified_mods: set[str] = set()
    dossier_file_counts: Counter[str] = Counter()
    for mod in mods_to_check:
        ok, errs, f_cnt, l_cnt, d_files = verify_module_dossier(wt, rows, mod)
        for dfp in d_files:
            dossier_file_counts[dfp] += 1
        if args.verify_modules:
            print(f"MODULE {mod}: ok={ok} full_files={f_cnt} full_lines={l_cnt} errors={len(errs)}")
        if ok:
            verified_mods.add(mod)
        else:
            all_errors.extend(errs)
    if not args.verify_modules:
        dup_in_dossiers = [fp for fp, cnt in dossier_file_counts.items() if cnt > 1]
        missing_in_dossiers = ledger_set - set(dossier_file_counts.keys())
        extra_in_dossiers = set(dossier_file_counts.keys()) - ledger_set
        if dup_in_dossiers:
            all_errors.append(f"Files appearing in >1 dossier: {dup_in_dossiers[:5]}")
        if missing_in_dossiers:
            all_errors.append(f"Files missing across all dossiers: {len(missing_in_dossiers)}")
        if extra_in_dossiers:
            all_errors.append(f"Unknown files in dossiers not in ledger: {sorted(extra_in_dossiers)[:5]}")

    # Check S5 + secrets across docs/factory/
    s5_bad = []
    secret_bad = []
    for p in sorted(factory_dir.rglob("*")):
        if not p.is_file() or p.name in ("validate_pack.py", "compile_sharded_dossier.py") or "__pycache__" in str(p):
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

    # D1.1 Structural Citation Existence & Line-Bounds Check across 01-03
    cite_re = re.compile(r"\[E:\s*([^\]]+)\]")
    file_multi_re = re.compile(r"^(?:E:\s*)?([^:\s;]+):(L\d+(?:-L?\d+)?(?:,L?\d+(?:-L?\d+)?)*)(?:\s*·\s*([^;]+))?$")
    cite_docs = (
        [x for x in sorted((factory_dir / "01-analysis").glob("*.md")) if x.is_file()]
        + [x for x in sorted((factory_dir / "01-analysis/modules").iterdir()) if x.is_file() and x.name.endswith(".md")]
        + [x for x in sorted((factory_dir / "02-product").rglob("*.md")) if x.is_file()]
        + [x for x in sorted((factory_dir / "03-architecture").rglob("*.md")) if x.is_file()]
    )
    line_count_cache: dict[str, int] = {}
    cite_checked = 0
    for cdp in cite_docs:
        rel_cdp = str(cdp.relative_to(factory_dir))
        for lno, line in enumerate(cdp.read_text(encoding="utf-8").splitlines(), 1):
            for cm in cite_re.finditer(line):
                for part in [q.strip() for q in cm.group(1).strip().split(";")]:
                    fm = file_multi_re.match(part)
                    if not fm:
                        continue
                    cite_checked += 1
                    cpath, lspec = fm.group(1), fm.group(2)
                    if cpath not in line_count_cache:
                        if use_pinned:
                            target_in_git = cpath
                            for _ in range(4):
                                tree_info = subprocess.run(
                                    ["git", "-C", str(wt), "ls-tree", str(pinned_sha), "--", target_in_git],
                                    capture_output=True,
                                    text=True,
                                )
                                if tree_info.returncode != 0 or not tree_info.stdout.strip():
                                    target_in_git = ""
                                    break
                                mode = tree_info.stdout.split()[0]
                                if mode == "120000":
                                    link_res = subprocess.run(
                                        ["git", "-C", str(wt), "show", f"{pinned_sha}:{target_in_git}"],
                                        capture_output=True,
                                        text=True,
                                    )
                                    rel_target = link_res.stdout.strip()
                                    target_in_git = str((Path(target_in_git).parent / rel_target).as_posix())
                                    # normalize ../ segments
                                    parts: list[str] = []
                                    for seg in target_in_git.split("/"):
                                        if seg in ("", "."):
                                            continue
                                        if seg == ".." and parts:
                                            parts.pop()
                                        else:
                                            parts.append(seg)
                                    target_in_git = "/".join(parts)
                                    continue
                                break
                            if not target_in_git:
                                line_count_cache[cpath] = -1
                            else:
                                res = subprocess.run(
                                    ["git", "-C", str(wt), "show", f"{pinned_sha}:{target_in_git}"],
                                    capture_output=True,
                                )
                                if res.returncode != 0:
                                    line_count_cache[cpath] = -1
                                else:
                                    line_count_cache[cpath] = len(res.stdout.decode("utf-8", errors="replace").splitlines())
                        else:
                            tp = wt / cpath
                            if not tp.is_file():
                                line_count_cache[cpath] = -1
                            else:
                                line_count_cache[cpath] = len(tp.read_text(encoding="utf-8", errors="replace").splitlines())
                    max_l = line_count_cache[cpath]
                    if max_l < 0:
                        all_errors.append(f"Citation missing target file in {rel_cdp}:{lno}: {cpath}")
                        continue
                    nums = [int(x) for x in re.findall(r"\d+", lspec)]
                    if max_l == 0 and nums == [0, 0] or (max_l == 0 and nums == [0]):
                        continue
                    if min(nums) < 1 or max(nums) > max_l:
                        all_errors.append(f"Citation out of bounds in {rel_cdp}:{lno}: {cpath}:{lspec} (max={max_l})")

    # D1.2 Plan Integrity Checks
    plan_stats: dict[str, int] = {}
    if not args.skip_plan:
        p_errs, plan_stats = validate_plan_integrity(wt, factory_dir, rows)
        all_errors.extend(p_errs)

    status_counts = Counter(r["status"] for r in rows)
    policy_counts = Counter(r["read_policy"] for r in rows)
    full_done_lines = sum(int(r["lines_read"]) for r in rows if r["read_policy"] == "FULL" and r["status"] in ("READ_FULL", "VERIFIED"))
    full_total_lines = sum(int(r["lines"]) for r in rows if r["read_policy"] == "FULL")
    print(f"D1.1_COVERAGE: total_files={len(rows)} policies={dict(policy_counts)} statuses={dict(status_counts)} modules_verified={len(verified_mods)}/{len(mods_to_check)} full_lines_read={full_done_lines}/{full_total_lines} file_line_citations_verified={cite_checked}")
    if plan_stats:
        print(f"D1.2_PLAN_INTEGRITY: {plan_stats}")
    print(f"HYGIENE_CHECKS: s5_violations={len(s5_bad)} secret_hits={len(secret_bad)}")
    if all_errors:
        print(f"VALIDATION_ERRORS={len(all_errors)}")
        for e in all_errors[:30]:
            print("  ERR:", e)
        return 1
    print("VALIDATION_OK (0 errors)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
