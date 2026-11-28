package chatstate

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"
	"go.uber.org/mock/gomock"

	"github.com/coder/coder/v2/coderd/database"
	"github.com/coder/coder/v2/coderd/database/dbmock"
	"github.com/coder/coder/v2/coderd/x/chatd/chatprompt"
	"github.com/coder/coder/v2/codersdk"
)

func TestSynthetics_ValidJSONOnControlChars(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name   string
		reason string
	}{
		{name: "BellAndVerticalTab", reason: "canceled\x07reason\x0bhere"},
		{name: "NullByteAndNewline", reason: "line1\x00line2\n\"quoted\"\\slash"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			ctrl := gomock.NewController(t)
			store := dbmock.NewMockStore(ctrl)
			chat := database.Chat{
				ID:                uuid.New(),
				LastModelConfigID: uuid.New(),
			}
			assistantParts := []codersdk.ChatMessagePart{
				codersdk.ChatMessageToolCall("call-1", "execute", json.RawMessage(`{"command":"sleep 1"}`)),
			}
			rawAssistant, err := chatprompt.MarshalParts(assistantParts)
			require.NoError(t, err)

			assistantMsg := database.ChatMessage{
				ID:             10,
				ChatID:         chat.ID,
				Role:           database.ChatMessageRoleAssistant,
				Content:        rawAssistant,
				ContentVersion: chatprompt.CurrentContentVersion,
				Visibility:     database.ChatMessageVisibilityBoth,
			}

			store.EXPECT().GetLastChatMessageByRole(gomock.Any(), database.GetLastChatMessageByRoleParams{
				ChatID: chat.ID,
				Role:   database.ChatMessageRoleAssistant,
			}).Return(assistantMsg, nil)
			store.EXPECT().GetChatMessagesByChatID(gomock.Any(), database.GetChatMessagesByChatIDParams{
				ChatID:  chat.ID,
				AfterID: assistantMsg.ID,
			}).Return(nil, nil)

			msgs, err := synthesizePendingToolCancellations(context.Background(), store, chat, tc.reason, false)
			require.NoError(t, err)
			require.Len(t, msgs, 1)

			parts, err := chatprompt.ParseContent(database.ChatMessage{
				Content:        msgs[0].Content,
				ContentVersion: msgs[0].ContentVersion,
			})
			require.NoError(t, err)
			require.Len(t, parts, 1)
			require.True(t, json.Valid(parts[0].Result), "result must be valid RFC 8259 JSON: %s", parts[0].Result)

			var gotReason string
			require.NoError(t, json.Unmarshal(parts[0].Result, &gotReason))
			require.Equal(t, tc.reason, gotReason)
		})
	}
}
