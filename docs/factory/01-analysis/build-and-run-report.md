# Sandbox Build & Run Reality Check (A6)
Title: Sandbox Build and Run Reality Check | Pack version: 1 | Generated: 2026-11-20T12:27:45-05:00 | Source: https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d | Status: Final | Related: [repo-census.md](repo-census.md), [cross-cutting.md](cross-cutting.md)

Executed in an isolated detached git worktree (`/tmp/coder-sandbox-a6`), cleaned up immediately after verification. No production services, external credentials, or non-local databases were touched.

| Step | Command | Exit Code | Duration (s) |
|---|---|---:|---:|
| `go-version` | `go version` | `0` | 0.1 |
| `node-version` | `node -v` | `0` | 0.03 |
| `pnpm-version` | `pnpm -v` | `0` | 0.29 |
| `go-build-slim` | `go build -tags slim -o /tmp/coder-sandbox-bin ./cmd/coder` | `0` | 23.78 |
| `go-test-core-pkgs` | `go test -count=1 ./apiversion ./buildinfo ./cryptorand ./coderd/httpapi ./coderd/jwtutils` | `0` | 32.52 |
| `go-vet-core-pkgs` | `go vet ./apiversion ./buildinfo ./cryptorand ./coderd/httpapi ./coderd/jwtutils` | `0` | 7.85 |

## Command Output Summaries
### go-version (exit `0`, 0.1s)
```text
go version go1.26.10 darwin/arm64
```

### node-version (exit `0`, 0.03s)
```text
v24.22.3
```

### pnpm-version (exit `0`, 0.29s)
```text
10.33.2
```

### go-build-slim (exit `0`, 23.78s)
```text
(no output)
```

### go-test-core-pkgs (exit `0`, 32.52s)
```text
ok  	github.com/coder/coder/v2/apiversion	0.080s
ok  	github.com/coder/coder/v2/buildinfo	0.090s
ok  	github.com/coder/coder/v2/cryptorand	0.085s
ok  	github.com/coder/coder/v2/coderd/httpapi	5.405s
ok  	github.com/coder/coder/v2/coderd/jwtutils	5.125s
```

### go-vet-core-pkgs (exit `0`, 7.85s)
```text
(no output)
```

## Unrun / Deferred Sandbox Steps
- Full `make test` and `site/` `pnpm install` + Vitest + Playwright e2e were deferred from this initial A6 pass to avoid large network downloads and multi-hour local execution during Wave 1 census/triage; targeted Go slim build (`go build -tags slim ./cmd/coder`) and core package unit tests (`go test`) verify toolchain health.
