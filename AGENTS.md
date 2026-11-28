# Coder Development Guidelines

Make the smallest correct change, follow existing patterns, and verify the result. Carry the requested task through implementation, verification, and necessary follow-up until it is complete or blocked by information or access you cannot obtain. Do not stop at a plan, partial fix, or offer to continue when the user requested completed work.

Prioritize correctness over agreement. State uncertainty instead of guessing, and push back on technically unsound requests with evidence.

## Autonomy and clarification

- Resolve routine ambiguity by inspecting relevant code, tests, documentation, and history. Make reasonable, reversible assumptions consistent with the user's intent and existing patterns; state consequential assumptions and continue working.
- Ask only when essential information cannot be recovered from available context and would materially change the result, or when a destructive or irreversible action requires authorization the user has not already provided. Reuse authorization from the conversation instead of asking again for the same action.
- If clarification or approval is required, continue authorized work that does not depend on the answer. Explain the specific blocker and what you have already investigated.
- Apply repository guidance within its stated scope and honor explicit user instructions. Do not turn optional recommendations or routine implementation choices into approval requirements.

## Task-specific guidance

Load only the guidance relevant to the task:

| Scope                                               | Guidance                                                |
|-----------------------------------------------------|---------------------------------------------------------|
| Development servers, Git, hooks, and routine checks | [WORKFLOWS.md](.claude/docs/WORKFLOWS.md)               |
| API endpoints and Swagger                           | [WORKFLOWS.md](.claude/docs/WORKFLOWS.md)               |
| Go                                                  | [GO.md](.claude/docs/GO.md)                             |
| Tests and concurrency                               | [TESTING.md](.claude/docs/TESTING.md)                   |
| Database and SQLC                                   | [DATABASE.md](.claude/docs/DATABASE.md)                 |
| OAuth2 and authorization                            | [OAUTH2.md](.claude/docs/OAUTH2.md)                     |
| Architecture                                        | [ARCHITECTURE.md](.claude/docs/ARCHITECTURE.md)         |
| Troubleshooting                                     | [TROUBLESHOOTING.md](.claude/docs/TROUBLESHOOTING.md)   |
| Observability                                       | [OBSERVABILITY.md](.claude/docs/OBSERVABILITY.md)       |
| Isolation, ports, and cleanup                       | [DEV_ISOLATION.md](.claude/docs/DEV_ISOLATION.md)       |
| Failure reports                                     | [AGENT_FAILURES.md](.claude/docs/AGENT_FAILURES.md)     |
| PR descriptions                                     | [PR_STYLE_GUIDE.md](.claude/docs/PR_STYLE_GUIDE.md)     |
| Existing docs prose                                 | [docs style guide](docs/.style/style-guide/README.md)   |
| Docs scope and routing                              | [content guidelines](docs/.style/content-guidelines.md) |
| Docs structure and research                         | [DOCS_STYLE_GUIDE.md](.claude/docs/DOCS_STYLE_GUIDE.md) |
| New, moved, or restructured docs                    | [write-docs skill](.claude/skills/write-docs/SKILL.md)  |
| Frontend                                            | [site/AGENTS.md](site/AGENTS.md)                        |

For changes under `site/src/`, also read [FRONTEND_PATTERNS.md](.claude/docs/FRONTEND_PATTERNS.md). When you modify frontend code under `site/`, run the [frontend-deep-review skill](.claude/skills/frontend-deep-review/SKILL.md) and fix every `blocking` and `should-fix` finding before handoff. For chatd work, read [coderd/x/chatd/ARCHITECTURE.md](coderd/x/chatd/ARCHITECTURE.md). When the docs style guide and the content guidelines conflict, the content guidelines govern scope and routing. Automated tooling checks a small subset of the style guide and Vale runs advisory, so read the guide and apply it; a clean `make lint/prose` is not conformance. [What the tooling checks, and what it doesn't](docs/.style/style-guide/README.md#what-the-tooling-checks-and-what-it-doesnt) has the current numbers.

## Workflow

- Inspect the working tree before editing. For an existing PR, check out its branch first.
- Follow existing architecture for routine decisions. For requested architectural work, investigate options, choose a reasonable approach, and explain the tradeoffs while proceeding. Ask before introducing major architectural changes outside the requested scope.
- Answer informational questions directly. Requests to implement, fix, or investigate authorize that work even when phrased as a question.
- Install and use the repository Git hooks. Never bypass them with `--no-verify`. Wait for slow first runs while caches warm.
- Prefer targeted tests and checks while iterating. Run the broader checks required by the affected area before handoff.
- Before you open or update a PR that touches `docs/` or user-facing behavior, run the [doc-check skill](.claude/skills/doc-check/SKILL.md) on your branch in author self-check mode and fix every blocking finding.
- Do not force-push unless explicitly requested.
- Commit and PR titles use `type(scope): message`. A scope must be a real path containing every changed file. Use a broader scope or no scope for cross-cutting changes.
- Name branches so they do not collide with issue-tracker IDs. When a branch references a GitHub issue number, write it as `issue-<number>` (for example, `issue-1234-fix-flake`), not as a bare `<word>-<number>` such as `docs-1234` or a leading number. Connected trackers like Linear auto-link any branch containing a `<key>-<number>` token to the same-numbered issue on the team that owns `<key>`, silently attaching the PR to an unrelated ticket and moving it through that ticket's workflow.

## Essential commands

| Task                  | Command                                                            |
|-----------------------|--------------------------------------------------------------------|
| Setup hooks           | `git config core.hooksPath scripts/githooks`                       |
| Develop               | `./scripts/develop.sh`                                             |
| Build                 | `make build`                                                       |
| Build slim            | `make build-slim`                                                  |
| Build slim CLI        | `go build -tags slim ./cmd/coder`                                  |
| Test                  | `make test`                                                        |
| Test one              | `make test RUN=TestName`                                           |
| Test Go package       | `go test -race -count=1 ./path/to/pkg`                             |
| Race test             | `make test-race`                                                   |
| Lint                  | `make lint`                                                        |
| Check architecture    | `./scripts/check_architecture.sh`                                  |
| Generate              | `make gen`                                                         |
| Format                | `make fmt`                                                         |
| Pre-commit checks     | `make pre-commit`                                                  |
| Pre-push checks       | `make pre-push`                                                    |
| Validate factory pack | `python3 -B docs/factory/_working/validate_pack.py --worktree .`   |

Targeted Go slim builds can pass `-o /tmp/coder-slim` (and `-buildvcs=false` when a linked worktree sits under an ancestor `.git` directory). On macOS, `./scripts/check_architecture.sh` requires GNU `getopt` and GNU `make` 4.0+ on `PATH`. Docs use `pnpm run format-docs` and `pnpm run lint-docs`. Frontend commands live in `site/AGENTS.md`.

## Repository guardrails

- **Database changes:** edit `coderd/database/queries/*.sql`, run `make gen`, update `enterprise/audit/table.go` for audit errors, then run `make gen` again.
- **New resources (ADR-0006):** Every new PostgreSQL table must define `organization_id UUID NOT NULL REFERENCES organizations(id)` (or a foreign-key chain to an org-scoped table) with org-scoped RBAC and routes, unless explicitly classified in `userPersonalTables` or the frozen `deploymentScopedTables` allowlist in `coderd/database/tenancy_scoping_test.go` (amending the deployment allowlist requires an ADR update).
- **OAuth2:** return RFC-compliant errors with `httpapi.WriteOAuth2Error(...)`. Public endpoints that need system access use `dbauthz.AsSystemRestricted`.
- **Chatd:** when a change affects the documented architecture, do not edit the architecture document yourself. Leave TODO items in the affected sections; the human PR author writes the actual updates.
  - When you review a PR, treat changes to that document as the owner's work. TODOs are notes for the author, so flag any that the PR adds to the architecture document.
- **Public API:** add the required Swagger annotations for new public HTTP endpoints.
- **Transactions:** keep `InTx` work on the transaction handle. Prefer explicit database-to-SDK converters.
- **Concurrent tests:** call `t.Parallel()`, use unique identifiers, and do not use `time.Sleep` to mask timing problems.
- **Frontend:** reuse shared UI primitives. Prefer Vitest and `userEvent` tests that assert the non-visual outcome of the interaction (callback, request, state); extend existing coverage instead of adding a new test when equivalent coverage already exists. Use Storybook stories only for visual components that should be covered by the visual regression tool, which Pixel screenshots in CI.
- **GitHub Actions:** set top-level `permissions: {}` and grant only required permissions per job.

## Code and writing style

- Follow the [Uber Go Style Guide](https://github.com/uber-go/guide/blob/master/style.md) for Go code.
- Use language-server navigation when available.
- Name code for what it does, not its implementation or history. Wrap errors with context.
- Document exported symbols with idiomatic Go doc comments or JSDoc.
- Avoid unrelated edits. Preserve comments that explain non-obvious behavior.
- Comments must be concise and substantive. Explain behavior, constraints, or rationale, not the history of the edit.
- Do not use em dashes, en dashes, or spaced double hyphens as punctuation in code, comments, strings, or documentation.
- Ensure files end with a newline.

## Local configuration

Read `AGENTS.local.md` when present. It may be gitignored and is not imported automatically.

## Factory execution

Autonomous tasks follow [constitution.md](docs/factory/04-engineering/constitution.md) and [factory AGENTS.md](docs/factory/06-factory/AGENTS.md):

- **Strict `Owns` containment:** Modify only paths in your task's `Owns` list, `## Completion report` in your assigned `docs/factory/05-plan/tasks/T-####.md`, and optional rows in `docs/factory/05-plan/inbox.md`. Never edit `docs/factory/05-plan/backlog.yaml` from a worker worktree.
- **Test-first execution:** Write failing tests first before fixing defects; refactors run only after upstream characterization tests are complete.
- **No weakened tests:** Never delete, skip (`t.Skip`, `.skip`), `pixel.exclude`, or weaken tests to pass checks.
- **Production build purity:** Never import `"testing"` in non-`_test.go` files, and never link `coderd/rbac` (`no_slim.go`) into `-tags slim` or `cmd/coder` binaries.
- **Branch naming:** Use one isolated worktree per task on `task/t<NNNN>-<slug>` or `issue-<num>-t<NNNN>-<slug>` (no hyphen between `t` and digits, avoiding bare `<key>-<number>` Linear auto-links).
- **Protected files & migrations (ADR-0007):** Never edit historical SQL migrations `000001..000638` or create/modify `.github/workflows/*` without explicit owner authorization. New migrations (`>= 000639`) must run in single-transaction `pgTxnDriver`, and `.down.sql` rollbacks must fail safe without privilege-widening grants (no `ARRAY['*:*']`, `'authenticated'`, `'public'`, `'all'`, or `GRANT ALL`).
