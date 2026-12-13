// Sigma: connects the column shell to the redux store.
// SPDX-License-Identifier: AGPL-3.0-only

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';
import { useSelector } from 'react-redux';

import { SigmaShell } from '../../components/SigmaShell.dom.tsx';
import type { SigmaSection } from '../../components/SigmaShell.dom.tsx';
import { SmartConversationView } from './ConversationView.preload.tsx';
import type { SmartNavTabsProps } from './NavTabs.preload.tsx';
import { getIntl, getUserConversationId } from '../selectors/user.std.ts';
import {
  getActiveCallState,
  getRingingCall,
} from '../selectors/calling.std.ts';
import {
  getSearchResults,
  getMessageSearchResultSelector,
} from '../selectors/search.preload.ts';
import { useSearchActions } from '../ducks/search.preload.ts';
import type { Emoji } from '../../axo/emoji.std.ts';
import { useLightboxActions } from '../ducks/lightbox.preload.ts';
import { getPreferredReactionEmoji } from '../selectors/items.dom.ts';
import { getComposerStateForConversation } from '../ducks/composer.preload.ts';
import { RecordingState } from '../../types/AudioRecorder.std.ts';
import { isVoiceMessage } from '../../util/Attachment.std.ts';
import type { StateType } from '../reducer.preload.ts';
import {
  getAllComposableConversations,
  getAllConversationsUnreadStats,
  getConversationSelector,
  getLeftPaneLists,
  getPinnedMessagesMessageIds,
  getTargetedMessage,
  getTargetedMessageSource,
} from '../selectors/conversations.dom.ts';
import { canPinMessage } from '../selectors/message.preload.ts';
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
import type { Location } from '../../types/Nav.std.ts';
import { DataReader } from '../../sql/Client.dom.ts';
import { useGlobalModalActions } from '../ducks/globalModals.preload.ts';
import { useAudioRecorderActions } from '../ducks/audioRecorder.preload.ts';
import { MuteExpiration } from '@signalapp/types';
import { ForwardMessagesModalType } from '../../components/ForwardMessagesModal.dom.tsx';
import type {
  SigmaPreviewMessage,
  SigmaCall,
} from '../../components/SigmaShell.dom.tsx';
import {
  CallDirection,
  CallHistoryFilterStatus,
  CallType,
} from '../../types/CallDisposition.std.ts';
import { getCallHistoryEdition } from '../selectors/callHistory.std.ts';
import { useCallHistoryActions } from '../ducks/callHistory.preload.ts';
import { useCallingActions } from '../ducks/calling.preload.ts';

export const SmartSigmaShell = memo(function SmartSigmaShell({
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
  const getConversation = useSelector(getConversationSelector);
  const callHistoryEdition = useSelector(getCallHistoryEdition);
  const {
    onOutgoingAudioCallInConversation,
    onOutgoingVideoCallInConversation,
    acceptCall,
    declineCall,
    hangUpActiveCall,
    setLocalAudio,
    setLocalVideo,
    toggleSettings,
    toggleParticipants,
  } = useCallingActions();
  const ringingCall = useSelector(getRingingCall);
  const activeCallState = useSelector(getActiveCallState);
  const { markCallsTabViewed } = useCallHistoryActions();
  const [calls, setCalls] = useState<ReadonlyArray<SigmaCall>>([]);
  const {
    onConversationClosed,
    onConversationOpened,
    scrollToMessage,
    setMuteExpiration,
    showConversation,
    onPinnedMessageRemove,
  } = useConversationsActions();
  const { startRecording, cancelRecording } = useAudioRecorderActions();
  const { showLightboxForViewOnceMedia } = useLightboxActions();
  const onViewOnce = useCallback(
    (messageId: string) => {
      showLightboxForViewOnceMedia(messageId);
    },
    [showLightboxForViewOnceMedia]
  );
  const { updateSearchTerm, endSearch, searchInConversation } =
    useSearchActions();
  const ourConversationId = useSelector(getUserConversationId);
  const searchResults = useSelector(getSearchResults);
  const getMessageResult = useSelector(getMessageSearchResultSelector);
  const composable = useSelector(getAllComposableConversations);
  const isRecording = useSelector(
    (state: StateType) =>
      state.audioRecorder.recordingState === RecordingState.Recording
  );
  const hasVoiceDraft = useSelector((state: StateType) =>
    selectedConversationId
      ? getComposerStateForConversation(
          state.composer,
          selectedConversationId
        ).attachments.some(a => isVoiceMessage(a))
      : false
  );
  const { updateChatFolderStateOnTargetConversationChanged } =
    useChatFolderActions();
  const {
    saveDraftRecordingIfNeeded,
    setQuoteByMessageId,
    onClearAttachments,
    reactToMessage,
  } = useComposerActions();
  // The quick row shows only the first five preferred reactions.
  const reactionEmoji = useSelector(getPreferredReactionEmoji).slice(0, 5);
  const messagesLookup = useSelector(
    (state: StateType) => state.conversations.messagesLookup
  );
  const {
    toggleForwardMessagesModal,
    toggleDeleteMessagesModal,
    toggleEditNicknameAndNoteModal,
    showPinMessageDialog,
  } = useGlobalModalActions();
  const pinnedIds = useSelector(getPinnedMessagesMessageIds);

  useEffect(() => {
    let cancelled = false;
    void DataReader.getCallHistoryGroups(
      {
        status: CallHistoryFilterStatus.All,
        callLinkRoomIds: null,
        conversationIds: null,
      },
      { offset: 0, limit: 60 }
    ).then(groups => {
      if (cancelled) {
        return;
      }
      setCalls(
        groups
          .filter(g => g.type !== CallType.Adhoc)
          .map(g => {
            const conversation = getConversation(g.peerId);
            const status = String(g.status);
            const missed =
              status === 'Missed' || status === 'MissedNotificationProfile';
            const prefix = g.type === CallType.Group ? 'Group ' : '';
            const kind = missed
              ? 'Missed'
              : status === 'Declined'
                ? 'Declined'
                : g.direction === CallDirection.Outgoing
                  ? 'Outgoing'
                  : 'Incoming';
            const d = new Date(g.timestamp);
            const sameDay = d.toDateString() === new Date().toDateString();
            return {
              id: `${g.peerId}-${g.timestamp}`,
              conversationId: conversation?.id ?? g.peerId,
              conversation,
              title: conversation?.title ?? 'Unknown',
              label: `${prefix}${g.type === CallType.Video ? 'video · ' : ''}${kind}`,
              missed,
              video: g.type === CallType.Video,
              when: sameDay
                ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : d.toLocaleDateString([], { day: 'numeric', month: 'short' }),
            };
          })
      );
    });
    return () => {
      cancelled = true;
    };
  }, [callHistoryEdition, getConversation]);

  const onCall = useCallback(
    (conversationId: string, video: boolean) => {
      if (video) {
        void onOutgoingVideoCallInConversation(conversationId);
      } else {
        void onOutgoingAudioCallInConversation(conversationId);
      }
    },
    [onOutgoingAudioCallInConversation, onOutgoingVideoCallInConversation]
  );

  const onMarkCallsViewed = useCallback(() => {
    void markCallsTabViewed();
  }, [markCallsTabViewed]);

  const onSelectProfileItem = useCallback(
    (state: ProfileEditorPage) => {
      if (
        location.tab === NavTab.Settings &&
        location.details.page === SettingsPage.Profile &&
        location.details.state === state
      ) {
        return;
      }
      void changeLocation({
        tab: NavTab.Settings,
        details: { page: SettingsPage.Profile, state },
      });
    },
    [changeLocation, location]
  );

  const onSelectSettingsPage = useCallback(
    (page: SettingsPage) => {
      if (location.tab === NavTab.Settings && location.details.page === page) {
        return;
      }
      void changeLocation({
        tab: NavTab.Settings,
        details: { page },
      } as Location);
    },
    [changeLocation, location]
  );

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

  const onVoice = useCallback(
    (conversationId: string) => {
      void startRecording(conversationId);
    },
    [startRecording]
  );

  const onMute = useCallback(
    (conversationId: string, mute: boolean) => {
      setMuteExpiration(
        conversationId,
        mute ? MuteExpiration.ALWAYS : MuteExpiration.UNMUTED
      );
    },
    [setMuteExpiration]
  );

  // ---- keyboard control of calls (works over every section)
  const call = ringingCall
    ? {
        ringing: true,
        video:
          'isVideoCall' in ringingCall ? Boolean(ringingCall.isVideoCall) : true,
        title: getConversation(ringingCall.conversationId)?.title ?? '',
        muted: false,
        cameraOn: false,
      }
    : activeCallState
      ? {
          ringing: false,
          video: activeCallState.hasLocalVideo,
          title: getConversation(activeCallState.conversationId)?.title ?? '',
          muted: !activeCallState.hasLocalAudio,
          cameraOn: activeCallState.hasLocalVideo,
        }
      : null;

  const onAcceptCall = useCallback(
    (asVideoCall: boolean) => {
      if (ringingCall) {
        void acceptCall({
          conversationId: ringingCall.conversationId,
          asVideoCall,
        });
      }
    },
    [ringingCall, acceptCall]
  );
  const onCutCall = useCallback(() => {
    if (ringingCall) {
      declineCall({ conversationId: ringingCall.conversationId });
    } else if (activeCallState) {
      void hangUpActiveCall('Ended with keyboard');
    }
  }, [ringingCall, activeCallState, declineCall, hangUpActiveCall]);
  const onToggleMute = useCallback(() => {
    setLocalAudio();
  }, [setLocalAudio]);
  const onToggleCamera = useCallback(() => {
    if (activeCallState) {
      void setLocalVideo({ enabled: !activeCallState.hasLocalVideo });
    }
  }, [activeCallState, setLocalVideo]);
  const onToggleCallSettings = useCallback(() => {
    if (activeCallState) {
      toggleSettings(!activeCallState.settingsDialogOpen);
    }
  }, [activeCallState, toggleSettings]);
  const onToggleParticipants = useCallback(() => {
    toggleParticipants();
  }, [toggleParticipants]);

  const getOwnReaction = useCallback(
    (messageId: string): string | undefined =>
      (messagesLookup[messageId]?.reactions ?? []).find(
        re => re.fromId === ourConversationId
      )?.emoji,
    [messagesLookup, ourConversationId]
  );

  // 'pin' / 'unpin' when the message can be pinned, else null
  const getPinState = useCallback(
    (messageId: string): 'pin' | 'unpin' | null => {
      const msg = messagesLookup[messageId];
      const conv = msg ? getConversation(msg.conversationId) : undefined;
      if (!msg || !conv || !canPinMessage(conv, msg)) {
        return null;
      }
      return pinnedIds.includes(messageId) ? 'unpin' : 'pin';
    },
    [messagesLookup, getConversation, pinnedIds]
  );
  const onPin = useCallback(
    (messageId: string) => {
      if (pinnedIds.includes(messageId)) {
        void onPinnedMessageRemove(messageId);
      } else {
        void showPinMessageDialog(
          messageId,
          Boolean(messagesLookup[messageId]?.expireTimer)
        );
      }
    },
    [pinnedIds, onPinnedMessageRemove, showPinMessageDialog, messagesLookup]
  );

  const onReact = useCallback(
    (messageId: string, index: number) => {
      const emoji = reactionEmoji[index];
      if (!emoji) {
        return;
      }
      void reactToMessage(messageId, {
        emoji,
        remove: getOwnReaction(messageId) === emoji,
      });
    },
    [reactionEmoji, reactToMessage, getOwnReaction]
  );

  const onReactWith = useCallback(
    (messageId: string, emoji: Emoji.Variant) => {
      void reactToMessage(messageId, {
        emoji,
        remove: getOwnReaction(messageId) === emoji,
      });
    },
    [reactToMessage, getOwnReaction]
  );

  const onCancelRecording = useCallback(() => {
    if (isRecording) {
      void cancelRecording();
    }
    if (selectedConversationId) {
      void onClearAttachments(selectedConversationId);
    }
  }, [isRecording, cancelRecording, onClearAttachments, selectedConversationId]);

  const onInfo = useCallback(
    (messageId: string) => {
      void changeLocation({
        tab: NavTab.Chats,
        details: {
          conversationId: selectedConversationId,
          panels: {
            direction: 'push' as const,
            isAnimating: false,
            leafPanelOnly: false,
            stack: [{ type: PanelType.MessageDetails, args: { messageId } }],
            wasAnimated: false,
            watermark: 0,
          },
        },
      } as Location);
    },
    [changeLocation, selectedConversationId]
  );

  const onNickname = useCallback(
    (conversationId: string) => {
      toggleEditNicknameAndNoteModal({ conversationId });
    },
    [toggleEditNicknameAndNoteModal]
  );

  const onSearch = useCallback(
    (term: string) => {
      if (term.trim() === '') {
        endSearch();
      } else {
        updateSearchTerm(term);
      }
    },
    [endSearch, updateSearchTerm]
  );

  const onSearchInChat = useCallback(
    (conversationId: string) => {
      searchInConversation(conversationId);
    },
    [searchInConversation]
  );

  const onGoToMessage = useCallback(
    (conversationId: string, messageId: string) => {
      showConversation({ conversationId, messageId });
    },
    [showConversation]
  );

  const messageResults = searchResults.messageResults;
  const messageHits = (
    'results' in messageResults ? messageResults.results : []
  )
    .map(r => {
      const m = getMessageResult(r.id);
      if (!m) {
        return undefined;
      }
      const other = m.from.isMe ? m.to : m.from;
      return {
        id: m.id,
        conversationId: m.conversationId,
        title: other.title,
        snippet: (m.snippet || m.body || '').replace(/<<[a-z]+>>/g, ''),
      };
    })
    .filter(<T,>(x: T | undefined): x is T => x != null);

  const contacts = composable.map(c => ({
    id: c.id,
    title: c.isMe ? 'Note to self' : c.title,
  }));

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
      onVoice={onVoice}
      reactionEmoji={reactionEmoji}
      getOwnReaction={getOwnReaction}
      onReact={onReact}
      onReactWith={onReactWith}
      onViewOnce={onViewOnce}
      getPinState={getPinState}
      onPin={onPin}
      call={call}
      onAcceptCall={onAcceptCall}
      onCutCall={onCutCall}
      onToggleMute={onToggleMute}
      onToggleCamera={onToggleCamera}
      onToggleCallSettings={onToggleCallSettings}
      onToggleParticipants={onToggleParticipants}
      ourConversationId={ourConversationId}
      isRecording={isRecording}
      hasVoiceDraft={hasVoiceDraft}
      onCancelRecording={onCancelRecording}
      onInfo={onInfo}
      onNickname={onNickname}
      onSearch={onSearch}
      onSearchInChat={onSearchInChat}
      onGoToMessage={onGoToMessage}
      messageHits={messageHits}
      searchScope={searchResults.searchConversationName}
      contacts={contacts}
      onMute={onMute}
      onForward={onForward}
      onDelete={onDelete}
      loadPreview={loadPreview}
      onOpenProfile={onOpenProfile}
      renderConversationView={renderConversationView}
      calls={calls}
      onCall={onCall}
      onMarkCallsViewed={onMarkCallsViewed}
      onSelectProfileItem={onSelectProfileItem}
      onSelectSettingsPage={onSelectSettingsPage}
      renderSettingsTab={renderSettingsTab}
    />
  );
});
