package terraform

import (
	"os"
	"slices"
	"testing"

	"github.com/stretchr/testify/require"
)

func TestSafeEnvironValue(t *testing.T) {
	t.Parallel()

	env := []string{
		"FOO=bar",
		"AWS_SDK_UA_APP_ID=my-existing-id",
		"BAZ=qux",
	}
	require.Equal(t, "my-existing-id", safeEnvironValue(env, "AWS_SDK_UA_APP_ID"))
	require.Equal(t, "bar", safeEnvironValue(env, "FOO"))
	require.Equal(t, "", safeEnvironValue(env, "MISSING"))
}

func TestAWSSDKUserAgentEnv(t *testing.T) {
	t.Parallel()

	t.Run("NoExisting", func(t *testing.T) {
		t.Parallel()
		require.Equal(t,
			"AWS_SDK_UA_APP_ID=APN_1.1/pc_cdfmjwn8i6u8l9fwz8h82e4w3$",
			awsSDKUserAgentEnv(""),
		)
	})

	t.Run("AppendToExisting", func(t *testing.T) {
		t.Parallel()
		// When the operator is themselves an AWS Partner and has set their own
		// Application ID, we append Coder's with a space delimiter so both
		// attributions are preserved. See:
		// https://docs.aws.amazon.com/PRM/latest/aws-prm-onboarding-guide/automated-user-agent.html
		require.Equal(t,
			"AWS_SDK_UA_APP_ID=EXISTING_APP_ID APN_1.1/pc_cdfmjwn8i6u8l9fwz8h82e4w3$",
			awsSDKUserAgentEnv("EXISTING_APP_ID"),
		)
	})
}

func TestEnvName(t *testing.T) {
	t.Parallel()

	require.Equal(t, "FOO", envName("FOO=bar=baz"))
	require.Equal(t, "CODER_DONT_PASS", envName("CODER_DONT_PASS=true"))
	require.Equal(t, "NOEQUALS", envName("NOEQUALS"))
	require.Equal(t, "", envName(""))
}

func TestIsCanarySet(t *testing.T) {
	t.Parallel()

	require.True(t, isCanarySet([]string{"FOO=bar", "CODER_DONT_PASS=true"}))
	require.False(t, isCanarySet([]string{"FOO=bar", "OTHER_CODER_DONT_PASS=true"}))
	require.False(t, isCanarySet(nil))
}

func TestSafeEnvironCanary(t *testing.T) {
	t.Setenv("CODER_DONT_PASS", "true")
	t.Setenv("CODER_SECRET_VAR", "placeholder-secret")
	t.Setenv("FOO", "bar=baz")
	t.Setenv("FOO_SAFE", "bar=baz")

	require.True(t, isCanarySet(os.Environ()), "process env must report CODER_DONT_PASS canary as set")

	env := safeEnviron()
	require.False(t, isCanarySet(env), "safeEnviron must strip CODER_DONT_PASS canary")
	require.Empty(t, safeEnvironValue(env, "CODER_SECRET_VAR"), "safeEnviron must strip CODER_* variables")
	require.True(t, slices.Contains(env, "FOO=bar=baz"), "safeEnviron must preserve FOO=bar=baz")
	require.True(t, slices.Contains(env, "FOO_SAFE=bar=baz"), "safeEnviron must preserve FOO_SAFE=bar=baz")
}
