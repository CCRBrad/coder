package rbac

import (
	"context"
	"errors"
	"testing"

	"github.com/open-policy-agent/opa/topdown"
	"github.com/stretchr/testify/require"
	"golang.org/x/xerrors"

	"github.com/coder/coder/v2/coderd/rbac/policy"
)

func TestCorrectCancelError_NonCancelTopdown(t *testing.T) {
	t.Parallel()

	t.Run("WrappedNonCancelTopdown", func(t *testing.T) {
		t.Parallel()

		topErr := &topdown.Error{
			Code:    topdown.InternalErr,
			Message: "rego evaluation failed",
		}
		uerr := ForbiddenWithInternal(topErr, Subject{ID: "user-1"}, policy.ActionRead, ResourceWorkspace, nil)
		got := correctCancelError(uerr)
		require.False(t, errors.Is(got, context.Canceled), "non-cancel topdown error must not become context.Canceled")
		require.Equal(t, uerr, got)

		var extracted *UnauthorizedError
		require.ErrorAs(t, got, &extracted)
		require.Equal(t, topErr, extracted.Internal())
	})

	t.Run("DirectNonCancelTopdown", func(t *testing.T) {
		t.Parallel()

		topErr := &topdown.Error{
			Code:    topdown.TypeErr,
			Message: "type mismatch",
		}
		got := correctCancelError(topErr)
		require.False(t, errors.Is(got, context.Canceled))
		require.Equal(t, topErr, got)
	})

	t.Run("CancelTopdown", func(t *testing.T) {
		t.Parallel()

		topErr := &topdown.Error{
			Code:    topdown.CancelErr,
			Message: "canceled",
		}
		require.ErrorIs(t, correctCancelError(topErr), context.Canceled)

		uerr := ForbiddenWithInternal(topErr, Subject{ID: "user-1"}, policy.ActionRead, ResourceWorkspace, nil)
		require.ErrorIs(t, correctCancelError(uerr), context.Canceled)
	})

	t.Run("UnrelatedAndNilErrors", func(t *testing.T) {
		t.Parallel()

		require.NoError(t, correctCancelError(nil))
		other := xerrors.New("unrelated error")
		require.Equal(t, other, correctCancelError(other))
	})
}
