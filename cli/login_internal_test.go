package cli

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/spf13/pflag"
	"github.com/stretchr/testify/require"

	"github.com/coder/serpent"
)

// TestDeveloperBuckets pins the set of options offered for the
// "Number of developers" prompt. If this test fails, also update the
// matching list in site/src/pages/SetupPage/SetupPageView.tsx
// (numberOfDevelopersOptions) and coordinate with the licensor service owner,
// since the same string is forwarded to v2-licensor.coder.com/trial.
func TestDeveloperBuckets(t *testing.T) {
	t.Parallel()
	require.Equal(t, []string{
		"1 - 50",
		"51 - 100",
		"101 - 200",
		"201 - 500",
		"501 - 1000",
		"1001 - 2500",
		"2500+",
	}, developerBuckets)
}

func TestOpenURL(t *testing.T) {
	t.Parallel()

	newInv := func(t *testing.T, browserEnv string) *serpent.Invocation {
		t.Helper()
		flags := pflag.NewFlagSet("test", pflag.ContinueOnError)
		_ = flags.Bool(varForceTty, true, "")
		_ = flags.Bool(varNoOpen, false, "")
		require.NoError(t, flags.Parse(nil))
		return (&serpent.Invocation{
			Environ: serpent.Environ{
				{Name: "BROWSER", Value: browserEnv},
			},
		}).WithTestParsedFlags(t, flags)
	}

	writeBrowserStub := func(t *testing.T) (scriptPath, outPath string) {
		t.Helper()
		tmpDir := t.TempDir()
		outPath = filepath.Join(tmpDir, "args.txt")
		scriptPath = filepath.Join(tmpDir, "browser.sh")
		script := "#!/bin/sh\nprintf '%s\\n' \"$@\" > " + outPath + "\n"
		//nolint:gosec // executable test stub script
		require.NoError(t, os.WriteFile(scriptPath, []byte(script), 0o700))
		return scriptPath, outPath
	}

	t.Run("ShellMetacharactersNotEvaluated", func(t *testing.T) {
		t.Parallel()
		scriptPath, outPath := writeBrowserStub(t)
		pwnPath := filepath.Join(t.TempDir(), "pwned")
		urlToOpen := "https://coder.example/?a='$(touch " + pwnPath + ")'"

		inv := newInv(t, scriptPath)
		require.NoError(t, openURL(inv, urlToOpen))

		_, statErr := os.Stat(pwnPath)
		require.True(t, os.IsNotExist(statErr), "shell metacharacters in URL must not be evaluated")

		raw, err := os.ReadFile(outPath)
		require.NoError(t, err)
		got := strings.Split(strings.TrimSuffix(string(raw), "\n"), "\n")
		require.Equal(t, []string{urlToOpen}, got)
	})

	t.Run("BrowserWithArgs", func(t *testing.T) {
		t.Parallel()
		scriptPath, outPath := writeBrowserStub(t)
		urlToOpen := "https://coder.example/login"

		inv := newInv(t, scriptPath+" --new-window")
		require.NoError(t, openURL(inv, urlToOpen))

		raw, err := os.ReadFile(outPath)
		require.NoError(t, err)
		got := strings.Split(strings.TrimSuffix(string(raw), "\n"), "\n")
		require.Equal(t, []string{"--new-window", urlToOpen}, got)
	})
}
