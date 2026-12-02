package sqltypes_test

import (
	"testing"

	"github.com/open-policy-agent/opa/ast"
	"github.com/stretchr/testify/require"

	"github.com/coder/coder/v2/coderd/rbac/regosql/sqltypes"
)

func TestMembership(t *testing.T) {
	t.Parallel()

	uuidCol, ok := sqltypes.UUIDVarMatcher("col", []string{"input", "object", "org_owner"}).
		ConvertVariable(ast.MustParseRef("input.object.org_owner"))
	require.True(t, ok)

	testCases := []struct {
		Name           string
		Membership     sqltypes.Node
		ExpectedSQL    string
		ExpectedErrors int
	}{
		{
			Name: "StringArray",
			Membership: sqltypes.MemberOf(
				sqltypes.String("foo"),
				must(sqltypes.Array("",
					sqltypes.String("bar"),
					sqltypes.String("buzz"),
				)),
			),
			ExpectedSQL: "'foo' = ANY(ARRAY ['bar','buzz'])",
		},
		{
			Name: "StringSingleQuoteEscaping",
			Membership: sqltypes.MemberOf(
				sqltypes.String("o'reilly"),
				must(sqltypes.Array("",
					sqltypes.String("a'b"),
					sqltypes.String("c''d"),
				)),
			),
			ExpectedSQL: "'o''reilly' = ANY(ARRAY ['a''b','c''''d'])",
		},
		{
			Name: "UUIDEmptyOnly",
			Membership: sqltypes.MemberOf(
				uuidCol,
				must(sqltypes.Array("",
					sqltypes.String(""),
				)),
			),
			ExpectedSQL: "col IS NULL",
		},
		{
			Name: "UUIDEmptyMixedWithValid",
			Membership: sqltypes.MemberOf(
				uuidCol,
				must(sqltypes.Array("",
					sqltypes.String(""),
					sqltypes.String("8c0b9bdc-a013-4b14-a49b-5747bc335708"),
				)),
			),
			ExpectedSQL: "(col IS NULL OR col = ANY(ARRAY ['8c0b9bdc-a013-4b14-a49b-5747bc335708'::uuid]))",
		},
		{
			Name: "NumberArray",
			Membership: sqltypes.MemberOf(
				sqltypes.Number("", "5"),
				must(sqltypes.Array("",
					sqltypes.Number("", "2"),
					sqltypes.Number("", "5"),
				)),
			),
			ExpectedSQL: "5 = ANY(ARRAY [2,5])",
		},
		{
			Name: "BoolArray",
			Membership: sqltypes.MemberOf(
				sqltypes.Bool(true),
				must(sqltypes.Array("",
					sqltypes.Bool(false),
					sqltypes.Bool(true),
				)),
			),
			ExpectedSQL: "true = ANY(ARRAY [false,true])",
		},
		{
			Name: "EmptyArray",
			Membership: sqltypes.MemberOf(
				sqltypes.Bool(true),
				must(sqltypes.Array("")),
			),
			ExpectedSQL: "false",
		},
		{
			Name: "AlwaysFalseMember",
			Membership: sqltypes.MemberOf(
				sqltypes.AlwaysFalseNode(sqltypes.Bool(true)),
				must(sqltypes.Array("",
					sqltypes.Bool(false),
					sqltypes.Bool(true),
				)),
			),
			ExpectedSQL: "false",
		},
		{
			Name: "AlwaysFalseArray",
			Membership: sqltypes.MemberOf(
				sqltypes.Bool(true),
				sqltypes.AlwaysFalseNode(must(sqltypes.Array("",
					sqltypes.Bool(false),
					sqltypes.Bool(true),
				))),
			),
			ExpectedSQL: "false",
		},

		// Errors
		{
			Name: "Unsupported",
			Membership: sqltypes.MemberOf(
				sqltypes.Bool(true),
				sqltypes.Bool(true),
			),
			ExpectedErrors: 1,
		},
		{
			Name: "UUIDMalformed",
			Membership: sqltypes.MemberOf(
				uuidCol,
				must(sqltypes.Array("",
					sqltypes.String("not-a-uuid"),
				)),
			),
			ExpectedErrors: 1,
		},
		{
			Name: "UUIDMalformedWithEmpty",
			Membership: sqltypes.MemberOf(
				uuidCol,
				must(sqltypes.Array("",
					sqltypes.String(""),
					sqltypes.String("'; DROP TABLE users;"),
				)),
			),
			ExpectedErrors: 1,
		},
	}

	for _, tc := range testCases {
		t.Run(tc.Name, func(t *testing.T) {
			t.Parallel()

			gen := sqltypes.NewSQLGenerator()
			found := tc.Membership.SQLString(gen)
			if tc.ExpectedErrors > 0 {
				require.Equal(t, tc.ExpectedErrors, len(gen.Errors()), "expected some errors")
			} else {
				require.Equal(t, tc.ExpectedSQL, found, "expected sql")
				require.Empty(t, gen.Errors(), "expected no errors")
			}
		})
	}
}

func TestUUIDEqualityValidation(t *testing.T) {
	t.Parallel()

	uuidCol, ok := sqltypes.UUIDVarMatcher("col", []string{"input", "object", "org_owner"}).
		ConvertVariable(ast.MustParseRef("input.object.org_owner"))
	require.True(t, ok)

	t.Run("MalformedUUIDRecordsError", func(t *testing.T) {
		t.Parallel()

		gen := sqltypes.NewSQLGenerator()
		sqlStr := sqltypes.Equality(false, uuidCol, sqltypes.String("'; DROP TABLE users;")).SQLString(gen)
		require.Len(t, gen.Errors(), 1)
		require.NotContains(t, sqlStr, "DROP TABLE")
	})

	t.Run("ValidUUIDSucceeds", func(t *testing.T) {
		t.Parallel()

		gen := sqltypes.NewSQLGenerator()
		sqlStr := sqltypes.Equality(false, uuidCol, sqltypes.String("8c0b9bdc-a013-4b14-a49b-5747bc335708")).SQLString(gen)
		require.Empty(t, gen.Errors())
		require.Equal(t, "col = '8c0b9bdc-a013-4b14-a49b-5747bc335708'::uuid", sqlStr)
	})
}

func must[V any](v V, err error) V {
	if err != nil {
		panic(err)
	}
	return v
}
