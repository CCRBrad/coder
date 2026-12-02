package provisionerkey_test

import (
	"slices"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"

	"github.com/coder/coder/v2/coderd/provisionerkey"
)

func TestCompare(t *testing.T) {
	t.Parallel()

	h1 := provisionerkey.HashSecret("secret-one")
	h2 := provisionerkey.HashSecret("secret-two")

	require.True(t, provisionerkey.Compare(h1, slices.Clone(h1)))
	require.False(t, provisionerkey.Compare(h1, h2))
	require.False(t, provisionerkey.Compare(h1, []byte("short")))
	require.False(t, provisionerkey.Compare(h1, nil))
	require.True(t, provisionerkey.Compare([]byte{}, []byte{}))
}

func TestNewAndValidate(t *testing.T) {
	t.Parallel()

	orgID := uuid.New()
	params, secret, err := provisionerkey.New(orgID, "key-1", nil)
	require.NoError(t, err)
	require.Equal(t, orgID, params.OrganizationID)
	require.Equal(t, "key-1", params.Name)
	require.NotNil(t, params.Tags)

	require.NoError(t, provisionerkey.Validate(secret))
	require.Error(t, provisionerkey.Validate("too-short"))

	require.True(t, provisionerkey.Compare(params.HashedSecret, provisionerkey.HashSecret(secret)))
	require.False(t, provisionerkey.Compare(params.HashedSecret, provisionerkey.HashSecret(secret+"x")))
}
