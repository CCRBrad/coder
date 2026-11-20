# Module Dossier: `coderd-schedule`

Pack version: 1 | Source: `https://github.com/coder/coder.git@9839406ff7c97859434761d2a356d7b07183502d` | Module: `coderd-schedule`

## Purpose

The `coderd/schedule` module computes workspace autostart and autostop schedules (`NextAutostart`, `NextAllowedAutostart`, `CalculateAutostop`), defines AGPL and mock store abstractions for template schedule options and user quiet-hours schedules (`TemplateScheduleStore`, `UserQuietHoursScheduleStore`), and provides a `robfig/cron/v3` wrapper (`coderd/schedule/cron`) enforcing UTC defaults and weekly/daily/time-range cron semantics [E: coderd/schedule/autostart.go:16-52 · NextAllowedAutostart; coderd/schedule/autostop.go:106-252 · CalculateAutostop; coderd/schedule/cron/cron.go:40-197 · Schedule].

## Public interface

- Autostart (`autostart.go`):
  - `var ErrNoAllowedAutostart`, `func NextAutostart(at time.Time, wsSchedule string, templateSchedule TemplateScheduleOptions) (time.Time, bool)`, `func NextAllowedAutostart(at time.Time, wsSchedule string, templateSchedule TemplateScheduleOptions) (time.Time, error)` [E: coderd/schedule/autostart.go:11-52 · NextAllowedAutostart].
- Autostop & multi-week epoch helpers (`autostop.go`):
  - `type CalculateAutostopParams struct`, `type AutostopTime struct`, `func CalculateAutostop(ctx context.Context, params CalculateAutostopParams) (AutostopTime, error)` [E: coderd/schedule/autostop.go:43-252 · CalculateAutostop].
  - `func WeeksSinceEpoch(now time.Time) (int64, error)`, `func GetMondayOfWeek(loc *time.Location, n int64) (time.Time, error)`, `func GetNextApplicableMondayOfNWeeks(now time.Time, n int64) (time.Time, error)` [E: coderd/schedule/autostop.go:297-393 · GetNextApplicableMondayOfNWeeks].
- Template & user schedule stores (`template.go`, `user.go`, `mock.go`):
  - `const MaxTemplateAutostopRequirementWeeks = 16`, `var DaysOfWeek`, `func TemplateAutostopRequirementEpoch(loc *time.Location) time.Time` [E: coderd/schedule/template.go:15-36 · TemplateAutostopRequirementEpoch].
  - `type TemplateAutostartRequirement struct`, `type TemplateAutostopRequirement struct`, `func VerifyTemplateAutostopRequirement(days uint8, weeks int64) error`, `func VerifyTemplateAutostartRequirement(days uint8) error` [E: coderd/schedule/template.go:38-117 · VerifyTemplateAutostopRequirement].
  - `type TemplateScheduleOptions struct`, `type TemplateScheduleStore interface`, `func NewAGPLTemplateScheduleStore() TemplateScheduleStore` [E: coderd/schedule/template.go:119-171 · NewAGPLTemplateScheduleStore].
  - `var ErrUserCannotSetQuietHoursSchedule`, `type UserQuietHoursScheduleOptions struct`, `type UserQuietHoursScheduleStore interface`, `func NewAGPLUserQuietHoursScheduleStore() UserQuietHoursScheduleStore` [E: coderd/schedule/user.go:13-54 · NewAGPLUserQuietHoursScheduleStore].
  - `type MockTemplateScheduleStore struct`, `type MockUserQuietHoursScheduleStore struct` [E: coderd/schedule/mock.go:11-55 · MockTemplateScheduleStore].
- Cron subpackage (`cron/cron.go`):
  - `func Weekly(raw string) (*Schedule, error)`, `func Daily(raw string) (*Schedule, error)`, `func TimeRange(raw string) (*Schedule, error)` [E: coderd/schedule/cron/cron.go:40-95 · Weekly].
  - `type Schedule struct` with `String`, `Humanize`, `Location`, `Cron`, `Next`, `IsWithinRange`, `Min`, `TimeParsed`, `Time`, `DaysOfWeek` [E: coderd/schedule/cron/cron.go:135-274 · Schedule].

## Internal structure and key flows

1. **Autostart calculation (`NextAutostart` / `NextAllowedAutostart`)**:
   - Parses `wsSchedule` with `cron.Weekly`, advances to `sched.Next(at).Truncate(time.Minute)` in `sched.Location()`, and checks `templateSchedule.AutostartRequirement.DaysMap()[zonedTransition.Weekday()]` [E: coderd/schedule/autostart.go:16-34 · NextAutostart].
   - `NextAllowedAutostart` iterates `NextAutostart` while `next.Sub(at) < 7*24*time.Hour`, returning `ErrNoAllowedAutostart` if no allowed day matches within 7 days [E: coderd/schedule/autostart.go:38-52 · NextAllowedAutostart].
2. **Autostop & max deadline calculation (`CalculateAutostop`)**:
   - Fetches `TemplateScheduleOptions` from `TemplateScheduleStore`, computes TTL via `workspaceTTL` (using `DefaultTTL` when `UserAutostopEnabled` is false, else `Workspace.Ttl`), and sets `Deadline = buildCompletedAt.Add(ttl)` [E: coderd/schedule/autostop.go:121-130 · CalculateAutostop; coderd/schedule/autostop.go:258-272 · workspaceTTL].
   - If `WorkspaceAutostart != ""` and `Deadline` crosses `NextAutostart` (when allowed), extends `Deadline` to `nextAutostart.Add(ttl)` [E: coderd/schedule/autostop.go:130-145 · CalculateAutostop].
   - If `AutostopRequirement.DaysOfWeek != 0` and `UserQuietHoursScheduleStore.Get` returns a non-nil `Schedule`, converts `buildCompletedAt` into the quiet-hours location, adds `autostopRequirementLeeway` (`2h`), aligns to `GetNextApplicableMondayOfNWeeks` when `Weeks > 1`, checks whether today's quiet hours are within `2h` using `autostopRequirementBuffer` (`-15m`), walks up to 7 days for a matching requirement weekday, and computes `MaxDeadline = Schedule.Next(checkTime)` [E: coderd/schedule/autostop.go:149-237 · CalculateAutostop].
   - Clamps `Deadline` to `MaxDeadline` if `MaxDeadline` is sooner (or `Deadline` is zero) and rejects results earlier than `buildCompletedAt` [E: coderd/schedule/autostop.go:241-251 · CalculateAutostop].
3. **DST-safe week arithmetic (`WeeksSinceEpoch`, `GetMondayOfWeek`)**:
   - Counts calendar days via `YearDay()` from `2023-01-02 00:00:00` in the target `*time.Location` divided by `7` so DST hour shifts never skew week boundaries [E: coderd/schedule/autostop.go:297-355 · WeeksSinceEpoch; coderd/schedule/template.go:17-22 · TemplateAutostopRequirementEpoch].
4. **AGPL stores (`template.go`, `user.go`)**:
   - `agplTemplateScheduleStore.Get` forces `UserAutostartEnabled: true`, `UserAutostopEnabled: true`, `AutostartRequirement` all 7 days, and zeros enterprise fields (`AutostopRequirement`, `FailureTTL`, `TimeTilDormant`, `TimeTilDormantAutoDelete`), while `Set` updates only `DefaultTTL`, `ActivityBump`, and `TimeTilAutostopNotify` in a DB transaction while preserving enterprise columns [E: coderd/schedule/template.go:173-254 · agplTemplateScheduleStore.Set].
   - `agplUserQuietHoursScheduleStore.Get` returns a nil `Schedule` (`UserCanSet: false`); `Set` returns `ErrUserCannotSetQuietHoursSchedule` [E: coderd/schedule/user.go:56-67 · agplUserQuietHoursScheduleStore.Get].
5. **Cron parsing (`cron/cron.go`)**:
   - Validates field constraints (`Weekly`: DOM/Month `*`; `Daily`: DOM/Month/DOW `*`; `TimeRange`: Minute `*`), prepends `CRON_TZ=UTC` when omitted, rejects `time.Local`, and evaluates `IsWithinRange` by checking `s.Next(t.Truncate(time.Minute).Add(-time.Second)).Equal(t.Truncate(time.Minute))` [E: coderd/schedule/cron/cron.go:97-197 · parse].

## Dependencies

- Internal:
  - `github.com/coder/coder/v2/coderd/database`, `coderd/database/dbtime`, `coderd/tracing` [E: coderd/schedule/autostop.go:11-12 · CalculateAutostop; coderd/schedule/template.go:10-12 · agplTemplateScheduleStore.Set].
  - `coderd/database/{dbgen,dbtestutil}`, `testutil` in tests [E: coderd/schedule/autostop_test.go:14-20 · TestCalculateAutoStop].
- External:
  - `github.com/robfig/cron/v3`, `github.com/google/uuid`, `go.opentelemetry.io/otel/{attribute,trace}`, `golang.org/x/xerrors` [E: coderd/schedule/autostop.go:7-9 · CalculateAutostop; coderd/schedule/cron/cron.go:11-12 · Weekly].
  - `github.com/stretchr/testify/{assert,require}` in tests [E: coderd/schedule/autostart_test.go:7 · TestNextAllowedAutostart; coderd/schedule/autostop_test.go:11-12 · TestCalculateAutoStop].

## Data

- `TemplateAutostartRequirement.DaysOfWeek` and `TemplateAutostopRequirement.DaysOfWeek` use a `uint8` bitmask ordered Monday (`bit 0`) through Sunday (`bit 6`) with `bit 7` forbidden [E: coderd/schedule/template.go:28-117 · DaysOfWeek].
- Persists and reads `templates` schedule columns (`default_ttl`, `activity_bump`, `time_til_autostop_notify`, etc.) via `database.Store` [E: coderd/schedule/template.go:177-246 · agplTemplateScheduleStore.Set].

## Configuration

- `autostopRequirementLeeway = 2 * time.Hour`, `autostopRequirementBuffer = -15 * time.Minute`, `MaxTemplateAutostopRequirementWeeks = 16`, epoch `2023-01-02` [E: coderd/schedule/autostop.go:23-40 · autostopRequirementLeeway; coderd/schedule/template.go:15-22 · MaxTemplateAutostopRequirementWeeks].
- Cron specifications default to `CRON_TZ=UTC` and reject `CRON_TZ=Local` [E: coderd/schedule/cron/cron.go:97-116 · parse].

## Side effects

- `agplTemplateScheduleStore.Set` writes `templates` schedule columns in a DB transaction when TTL/bump/notify settings change [E: coderd/schedule/template.go:208-254 · agplTemplateScheduleStore.Set].
- `CalculateAutostop` and `agplTemplateScheduleStore` emit OpenTelemetry spans via `tracing.StartSpan` [E: coderd/schedule/autostop.go:107-111 · CalculateAutostop; coderd/schedule/template.go:174-175 · agplTemplateScheduleStore.Get].

## Error handling and resilience

- `CalculateAutostop` wraps store errors, rejects timestamps before `2023-01-02`, guards against `7`-day loop wraparound and zero `MaxDeadline`, and returns an error if computed deadlines precede `buildCompletedAt` [E: coderd/schedule/autostop.go:121-250 · CalculateAutostop].
- `VerifyTemplateAutostopRequirement` and `VerifyTemplateAutostartRequirement` reject bit 7 (`0b10000000`) and out-of-range week counts (`< 1` or `> 16`) [E: coderd/schedule/template.go:88-117 · VerifyTemplateAutostopRequirement].

## Tests

- `autostart_test.go`: `TestNextAllowedAutostart/WhenScheduleOutOfSync` [E: coderd/schedule/autostart_test.go:12-41 · TestNextAllowedAutostart].
- `autostop_test.go`: `TestCalculateAutoStop` (22 cases covering TTLs, autostop requirements, fortnightly/triweekly epochs, DST in/out transitions, autostart borders) and `TestFindWeek` (100-year Monday/Sunday verification across 10 timezones) [E: coderd/schedule/autostop_test.go:23-684 · TestCalculateAutoStop].
- `cron/cron_test.go`: `Test_Weekly` (12 cases) and `TestIsWithinRange` (13 cases) [E: coderd/schedule/cron/cron_test.go:12-269 · Test_Weekly].

## Features implemented here

- Workspace autostart day-of-week gating, idle TTL & compliance `MaxDeadline` scheduling across DST and multi-week cadences, AGPL template/quiet-hours stores, and timezone-aware cron parsing/range evaluation [E: coderd/schedule/autostop.go:106-252 · CalculateAutostop; coderd/schedule/cron/cron.go:40-197 · Schedule].

## Markers

- `// XXX: there isn't any nice way for robfig/cron to serialize` [E: coderd/schedule/cron/cron.go:137 · Schedule].
- `// #nosec G115 - Safe conversion, i ranges from 0-6 for days of the week` [E: coderd/schedule/template.go:80 · daysMap].
- `//nolint:staticcheck` (2 occurrences) on unreachable `days > 0b11111111` checks [E: coderd/schedule/template.go:92-95 · VerifyTemplateAutostopRequirement; coderd/schedule/template.go:111-114 · VerifyTemplateAutostartRequirement].

## Findings

1. **Infinite loop in `NextAllowedAutostart` on invalid cron spec**: When `cron.Weekly(wsSchedule)` fails, `NextAutostart` returns `(time.Time{}, false)`; `NextAllowedAutostart` assigns that zero time to `next`, so `next.Sub(at)` is negative (`< 7*24*time.Hour`) on every iteration and loops forever [E: coderd/schedule/autostart.go:16-20 · NextAutostart; coderd/schedule/autostart.go:38-51 · NextAllowedAutostart].
2. **Cron spec validation mishandles `>= 7` fields or 6 fields without `CRON_TZ=`**: `validateWeeklySpec`, `validateDailySpec`, and `validateTimeRangeSpec` only slice `parts = parts[1:]` when `len(parts) == 6`, so 6 non-TZ fields drop field 0 before validation and `>= 7` fields check shifted indices; also `Schedule.TimeParsed`, `Schedule.Time`, and `Schedule.DaysOfWeek` index `strings.Fields(s.cronStr)` assuming 5 fields and `DaysOfWeek` replaces only the first occurrence of each weekday digit (`strings.Replace(..., 1)`) [E: coderd/schedule/cron/cron.go:232-321 · Schedule.DaysOfWeek].
3. **Untested public surfaces in `coderd/schedule` and `cron`**: `agplTemplateScheduleStore`, `agplUserQuietHoursScheduleStore`, `MockTemplateScheduleStore`, `MockUserQuietHoursScheduleStore`, `VerifyTemplateAutostopRequirement`, `VerifyTemplateAutostartRequirement`, `cron.Daily`, `cron.TimeRange`, `Schedule.Humanize`, and `Schedule.TimeParsed` have no unit tests in this module [E: coderd/schedule/template.go:88-254 · agplTemplateScheduleStore; coderd/schedule/user.go:52-67 · agplUserQuietHoursScheduleStore; coderd/schedule/cron/cron.go:66-163 · Daily].
4. **Dead `days > 0b11111111` checks on `uint8`**: Both `VerifyTemplateAutostopRequirement` and `VerifyTemplateAutostartRequirement` check `days > 0b11111111` on a `uint8` parameter, suppressed with `//nolint:staticcheck` [E: coderd/schedule/template.go:92-95 · VerifyTemplateAutostopRequirement; coderd/schedule/template.go:111-114 · VerifyTemplateAutostartRequirement].
5. **`TestCalculateAutoStop` DB setup sets `AllowUserAutostart` from `templateAllowAutostop`**: The DB seed sets `AllowUserAutostart: c.templateAllowAutostop` (missing `AllowUserAutostop`), though the test substitutes `MockTemplateScheduleStore` so the DB columns are not read [E: coderd/schedule/autostop_test.go:537-543 · TestCalculateAutoStop].

## Doc discrepancies

- `cron.go` comments show invalid 3-field example `cron.Weekly("59 23 *")` and call `cron.Weekly` inside `Daily`'s example [E: coderd/schedule/cron/cron.go:33-65 · Weekly].
- `autostop.go` comment on `CalculateAutostopParams.WorkspaceAutostart` references `autobuild.NextAutostart` instead of `schedule.NextAutostart`, and comments on lines 167 and 183 say `1h` (`<1h`, `within an hour`) while `autostopRequirementLeeway` is `2 * time.Hour` [E: coderd/schedule/autostop.go:23 · autostopRequirementLeeway; coderd/schedule/autostop.go:49-51 · CalculateAutostopParams; coderd/schedule/autostop.go:166-186 · CalculateAutostop].
- `user.go` doc comment on `UserQuietHoursScheduleStore.Set` states unentitled deployments "will do nothing and return a nil schedule", whereas `agplUserQuietHoursScheduleStore.Set` returns `ErrUserCannotSetQuietHoursSchedule` [E: coderd/schedule/user.go:43-45 · UserQuietHoursScheduleStore; coderd/schedule/user.go:65-67 · agplUserQuietHoursScheduleStore.Set].

## Completeness

- Total files in module: `9` (`9` `FULL`, `0` `STRUCTURED`, `0` `CATALOG`).
- Files read completely (`lines_read == lines`): `9 / 9` (`2,150 / 2,150` lines).

## File by file

| Path | Category | Policy | Lines | Lines Read | Notes |
|---|---|---|---:|---:|---|
| `coderd/schedule/autostart.go` | SOURCE | FULL | 52 | 52 | `NextAutostart`, `NextAllowedAutostart`, `ErrNoAllowedAutostart` |
| `coderd/schedule/autostart_test.go` | TEST | FULL | 41 | 41 | `TestNextAllowedAutostart` |
| `coderd/schedule/autostop.go` | SOURCE | FULL | 393 | 393 | `CalculateAutostop`, DST-safe `WeeksSinceEpoch`, `GetMondayOfWeek` |
| `coderd/schedule/autostop_test.go` | TEST | FULL | 684 | 684 | `TestCalculateAutoStop`, `TestFindWeek` |
| `coderd/schedule/cron/cron.go` | SOURCE | FULL | 321 | 321 | `Weekly`, `Daily`, `TimeRange`, `Schedule` wrapper |
| `coderd/schedule/cron/cron_test.go` | TEST | FULL | 283 | 283 | `Test_Weekly`, `TestIsWithinRange` |
| `coderd/schedule/mock.go` | SOURCE | FULL | 55 | 55 | `MockTemplateScheduleStore`, `MockUserQuietHoursScheduleStore` |
| `coderd/schedule/template.go` | SOURCE | FULL | 254 | 254 | Bitmask validation, `TemplateScheduleStore`, AGPL store |
| `coderd/schedule/user.go` | SOURCE | FULL | 67 | 67 | `UserQuietHoursScheduleStore`, AGPL store |
