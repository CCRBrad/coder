package chatd

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"
	"golang.org/x/xerrors"

	"cdr.dev/slog/v3/sloggers/slogtest"
	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/dbgen"
	coderdpubsub "github.com/coder/coder/v2/coderd/pubsub"
	"github.com/coder/coder/v2/coderd/x/chatd/chatprovider"
	"github.com/coder/coder/v2/coderd/x/chatd/chatstate"
	"github.com/coder/coder/v2/codersdk"
	"github.com/coder/coder/v2/testutil"
)

func TestUpdateChat(t *testing.T) {
	t.Parallel()

	setup := func(t *testing.T) (*workerTestFixture, database.Chat, *recordingPubsub, *Server) {
		fixture := newWorkerTestFixture(t)
		chat := dbgen.Chat(t, fixture.db, database.Chat{
			OrganizationID:    fixture.org.ID,
			OwnerID:           fixture.user.ID,
			LastModelConfigID: fixture.model.ID,
		})
		recorder := newRecordingPubsub(fixture.pubsub)
		return fixture, chat, recorder, &Server{db: fixture.db, pubsub: recorder, logger: slogtest.Make(t, nil)}
	}
	requestCompaction := func(tx *chatstate.Tx, _ database.Store, _ *database.Chat) error {
		_, err := tx.RequestCompaction(chatstate.RequestCompactionInput{})
		return err
	}

	t.Run("ReloadsAndPublishesAfterStateUpdate", func(t *testing.T) {
		t.Parallel()
		ctx := testutil.Context(t, testutil.WaitLong)
		fixture, chat, recorder, server := setup(t)

		updated, err := server.updateChat(ctx, chat.ID, "test", requestCompaction)
		require.NoError(t, err)
		stored, err := fixture.db.GetChatByID(ctx, chat.ID)
		require.NoError(t, err)
		require.Equal(t, stored, updated)
		require.Greater(t, updated.SnapshotVersion, chat.SnapshotVersion)
		require.Equal(t, database.ChatStatusRunning, updated.Status)

		events := recorder.watchEvents(t)
		require.Len(t, events, 1)
		require.Equal(t, codersdk.ChatWatchEventKindStatusChange, events[0].Kind)
		require.Equal(t, codersdk.ChatStatus(updated.Status), events[0].Chat.Status)
		// The watch event follows the state update the transaction published.
		recorder.mu.Lock()
		defer recorder.mu.Unlock()
		stateIndex, watchIndex := -1, -1
		for i, event := range recorder.events {
			switch event.channel {
			case coderdpubsub.ChatStateUpdateChannel(chat.ID):
				stateIndex = i
			case coderdpubsub.ChatWatchEventChannel(chat.OwnerID):
				watchIndex = i
			}
		}
		require.NotEqual(t, -1, stateIndex)
		require.Greater(t, watchIndex, stateIndex)
	})

	t.Run("TransitionRowSkipsReload", func(t *testing.T) {
		t.Parallel()
		ctx := testutil.Context(t, testutil.WaitLong)
		_, chat, recorder, server := setup(t)
		sentinel := database.Chat{ID: chat.ID, OwnerID: chat.OwnerID, Title: "from transition"}

		updated, err := server.updateChat(ctx, chat.ID, "test", func(tx *chatstate.Tx, store database.Store, updated *database.Chat) error {
			*updated = sentinel
			return requestCompaction(tx, store, nil)
		})
		require.NoError(t, err)
		require.Equal(t, sentinel, updated)
		events := recorder.watchEvents(t)
		require.Len(t, events, 1)
		require.Equal(t, sentinel.Title, events[0].Chat.Title)
	})

	t.Run("FailureRollsBackAndPublishesNothing", func(t *testing.T) {
		t.Parallel()
		ctx := testutil.Context(t, testutil.WaitLong)
		fixture, chat, recorder, server := setup(t)
		wantErr := xerrors.New("transition failed")

		_, err := server.updateChat(ctx, chat.ID, "test", func(*chatstate.Tx, database.Store, *database.Chat) error {
			return wantErr
		})
		require.ErrorIs(t, err, wantErr)
		stored, err := fixture.db.GetChatByID(ctx, chat.ID)
		require.NoError(t, err)
		require.Equal(t, chat.SnapshotVersion, stored.SnapshotVersion)
		require.Empty(t, recorder.watchEvents(t))
	})
}

func TestSubmitToolResults_ModelConfigValidation(t *testing.T) {
	t.Parallel()

	fixture := newWorkerTestFixture(t)
	server := newInternalTestServer(t, fixture.db, fixture.pubsub, chatprovider.ProviderAPIKeys{})

	enabledProvider := dbgen.AIProvider(t, fixture.db, database.AIProvider{}, func(p *database.InsertAIProviderParams) {
		p.Enabled = true
	})
	otherOrg := dbgen.Organization(t, fixture.db, database.Organization{})
	foreignModel := dbgen.ChatModelConfig(t, fixture.db, database.ChatModelConfig{
		OrganizationID: otherOrg.ID,
		AIProviderID:   uuid.NullUUID{UUID: enabledProvider.ID, Valid: true},
	})
	disabledModel := dbgen.ChatModelConfig(t, fixture.db, database.ChatModelConfig{
		OrganizationID: fixture.org.ID,
		AIProviderID:   uuid.NullUUID{UUID: enabledProvider.ID, Valid: true},
	}, func(p *database.InsertChatModelConfigParams) {
		p.Enabled = false
	})
	disabledProvider := dbgen.AIProvider(t, fixture.db, database.AIProvider{}, func(p *database.InsertAIProviderParams) {
		p.Enabled = false
	})
	disabledProviderModel := dbgen.ChatModelConfig(t, fixture.db, database.ChatModelConfig{
		OrganizationID: fixture.org.ID,
		AIProviderID:   uuid.NullUUID{UUID: disabledProvider.ID, Valid: true},
	})

	for _, tc := range []struct {
		name          string
		modelConfigID uuid.UUID
	}{
		{name: "ForeignOrgModelConfig", modelConfigID: foreignModel.ID},
		{name: "DisabledModelConfig", modelConfigID: disabledModel.ID},
		{name: "DisabledProviderModelConfig", modelConfigID: disabledProviderModel.ID},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			ctx := testutil.Context(t, testutil.WaitLong)
			chat := fixture.createRequiresActionChat(t)
			msgs, err := fixture.db.GetChatMessagesByChatID(ctx, database.GetChatMessagesByChatIDParams{ChatID: chat.ID})
			require.NoError(t, err)
			_, pending, _, err := unresolvedToolCallsFromHistory(msgs, dynamicToolNamesFromChat(chat))
			require.NoError(t, err)
			require.Len(t, pending, 1)

			err = server.SubmitToolResults(ctx, SubmitToolResultsOptions{
				ChatID:        chat.ID,
				UserID:        fixture.user.ID,
				ModelConfigID: tc.modelConfigID,
				Results: []codersdk.ToolResult{{
					ToolCallID: pending[0].ToolCallID,
					Output:     json.RawMessage(`"ok"`),
				}},
			})
			require.ErrorIs(t, err, ErrInvalidModelConfigID)

			stored, getErr := fixture.db.GetChatByID(ctx, chat.ID)
			require.NoError(t, getErr)
			require.Equal(t, database.ChatStatusRequiresAction, stored.Status)
		})
	}
}

func TestEditQueuedMessage_PreservesOverridesWhenContentEmpty(t *testing.T) {
	t.Parallel()

	ctx := testutil.Context(t, testutil.WaitLong)
	fixture := newWorkerTestFixture(t)
	chat := fixture.createRunningChat(t)
	server := newInternalTestServer(t, fixture.db, fixture.pubsub, chatprovider.ProviderAPIKeys{})

	enabledProvider := dbgen.AIProvider(t, fixture.db, database.AIProvider{}, func(p *database.InsertAIProviderParams) {
		p.Enabled = true
	})
	model1 := dbgen.ChatModelConfig(t, fixture.db, database.ChatModelConfig{
		OrganizationID: fixture.org.ID,
		AIProviderID:   uuid.NullUUID{UUID: enabledProvider.ID, Valid: true},
	})
	model2 := dbgen.ChatModelConfig(t, fixture.db, database.ChatModelConfig{
		OrganizationID: fixture.org.ID,
		AIProviderID:   uuid.NullUUID{UUID: enabledProvider.ID, Valid: true},
	})
	otherOrg := dbgen.Organization(t, fixture.db, database.Organization{})
	foreignModel := dbgen.ChatModelConfig(t, fixture.db, database.ChatModelConfig{
		OrganizationID: otherOrg.ID,
		AIProviderID:   uuid.NullUUID{UUID: enabledProvider.ID, Valid: true},
	})

	lowEffort := "low"
	sendRes, err := server.SendMessage(ctx, SendMessageOptions{
		ChatID:          chat.ID,
		CreatedBy:       fixture.user.ID,
		BusyBehavior:    SendMessageBusyBehaviorQueue,
		Content:         []codersdk.ChatMessagePart{codersdk.ChatMessageText("queued text")},
		ModelConfigID:   model1.ID,
		ReasoningEffort: &lowEffort,
	})
	require.NoError(t, err)
	require.True(t, sendRes.Queued)
	require.NotNil(t, sendRes.QueuedMessage)
	qm := sendRes.QueuedMessage

	highEffort := "high"
	err = server.EditQueuedMessage(ctx, EditQueuedMessageOptions{
		ChatID:          chat.ID,
		QueuedMessageID: qm.ID,
		Editing:         new(true),
		ModelConfigID:   model2.ID,
		ReasoningEffort: &highEffort,
	})
	require.NoError(t, err)

	row, err := fixture.db.GetChatQueuedMessageByID(ctx, database.GetChatQueuedMessageByIDParams{
		ID:     qm.ID,
		ChatID: chat.ID,
	})
	require.NoError(t, err)
	require.Equal(t, qm.Content, row.Content)
	require.Equal(t, uuid.NullUUID{UUID: model2.ID, Valid: true}, row.ModelConfigID)
	require.Equal(t, database.NullChatReasoningEffort{
		ChatReasoningEffort: database.ChatReasoningEffortHigh,
		Valid:               true,
	}, row.ReasoningEffort)
	require.True(t, row.EditingSince.Valid)

	err = server.EditQueuedMessage(ctx, EditQueuedMessageOptions{
		ChatID:          chat.ID,
		QueuedMessageID: qm.ID,
		Editing:         new(false),
	})
	require.NoError(t, err)

	row, err = fixture.db.GetChatQueuedMessageByID(ctx, database.GetChatQueuedMessageByIDParams{
		ID:     qm.ID,
		ChatID: chat.ID,
	})
	require.NoError(t, err)
	require.Equal(t, uuid.NullUUID{UUID: model2.ID, Valid: true}, row.ModelConfigID)
	require.Equal(t, database.NullChatReasoningEffort{
		ChatReasoningEffort: database.ChatReasoningEffortHigh,
		Valid:               true,
	}, row.ReasoningEffort)
	require.False(t, row.EditingSince.Valid)

	err = server.EditQueuedMessage(ctx, EditQueuedMessageOptions{
		ChatID:          chat.ID,
		QueuedMessageID: qm.ID,
		Editing:         new(true),
		ModelConfigID:   foreignModel.ID,
	})
	require.ErrorIs(t, err, ErrInvalidModelConfigID)

	row, err = fixture.db.GetChatQueuedMessageByID(ctx, database.GetChatQueuedMessageByIDParams{
		ID:     qm.ID,
		ChatID: chat.ID,
	})
	require.NoError(t, err)
	require.False(t, row.EditingSince.Valid)
	require.Equal(t, uuid.NullUUID{UUID: model2.ID, Valid: true}, row.ModelConfigID)
}
