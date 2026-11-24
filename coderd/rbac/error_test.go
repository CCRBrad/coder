package rbac_test

import (
	"errors"
	"testing"

	"github.com/open-policy-agent/opa/v1/rego"
	"github.com/stretchr/testify/require"
	"golang.org/x/xerrors"

	"github.com/coder/coder/v2/coderd/rbac"
	"github.com/coder/coder/v2/coderd/rbac/policy"
)

func TestIsUnauthorizedError(t *testing.T) {
	t.Parallel()
	t.Run("NotWrapped", func(t *testing.T) {
		t.Parallel()
		errFunc := func() error {
			return rbac.UnauthorizedError{}
		}

		err := errFunc()
		require.True(t, rbac.IsUnauthorizedError(err))
	})

	t.Run("Wrapped", func(t *testing.T) {
		t.Parallel()
		errFunc := func() error {
			return xerrors.Errorf("test error: %w", rbac.UnauthorizedError{})
		}
		err := errFunc()
		require.True(t, rbac.IsUnauthorizedError(err))
	})
}

func TestUnauthorizedErrorAs_PopulatesTarget(t *testing.T) {
	t.Parallel()

	internalErr := xerrors.New("policy disallows request")
	subject := rbac.Subject{ID: "subject-123"}
	action := policy.ActionRead
	object := rbac.ResourceWorkspace.WithOwner("subject-123")
	output := rego.ResultSet{{Expressions: []*rego.ExpressionValue{{Value: false}}}}
	baseErr := rbac.ForbiddenWithInternal(internalErr, subject, action, object, output)
	wrappedErr := xerrors.Errorf("wrapped: %w", baseErr)

	t.Run("PointerTarget", func(t *testing.T) {
		t.Parallel()

		for _, err := range []error{baseErr, wrappedErr} {
			var v *rbac.UnauthorizedError
			require.True(t, errors.As(err, &v))
			require.NotNil(t, v)
			require.Equal(t, internalErr, v.Internal())
			require.Equal(t, subject, v.Input()["subject"])
			require.Equal(t, action, v.Input()["action"])
			require.Equal(t, object, v.Input()["object"])
			require.Equal(t, output, v.Output())
			require.Equal(t, internalErr, v.Unwrap())
		}
	})

	t.Run("ValueTarget", func(t *testing.T) {
		t.Parallel()

		for _, err := range []error{baseErr, wrappedErr} {
			var v2 rbac.UnauthorizedError
			require.True(t, errors.As(err, &v2))
			require.Equal(t, internalErr, v2.Internal())
			require.Equal(t, subject, v2.Input()["subject"])
			require.Equal(t, action, v2.Input()["action"])
			require.Equal(t, object, v2.Input()["object"])
			require.Equal(t, output, v2.Output())
			require.Equal(t, internalErr, v2.Unwrap())
		}
	})
}
