package database_test

import (
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
	"golang.org/x/xerrors"
)

// userPersonalTables classifies existing tables scoped to an individual user
// identity rather than an organization (ADR-0006 Tier 2).
var userPersonalTables = map[string]struct{}{
	"ai_seat_state":              {},
	"ai_user_daily_spend":        {},
	"api_keys":                   {},
	"boundary_logs":              {},
	"external_auth_links":        {},
	"gitsshkeys":                 {},
	"inbox_notifications":        {},
	"notification_messages":      {},
	"notification_preferences":   {},
	"oauth2_provider_app_codes":  {},
	"oauth2_provider_app_tokens": {},
	"user_ai_provider_keys":      {},
	"user_configs":               {},
	"user_deleted":               {},
	"user_links":                 {},
	"user_secrets":               {},
	"user_status_changes":        {},
	"users":                      {},
	"webpush_subscriptions":      {},
}

// deploymentScopedTables is the frozen ADR-0006 Tier 3 allowlist for
// deployment-wide control-plane, telemetry, and infrastructure tables.
// Growing this allowlist requires an ADR-0006 amendment.
var deploymentScopedTables = map[string]struct{}{
	"ai_gateway_keys":                    {},
	"ai_model_prices":                    {},
	"ai_provider_keys":                   {},
	"ai_providers":                       {},
	"aibridge_model_thoughts":            {},
	"aibridge_token_usages":              {},
	"aibridge_tool_usages":               {},
	"aibridge_user_prompts":              {},
	"boundary_usage_stats":               {},
	"chat_usage_limit_config":            {},
	"crypto_keys":                        {},
	"dbcrypt_keys":                       {},
	"files":                              {},
	"licenses":                           {},
	"notification_report_generator_logs": {},
	"notification_templates":             {},
	"oauth2_provider_app_secrets":        {},
	"oauth2_provider_apps":               {},
	"parameter_values":                   {},
	"replicas":                           {},
	"site_configs":                       {},
	"tailnet_coordinators":               {},
	"tailnet_peers":                      {},
	"tailnet_tunnels":                    {},
	"telemetry_items":                    {},
	"telemetry_locks":                    {},
	"template_usage_stats":               {},
	"template_usage_stats_session_apps":  {},
	"usage_events":                       {},
	"usage_events_daily":                 {},
	"workspace_agent_stats":              {},
	"workspace_proxies":                  {},
}

var (
	createTableRe    = regexp.MustCompile(`(?m)^CREATE (?:UNLOGGED )?TABLE (?:public\.)?(\w+)\s*\(`)
	orgIDColumnRe    = regexp.MustCompile(`(?m)^\s*"?organization_id"?\s+`)
	inlineFKRefRe    = regexp.MustCompile(`REFERENCES\s+(?:public\.)?(\w+)\s*\(`)
	alterTableFKRe   = regexp.MustCompile(`(?m)^ALTER TABLE\s+(?:ONLY\s+)?(?:public\.)?(\w+)\s+ADD CONSTRAINT\s+\S+\s+FOREIGN KEY\s*\([^)]+\)\s*REFERENCES\s+(?:public\.)?(\w+)\s*\(`)
	sqlLineCommentRe = regexp.MustCompile(`(?m)--[^\n]*`)
	sqlBlkCommentRe  = regexp.MustCompile(`(?s)/\*.*?\*/`)

	downWildcardGrantRe = regexp.MustCompile(`(?i)(?:ARRAY\s*\[\s*'\*:\*'\s*\]|'\*:\*')`)
	downScopeWideningRe = regexp.MustCompile(`(?is)\b(?:SET|THEN|DEFAULT)\b[^;]*'(?:authenticated|public|all)'`)
	downGrantAllRe      = regexp.MustCompile(`(?i)\bGRANT\s+ALL\b`)
	downMigrationVerMin = 639
)

type parsedSchema struct {
	tables    []string
	orgScoped map[string]bool
}

func parseSchemaTenancy(schemaSQL string) (parsedSchema, error) {
	matches := createTableRe.FindAllStringSubmatchIndex(schemaSQL, -1)
	if len(matches) == 0 {
		return parsedSchema{}, xerrors.New("no CREATE TABLE statements found in schema")
	}

	tables := make([]string, 0, len(matches))
	hasOrgID := make(map[string]bool, len(matches))
	fkParents := make(map[string][]string, len(matches))

	for _, loc := range matches {
		name := schemaSQL[loc[2]:loc[3]]
		openParen := loc[1] - 1
		closeParen := findMatchingParen(schemaSQL, openParen)
		if closeParen < 0 {
			return parsedSchema{}, xerrors.Errorf("unterminated CREATE TABLE block for %q", name)
		}
		body := schemaSQL[openParen+1 : closeParen]
		tables = append(tables, name)
		if orgIDColumnRe.MatchString(body) {
			hasOrgID[name] = true
		}
		for _, ref := range inlineFKRefRe.FindAllStringSubmatch(body, -1) {
			fkParents[name] = append(fkParents[name], ref[1])
		}
	}

	for _, fk := range alterTableFKRe.FindAllStringSubmatch(schemaSQL, -1) {
		child, parent := fk[1], fk[2]
		fkParents[child] = append(fkParents[child], parent)
	}

	orgScoped := make(map[string]bool, len(tables))
	orgScoped["organizations"] = true
	for name := range hasOrgID {
		orgScoped[name] = true
	}

	changed := true
	for changed {
		changed = false
		for _, table := range tables {
			if orgScoped[table] {
				continue
			}
			for _, parent := range fkParents[table] {
				if orgScoped[parent] {
					orgScoped[table] = true
					changed = true
					break
				}
			}
		}
	}

	sort.Strings(tables)
	return parsedSchema{
		tables:    tables,
		orgScoped: orgScoped,
	}, nil
}

func findMatchingParen(s string, openIdx int) int {
	depth := 0
	inSingleQuote := false
	for i := openIdx; i < len(s); i++ {
		ch := s[i]
		if inSingleQuote {
			if ch == '\'' {
				if i+1 < len(s) && s[i+1] == '\'' {
					i++
					continue
				}
				inSingleQuote = false
			}
			continue
		}
		switch ch {
		case '\'':
			inSingleQuote = true
		case '(':
			depth++
		case ')':
			depth--
			if depth == 0 {
				return i
			}
		}
	}
	return -1
}

func validateSchemaTenancy(schemaSQL string, userPersonal, deploymentScoped map[string]struct{}) error {
	parsed, err := parseSchemaTenancy(schemaSQL)
	if err != nil {
		return err
	}

	var unclassified []string
	for _, table := range parsed.tables {
		if parsed.orgScoped[table] {
			continue
		}
		if _, ok := userPersonal[table]; ok {
			continue
		}
		if _, ok := deploymentScoped[table]; ok {
			continue
		}
		unclassified = append(unclassified, table)
	}

	if len(unclassified) > 0 {
		return xerrors.Errorf("unclassified table(s) missing organization scoping (%s): add `organization_id UUID NOT NULL REFERENCES organizations(id)` "+
			"(or a foreign-key chain to an organization-scoped table), classify in userPersonalTables if user-personal, "+
			"or amend ADR-0006 before adding to deploymentScopedTables", strings.Join(unclassified, ", "))
	}

	return nil
}

func stripSQLComments(sql string) string {
	noBlock := sqlBlkCommentRe.ReplaceAllString(sql, " ")
	return sqlLineCommentRe.ReplaceAllString(noBlock, "")
}

func validateDownMigrationSQL(filename, sql string) error {
	cleaned := stripSQLComments(sql)

	var violations []string
	if downWildcardGrantRe.MatchString(cleaned) {
		violations = append(violations, "wildcard scope literal '*:*'")
	}
	if downScopeWideningRe.MatchString(cleaned) {
		violations = append(violations, "privilege-widening scope/sharing assignment ('authenticated', 'public', or 'all')")
	}
	if downGrantAllRe.MatchString(cleaned) {
		violations = append(violations, "GRANT ALL statement")
	}

	if len(violations) > 0 {
		return xerrors.Errorf("%s violates ADR-0007 non-widening rollback policy (%s): down migrations must fail safe by narrowing or deleting out-of-range rows", filename,
			strings.Join(violations, "; "))
	}
	return nil
}

func TestSchemaTenancyScoping(t *testing.T) {
	t.Parallel()

	t.Run("synthetic_ddl_compliant_and_unallowlisted", func(t *testing.T) {
		t.Parallel()

		compliantDDL := `
CREATE TABLE organizations (
    id uuid NOT NULL
);
CREATE TABLE org_widgets (
    id uuid NOT NULL,
    organization_id uuid NOT NULL REFERENCES organizations(id)
);
CREATE TABLE org_widget_items (
    id uuid NOT NULL,
    widget_id uuid NOT NULL
);
ALTER TABLE ONLY org_widget_items
    ADD CONSTRAINT org_widget_items_widget_id_fkey FOREIGN KEY (widget_id) REFERENCES org_widgets(id);
CREATE UNLOGGED TABLE org_widget_events (
    id uuid NOT NULL,
    widget_id uuid NOT NULL
);
ALTER TABLE ONLY public.org_widget_events
    ADD CONSTRAINT org_widget_events_widget_id_fkey FOREIGN KEY (widget_id) REFERENCES public.org_widgets(id);
`
		require.NoError(t, validateSchemaTenancy(compliantDDL, nil, nil))

		unallowlistedDDL := compliantDDL + `
CREATE TABLE rogue_global_settings (
    id uuid NOT NULL,
    key text NOT NULL
);
`
		err := validateSchemaTenancy(unallowlistedDDL, userPersonalTables, deploymentScopedTables)
		require.Error(t, err)
		require.ErrorContains(t, err, "rogue_global_settings")
		require.ErrorContains(t, err, "organization_id UUID NOT NULL REFERENCES organizations(id)")
	})

	t.Run("synthetic_down_migration_non_widening", func(t *testing.T) {
		t.Parallel()

		forbiddenCases := []struct {
			name string
			sql  string
		}{
			{
				name: "wildcard_allow_list",
				sql:  `UPDATE api_keys SET allow_list = ARRAY['*:*'] WHERE allow_list = ARRAY[]::text[];`,
			},
			{
				name: "authenticated_share_level_case",
				sql:  `ALTER TABLE workspace_apps ALTER COLUMN sharing_level TYPE new_app_sharing_level USING (CASE WHEN share_level = 'organization' THEN 'authenticated'::new_app_sharing_level ELSE share_level::text::new_app_sharing_level END);`,
			},
			{
				name: "all_api_key_scope_default",
				sql:  `ALTER TABLE api_keys ADD COLUMN scope api_key_scope DEFAULT 'all'::api_key_scope NOT NULL;`,
			},
			{
				name: "public_sharing_update",
				sql:  `UPDATE templates SET max_port_sharing_level = 'public';`,
			},
			{
				name: "grant_all",
				sql:  `GRANT ALL PRIVILEGES ON TABLE organizations TO PUBLIC;`,
			},
		}

		for _, tc := range forbiddenCases {
			t.Run(tc.name, func(t *testing.T) {
				t.Parallel()
				err := validateDownMigrationSQL("000639_test.down.sql", tc.sql)
				require.Error(t, err)
			})
		}

		safeSQL := `
-- Comments mentioning ARRAY['*:*'] or 'authenticated' or 'all' must not trigger failures.
/* Block comment mentioning 'public' and GRANT ALL */
DELETE FROM workspace_apps WHERE sharing_level = 'organization';
ALTER TABLE templates ALTER COLUMN max_port_sharing_level SET DEFAULT 'owner'::app_sharing_level;
DROP VIEW IF EXISTS group_members_expanded;
`
		require.NoError(t, validateDownMigrationSQL("000639_safe.down.sql", safeSQL))
	})

	t.Run("dump_sql_all_tables_classified", func(t *testing.T) {
		t.Parallel()

		raw, err := os.ReadFile("dump.sql")
		require.NoError(t, err)

		schemaSQL := string(raw)
		require.NoError(t, validateSchemaTenancy(schemaSQL, userPersonalTables, deploymentScopedTables))

		parsed, err := parseSchemaTenancy(schemaSQL)
		require.NoError(t, err)

		tableSet := make(map[string]bool, len(parsed.tables))
		for _, table := range parsed.tables {
			tableSet[table] = true
		}

		for table := range userPersonalTables {
			require.True(t, tableSet[table], "stale userPersonalTables entry %q not found in dump.sql", table)
			require.False(t, parsed.orgScoped[table], "userPersonalTables entry %q is already organization-scoped", table)
			_, inDeploy := deploymentScopedTables[table]
			require.False(t, inDeploy, "table %q cannot appear in both userPersonalTables and deploymentScopedTables", table)
		}
		for table := range deploymentScopedTables {
			require.True(t, tableSet[table], "stale deploymentScopedTables entry %q not found in dump.sql", table)
			require.False(t, parsed.orgScoped[table], "deploymentScopedTables entry %q is already organization-scoped", table)
		}
	})

	t.Run("migrations_000639_plus_non_widening", func(t *testing.T) {
		t.Parallel()

		entries, err := os.ReadDir("migrations")
		require.NoError(t, err)

		for _, entry := range entries {
			if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".down.sql") {
				continue
			}
			prefix, _, ok := strings.Cut(entry.Name(), "_")
			if !ok {
				continue
			}
			ver, err := strconv.Atoi(prefix)
			if err != nil || ver < downMigrationVerMin {
				continue
			}
			raw, err := os.ReadFile(filepath.Join("migrations", entry.Name()))
			require.NoError(t, err)
			require.NoError(t, validateDownMigrationSQL(entry.Name(), string(raw)),
				"migration %s violates ADR-0007 non-widening rollback policy", entry.Name())
		}
	})
}
