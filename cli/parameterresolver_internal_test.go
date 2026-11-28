package cli

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/coder/coder/v2/codersdk"
	"github.com/coder/serpent"
)

func TestIsValidTemplateParameterOption(t *testing.T) {
	t.Parallel()

	options := []codersdk.TemplateVersionParameterOption{
		{Name: "Vim", Value: "vim"},
		{Name: "Emacs", Value: "emacs"},
		{Name: "VS Code", Value: "vscode"},
	}

	t.Run("SingleSelectValid", func(t *testing.T) {
		t.Parallel()
		bp := codersdk.WorkspaceBuildParameter{Name: "editor", Value: "vim"}
		tvp := codersdk.TemplateVersionParameter{
			Name:    "editor",
			Type:    "string",
			Options: options,
		}
		assert.True(t, isValidTemplateParameterOption(bp, tvp))
	})

	t.Run("SingleSelectInvalid", func(t *testing.T) {
		t.Parallel()
		bp := codersdk.WorkspaceBuildParameter{Name: "editor", Value: "notepad"}
		tvp := codersdk.TemplateVersionParameter{
			Name:    "editor",
			Type:    "string",
			Options: options,
		}
		assert.False(t, isValidTemplateParameterOption(bp, tvp))
	})

	t.Run("MultiSelectAllValid", func(t *testing.T) {
		t.Parallel()
		bp := codersdk.WorkspaceBuildParameter{Name: "editors", Value: `["vim","emacs"]`}
		tvp := codersdk.TemplateVersionParameter{
			Name:    "editors",
			Type:    "list(string)",
			Options: options,
		}
		assert.True(t, isValidTemplateParameterOption(bp, tvp))
	})

	t.Run("MultiSelectOneInvalid", func(t *testing.T) {
		t.Parallel()
		bp := codersdk.WorkspaceBuildParameter{Name: "editors", Value: `["vim","notepad"]`}
		tvp := codersdk.TemplateVersionParameter{
			Name:    "editors",
			Type:    "list(string)",
			Options: options,
		}
		assert.False(t, isValidTemplateParameterOption(bp, tvp))
	})

	t.Run("MultiSelectEmptyArray", func(t *testing.T) {
		t.Parallel()
		bp := codersdk.WorkspaceBuildParameter{Name: "editors", Value: `[]`}
		tvp := codersdk.TemplateVersionParameter{
			Name:    "editors",
			Type:    "list(string)",
			Options: options,
		}
		assert.True(t, isValidTemplateParameterOption(bp, tvp))
	})

	t.Run("MultiSelectInvalidJSON", func(t *testing.T) {
		t.Parallel()
		bp := codersdk.WorkspaceBuildParameter{Name: "editors", Value: `not-json`}
		tvp := codersdk.TemplateVersionParameter{
			Name:    "editors",
			Type:    "list(string)",
			Options: options,
		}
		assert.False(t, isValidTemplateParameterOption(bp, tvp))
	})
}

func TestParameterResolverPrecedence(t *testing.T) {
	t.Parallel()

	tvParams := []codersdk.TemplateVersionParameter{
		{Name: "file_override", Type: "string", Mutable: true},
		{Name: "cli_override", Type: "string", Mutable: true},
		{Name: "kept_from_last", Type: "string", Mutable: true},
		{Name: "preset_override", Type: "string", Mutable: true},
	}

	t.Run("ExplicitFlagsAndFileOverrideLastBuild", func(t *testing.T) {
		t.Parallel()

		pr := new(ParameterResolver).
			WithLastBuildParameters([]codersdk.WorkspaceBuildParameter{
				{Name: "file_override", Value: "from-last"},
				{Name: "cli_override", Value: "from-last"},
				{Name: "kept_from_last", Value: "from-last"},
				{Name: "preset_override", Value: "from-last"},
			}).
			WithRichParametersFile(map[string]string{
				"file_override":   "from-file",
				"cli_override":    "from-file",
				"preset_override": "from-file",
			}).
			WithRichParameters([]codersdk.WorkspaceBuildParameter{
				{Name: "cli_override", Value: "from-cli"},
				{Name: "preset_override", Value: "from-cli"},
			}).
			WithPresetParameters([]codersdk.WorkspaceBuildParameter{
				{Name: "preset_override", Value: "from-preset"},
			})

		want := []codersdk.WorkspaceBuildParameter{
			{Name: "file_override", Value: "from-file"},
			{Name: "cli_override", Value: "from-cli"},
			{Name: "kept_from_last", Value: "from-last"},
			{Name: "preset_override", Value: "from-preset"},
		}

		initial := pr.InitialValues()
		require.ElementsMatch(t, want, initial)

		inv := (&serpent.Command{Use: "test"}).Invoke()
		resolved, err := pr.Resolve(inv, WorkspaceUpdate, tvParams)
		require.NoError(t, err)
		require.ElementsMatch(t, want, resolved)
	})

	t.Run("ImmutableOverrideRejectedEvenWithLastBuild", func(t *testing.T) {
		t.Parallel()

		pr := new(ParameterResolver).
			WithLastBuildParameters([]codersdk.WorkspaceBuildParameter{
				{Name: "immutable_param", Value: "old"},
			}).
			WithRichParameters([]codersdk.WorkspaceBuildParameter{
				{Name: "immutable_param", Value: "new"},
			})

		inv := (&serpent.Command{Use: "test"}).Invoke()
		_, err := pr.Resolve(inv, WorkspaceUpdate, []codersdk.TemplateVersionParameter{
			{Name: "immutable_param", Type: "string", Mutable: false},
		})
		require.ErrorContains(t, err, "immutable and cannot be updated")
	})
}
