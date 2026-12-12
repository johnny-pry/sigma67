// Sigma: connects the column shell to the redux store.
// SPDX-License-Identifier: AGPL-3.0-only

import { memo, useCallback, useEffect, useRef } from 'react';
import type { JSX } from 'react';
import { useSelector } from 'react-redux';

import { SigmaShell } from '../../components/SigmaShell.dom.tsx';
import type { SigmaSection } from '../../components/SigmaShell.dom.tsx';
import { SmartConversationView } from './ConversationView.preload.tsx';
import type { SmartNavTabsProps } from './NavTabs.preload.tsx';
import { getIntl } from '../selectors/user.std.ts';
import {
  getAllConversationsUnreadStats,
  getLeftPaneLists,
  getTargetedMessage,
  getTargetedMessageSource,
} from '../selectors/conversations.dom.ts';
import {
  getSelectedConversationId,
  getSelectedLocation,
} from '../selectors/nav.std.ts';
import { useNavActions } from '../ducks/nav.std.ts';
import { useConversationsActions } from '../ducks/conversations.preload.ts';
import { useChatFolderActions } from '../ducks/chatFolders.preload.ts';
import { useComposerActions } from '../ducks/composer.preload.ts';
import { TargetedMessageSource } from '../ducks/conversationsEnums.std.ts';
import {
  NavTab,
  ProfileEditorPage,
  SettingsPage,
} from '../../types/Nav.std.ts';
import { PanelType } from '../../types/Panels.std.ts';
import { DataReader } from '../../sql/Client.dom.ts';
import { useGlobalModalActions } from '../ducks/globalModals.preload.ts';
import { ForwardMessagesModalType } from '../../components/ForwardMessagesModal.dom.tsx';
import type { SigmaPreviewMessage } from '../../components/SigmaShell.dom.tsx';

export const SmartSigmaShell = memo(function SmartSigmaShell({
  renderCallsTab,
  renderSettingsTab,
}: SmartNavTabsProps): JSX.Element {
  const i18n = useSelector(getIntl);
  const location = useSelector(getSelectedLocation);
  const selectedConversationId = useSelector(getSelectedConversationId);
  const lists = useSelector(getLeftPaneLists);
  const unread = useSelector(getAllConversationsUnreadStats);
  const targetedMessageId = useSelector(getTargetedMessage)?.id;
  const targetedMessageSource = useSelector(getTargetedMessageSource);

  const { changeLocation } = useNavActions();
  const {
    onConversationClosed,
    onConversationOpened,
    scrollToMessage,
    showConversation,
  } = useConversationsActions();
  const { updateChatFolderStateOnTargetConversationChanged } =
    useChatFolderActions();
  const { saveDraftRecordingIfNeeded, setQuoteByMessageId } =
    useComposerActions();
  const { toggleForwardMessagesModal, toggleDeleteMessagesModal } =
    useGlobalModalActions();

  let section: SigmaSection = 'chats';
  if (location.tab === NavTab.Calls) {
    section = 'calls';
  } else if (location.tab === NavTab.Settings) {
    section =
      location.details.page === SettingsPage.Profile ? 'profile' : 'settings';
  }

  // Same open/close lifecycle Signal's ChatsTab runs for the open chat.
  const lastOpened = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (selectedConversationId !== lastOpened.current) {
      if (lastOpened.current) {
        saveDraftRecordingIfNeeded(lastOpened.current);
        void onConversationClosed(lastOpened.current, 'Sigma opened another');
      }
      void updateChatFolderStateOnTargetConversationChanged(
        selectedConversationId
      );
      lastOpened.current = selectedConversationId;
      if (selectedConversationId) {
        void onConversationOpened(
          selectedConversationId,
          targetedMessageId,
          targetedMessageSource
        );
      }
    } else if (
      selectedConversationId &&
      targetedMessageId &&
      targetedMessageSource === TargetedMessageSource.NavigateToMessage
    ) {
      void scrollToMessage(selectedConversationId, targetedMessageId);
    }
  }, [
    onConversationClosed,
    onConversationOpened,
    scrollToMessage,
    saveDraftRecordingIfNeeded,
    selectedConversationId,
    targetedMessageId,
    targetedMessageSource,
    updateChatFolderStateOnTargetConversationChanged,
  ]);

  const onSelectSection = useCallback(
    (s: SigmaSection) => {
      if (s === 'chats') {
        void changeLocation({
          tab: NavTab.Chats,
          details: { conversationId: selectedConversationId },
        });
      } else if (s === 'calls') {
        void changeLocation({ tab: NavTab.Calls });
      } else if (s === 'profile') {
        void changeLocation({
          tab: NavTab.Settings,
          details: {
            page: SettingsPage.Profile,
            state: ProfileEditorPage.None,
          },
        });
      } else {
        void changeLocation({
          tab: NavTab.Settings,
          details: { page: SettingsPage.General },
        });
      }
    },
    [changeLocation, selectedConversationId]
  );

  const onOpenConversation = useCallback(
    (conversationId: string) => {
      showConversation({ conversationId });
    },
    [showConversation]
  );

  const onOpenProfile = useCallback(
    (conversationId: string) => {
      void changeLocation({
        tab: NavTab.Chats,
        details: {
          conversationId,
          panels: {
            direction: 'push' as const,
            isAnimating: false,
            leafPanelOnly: false,
            stack: [{ type: PanelType.ConversationDetails }],
            wasAnimated: false,
            watermark: 0,
          },
        },
      });
    },
    [changeLocation]
  );

  const onCloseConversation = useCallback(() => {
    showConversation({ conversationId: undefined });
  }, [showConversation]);

  const profileOpen =
    location.tab === NavTab.Chats &&
    (location.details.panels?.stack.length ?? 0) > 0;

  const onCloseProfile = useCallback(() => {
    void changeLocation({
      tab: NavTab.Chats,
      details: { conversationId: selectedConversationId },
    });
  }, [changeLocation, selectedConversationId]);

  const onReply = useCallback(
    (messageId: string) => {
      if (selectedConversationId) {
        void setQuoteByMessageId(selectedConversationId, messageId);
      }
    },
    [selectedConversationId, setQuoteByMessageId]
  );

  const onClearQuote = useCallback(() => {
    if (selectedConversationId) {
      void setQuoteByMessageId(selectedConversationId, undefined);
    }
  }, [selectedConversationId, setQuoteByMessageId]);

  const onForward = useCallback(
    (messageId: string) => {
      void toggleForwardMessagesModal({
        type: ForwardMessagesModalType.Forward,
        messageIds: [messageId],
      });
    },
    [toggleForwardMessagesModal]
  );

  const onDelete = useCallback(
    (messageId: string) => {
      if (selectedConversationId) {
        toggleDeleteMessagesModal({
          conversationId: selectedConversationId,
          messageIds: [messageId],
        });
      }
    },
    [selectedConversationId, toggleDeleteMessagesModal]
  );

  const loadPreview = useCallback(
    async (conversationId: string): Promise<Array<SigmaPreviewMessage>> => {
      const messages = await DataReader.getOlderMessagesByConversation({
        conversationId,
        includeStoryReplies: false,
        limit: 25,
        storyId: undefined,
      });
      return messages
        .filter(m => m.type === 'incoming' || m.type === 'outgoing')
        .map(m => ({
          id: m.id,
          outgoing: m.type === 'outgoing',
          text:
            m.body ??
            ((m.attachments?.length ?? 0) > 0 ? '[attachment]' : ''),
        }))
        .filter(m => m.text !== '');
    },
    []
  );

  const renderConversationView = useCallback(
    (id: string) => <SmartConversationView selectedConversationId={id} />,
    []
  );

  return (
    <SigmaShell
      i18n={i18n}
      section={section}
      conversations={[...lists.pinnedConversations, ...lists.conversations]}
      selectedConversationId={selectedConversationId}
      unreadChats={unread.unreadCount}
      onSelectSection={onSelectSection}
      onOpenConversation={onOpenConversation}
      onCloseConversation={onCloseConversation}
      onCloseProfile={onCloseProfile}
      profileOpen={profileOpen}
      onReply={onReply}
      onClearQuote={onClearQuote}
      onForward={onForward}
      onDelete={onDelete}
      loadPreview={loadPreview}
      onOpenProfile={onOpenProfile}
      renderConversationView={renderConversationView}
      renderCallsTab={renderCallsTab}
      renderSettingsTab={renderSettingsTab}
    />
  );
});
