// Sigma: column-based, keyboard-first shell replacing Signal's NavTabs + LeftPane.
// SPDX-License-Identifier: AGPL-3.0-only

import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX, ReactNode } from 'react';

import { Avatar, AvatarSize } from './Avatar.dom.tsx';
import type { ConversationType } from '../state/ducks/conversations.preload.ts';
import type { LocalizerType } from '../types/Util.std.ts';
import { ProfileEditorPage, SettingsPage } from '../types/Nav.std.ts';
import { SigmaPalette, SIGMA_KEYBINDINGS } from './SigmaPalette.dom.tsx';
import type { SigmaPaletteItem } from './SigmaPalette.dom.tsx';
import { FunEmojiPicker } from './fun/FunEmojiPicker.dom.tsx';
import type { Emoji } from '../axo/emoji.std.ts';
import { focusableSelector } from '../util/focusableSelectors.std.ts';

export type SigmaSection = 'chats' | 'calls' | 'profile' | 'settings';

// `at` is the index of the underlined letter, which is also the key.
const SECTIONS: ReadonlyArray<{
  id: SigmaSection;
  label: string;
  at: number;
}> = [
  { id: 'chats', label: 'Chats', at: 0 },
  { id: 'calls', label: 'Calls', at: 2 },
  { id: 'profile', label: 'Profile', at: 0 },
  { id: 'settings', label: 'Settings', at: 0 },
];

type Zone = 'menu' | 'list' | 'content' | 'chat' | 'messages';

export type SigmaCall = Readonly<{
  id: string;
  conversationId: string;
  conversation: ConversationType | undefined;
  title: string;
  label: string;
  missed: boolean;
  video: boolean;
  when: string;
}>;

const PROFILE_ITEMS: ReadonlyArray<{ label: string; state: ProfileEditorPage }> = [
  { label: 'Profile', state: ProfileEditorPage.None },
  { label: 'Name', state: ProfileEditorPage.ProfileName },
  { label: 'About', state: ProfileEditorPage.Bio },
  { label: 'Username', state: ProfileEditorPage.Username },
  { label: 'Username link', state: ProfileEditorPage.UsernameLink },
];

const SETTINGS_ITEMS: ReadonlyArray<{ label: string; page: SettingsPage }> = [
  { label: 'General', page: SettingsPage.General },
  { label: 'Appearance', page: SettingsPage.Appearance },
  { label: 'Chats', page: SettingsPage.Chats },
  { label: 'Calls', page: SettingsPage.Calls },
  { label: 'Notifications', page: SettingsPage.Notifications },
  { label: 'Privacy', page: SettingsPage.Privacy },
  { label: 'Data usage', page: SettingsPage.DataUsage },
  { label: 'Linked devices', page: SettingsPage.LinkedDevices },
  { label: 'Account', page: SettingsPage.Account },
  { label: 'Backups', page: SettingsPage.Backups },
];

type Row = Readonly<{
  key: string;
  label: string;
  sub?: string;
  badge?: string;
  danger?: boolean;
  avatar?: { conversation?: ConversationType; title: string };
}>;

export type SigmaPreviewMessage = Readonly<{
  id: string;
  outgoing: boolean;
  text: string;
}>;

const COMMANDS = [
  { name: 'call', desc: 'Voice call' },
  { name: 'video', desc: 'Video call' },
  { name: 'voice', desc: 'Record a voice message' },
  { name: 'profile', desc: 'Open this profile' },
  { name: 'attach', desc: 'Attach a file' },
  { name: 'mute', desc: 'Mute this chat' },
  { name: 'unmute', desc: 'Unmute this chat' },
  { name: 'search', desc: 'Search in this chat' },
  { name: 'note', desc: 'Open Note to self' },
  { name: 'close', desc: 'Close this chat' },
] as const;
type CommandName = (typeof COMMANDS)[number]['name'];

function composerEditor(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    '.SigmaShell__conversation .ql-editor'
  );
}

function clearComposer(): void {
  const ed = composerEditor();
  if (!ed) {
    return;
  }
  ed.focus();
  document.execCommand('selectAll');
  document.execCommand('delete');
}

const ACTIONS = [
  { key: 'r', label: 'eply', first: 'R', hint: '' },
  { key: 'c', label: 'opy', first: 'C', hint: '' },
  { key: 'f', label: 'orward', first: 'F', hint: '' },
  { key: 'p', label: 'in', first: 'P', hint: '' },
  { key: ' ', label: 'React', first: '', hint: 'Space' },
  { key: '.', label: 'Info', first: '', hint: '.' },
  { key: 'd', label: 'elete', first: 'D', hint: '' },
] as const;
type ActionKey = (typeof ACTIONS)[number]['key'];

function ReactPicker({
  messageId,
  index,
  emoji,
  own,
  more,
  onMoreChange,
  onPick,
  onPickEmoji,
}: {
  messageId: string;
  index: number;
  emoji: ReadonlyArray<string>;
  own: string | undefined;
  more: boolean;
  onMoreChange: (more: boolean) => void;
  onPick: (i: number) => void;
  onPickEmoji: (emoji: Emoji.Variant) => void;
}): JSX.Element {
  const el = document.querySelector<HTMLElement>(
    `.SigmaShell__conversation [data-message-id="${messageId}"]`
  );
  const r = el?.getBoundingClientRect();
  const left = Math.max(8, Math.min((r?.left ?? 24) + 24, window.innerWidth - 420));
  const top = Math.max(8, Math.min((r?.bottom ?? 100) + 4, window.innerHeight - 90));
  return (
    <div
      className={`SigmaReact ${more ? 'SigmaReact--more' : ''}`}
      style={{ left, top }}
    >
      <div className="SigmaReact__row">
        {emoji.map((e, i) => (
          <button
            key={`${i}-${e}`}
            type="button"
            className={`SigmaReact__item ${i === index ? 'SigmaReact__item--focus' : ''} ${e === own ? 'SigmaReact__item--own' : ''}`}
            onClick={() => onPick(i)}
          >
            <span className="SigmaReact__emoji">{e}</span>
          </button>
        ))}
        <FunEmojiPicker
          open={more}
          onOpenChange={onMoreChange}
          onSelectEmoji={sel => onPickEmoji(sel.emoji)}
          closeOnSelect
        >
          <button
            type="button"
            className={`SigmaReact__item ${index >= emoji.length ? 'SigmaReact__item--focus' : ''}`}
            onClick={() => onPick(emoji.length)}
          >
            <span className="SigmaReact__emoji">+</span>
          </button>
        </FunEmojiPicker>
      </div>
    </div>
  );
}

// ---- the full emoji list (Signal's panel): focus the first emoji, not the search
function emojiSearchInput(): HTMLInputElement | null {
  const grid = document.querySelector('.FunGrid__Container');
  const scope =
    grid?.closest('[data-radix-popper-content-wrapper], [role="dialog"]') ??
    grid?.parentElement?.parentElement ??
    null;
  return scope?.querySelector('input') ?? null;
}

function focusFirstEmoji(): void {
  const cell = document.querySelector<HTMLElement>(
    '.FunGrid__Cell button, .FunGrid__Cell [tabindex]'
  );
  const input = emojiSearchInput();
  if (cell && (input == null || input.value === '')) {
    cell.focus();
  } else if (cell && input?.value !== '' && document.activeElement !== input) {
    cell.focus();
  }
}

// Calls, missed calls and other system rows cannot be reacted to; Signal only
// renders its react button on messages that can.
function messageCanReact(messageId: string | null): boolean {
  if (!messageId) {
    return false;
  }
  return (
    document.querySelector(
      `.SigmaShell__conversation [data-message-id="${messageId}"] .module-message__buttons__react`
    ) != null
  );
}

// Real chat messages have a bubble; call-event groups, date rows and other
// system rows do not (Enter on those just expands them).
function isRealMessage(el: Element | null | undefined): boolean {
  return el != null && el.querySelector('.module-message') != null;
}

function isViewOnce(el: Element | null | undefined): boolean {
  return (
    el != null && el.querySelector('[class*="module-message__tap-to-view"]') != null
  );
}

function messageEls(): Array<HTMLElement> {
  return Array.from(
    document.querySelectorAll<HTMLElement>('.SigmaShell__conversation [data-message-id]')
  );
}

function isComposerEmpty(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const ed = target.closest('.ql-editor');
  return ed != null && (ed.textContent ?? '').trim() === '';
}

function embedFocusables(): Array<HTMLElement> {
  const root = document.querySelector('.SigmaShell__embed');
  if (!root) {
    return [];
  }
  return Array.from(root.querySelectorAll<HTMLElement>(focusableSelector)).filter(
    el => el.offsetParent !== null
  );
}

function focusFirstInEmbed(attempt = 0): void {
  const active = document.activeElement;
  if (active && document.querySelector('.SigmaShell__embed')?.contains(active)) {
    return;
  }
  const first = embedFocusables()[0];
  if (first) {
    first.focus();
    first.scrollIntoView({ block: 'nearest' });
  }
  if (attempt < 6) {
    setTimeout(() => focusFirstInEmbed(attempt + 1), 120);
  }
}

// Widgets that use the arrow keys themselves (radio groups, sliders, open lists).
function usesArrows(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const role = target.getAttribute('role');
  if (role === 'radio' || role === 'slider' || role === 'option' || role === 'menuitem') {
    return true;
  }
  if (role === 'combobox' && target.getAttribute('aria-expanded') === 'true') {
    return true;
  }
  return target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
}

function focusFrom(delta: 1 | -1): void {
  const els = embedFocusables();
  const active = document.activeElement;
  const idx = els.findIndex(el => el === active || el.contains(active));
  const next = els[Math.max(0, Math.min(els.length - 1, idx + delta))];
  if (next) {
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
  }
}

function focusComposer(): void {
  document.querySelector<HTMLElement>('.SigmaShell__conversation .ql-editor')?.focus();
}

function Preview({
  conversationId,
  loadPreview,
}: {
  conversationId: string;
  loadPreview: SigmaShellProps['loadPreview'];
}): JSX.Element {
  const [messages, setMessages] = useState<ReadonlyArray<SigmaPreviewMessage>>([]);
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      void loadPreview(conversationId).then(m => {
        if (!cancelled) {
          setMessages(m);
        }
      });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [conversationId, loadPreview]);
  return (
    <div className="SigmaShell__preview">
      {messages.map(m => (
        <div
          key={m.id}
          className={`SigmaShell__bubble ${m.outgoing ? 'SigmaShell__bubble--out' : ''}`}
        >
          {m.text}
        </div>
      ))}
    </div>
  );
}

export type SigmaShellProps = Readonly<{
  i18n: LocalizerType;
  section: SigmaSection;
  conversations: ReadonlyArray<ConversationType>;
  selectedConversationId: string | undefined;
  unreadChats: number;
  onSelectSection: (section: SigmaSection) => void;
  onOpenConversation: (conversationId: string) => void;
  onCloseConversation: () => void;
  onOpenProfile: (conversationId: string) => void;
  onCloseProfile: () => void;
  profileOpen: boolean;
  onReply: (messageId: string) => void;
  onClearQuote: () => void;
  onVoice: (conversationId: string) => void;
  reactionEmoji: ReadonlyArray<string>;
  getOwnReaction: (messageId: string) => string | undefined;
  onReact: (messageId: string, index: number) => void;
  onViewOnce: (messageId: string) => void;
  getPinState: (messageId: string) => 'pin' | 'unpin' | null;
  onPin: (messageId: string) => void;
  onReactWith: (messageId: string, emoji: Emoji.Variant) => void;
  call: {
    ringing: boolean;
    video: boolean;
    title: string;
    muted: boolean;
    cameraOn: boolean;
  } | null;
  onAcceptCall: (asVideoCall: boolean) => void;
  onCutCall: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleCallSettings: () => void;
  onToggleParticipants: () => void;
  ourConversationId?: string;
  isRecording: boolean;
  hasVoiceDraft: boolean;
  onCancelRecording: () => void;
  onInfo: (messageId: string) => void;
  onNickname: (conversationId: string) => void;
  onSearch: (term: string) => void;
  onSearchInChat: (conversationId: string) => void;
  onGoToMessage: (conversationId: string, messageId: string) => void;
  messageHits: ReadonlyArray<{
    id: string;
    conversationId: string;
    title: string;
    snippet: string;
  }>;
  searchScope?: string;
  contacts: ReadonlyArray<{ id: string; title: string }>;
  onMute: (conversationId: string, mute: boolean) => void;
  onForward: (messageId: string) => void;
  onDelete: (messageId: string) => void;
  loadPreview: (conversationId: string) => Promise<ReadonlyArray<SigmaPreviewMessage>>;
  renderConversationView: (id: string) => JSX.Element;
  calls: ReadonlyArray<SigmaCall>;
  onCall: (conversationId: string, video: boolean) => void;
  onMarkCallsViewed: () => void;
  onSelectProfileItem: (state: ProfileEditorPage) => void;
  onSelectSettingsPage: (page: SettingsPage) => void;
  renderSettingsTab: () => ReactNode;
}>;

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.isContentEditable
  );
}

function previewOf(c: ConversationType): string {
  const m = c.lastMessage;
  if (!m) {
    return '';
  }
  if (m.deletedForEveryone) {
    return '…';
  }
  return m.text;
}

function SigmaAvatar({
  conversation,
  title,
  size,
  i18n,
}: {
  conversation?: ConversationType;
  title: string;
  size: AvatarSize;
  i18n: LocalizerType;
}): JSX.Element {
  return (
    <Avatar
      avatarUrl={conversation?.avatarUrl}
      avatarPlaceholderGradient={conversation?.avatarPlaceholderGradient}
      badge={undefined}
      color={conversation?.color}
      conversationType={conversation?.type ?? 'direct'}
      hasAvatar={conversation?.hasAvatar}
      i18n={i18n}
      noteToSelf={conversation?.isMe}
      phoneNumber={conversation?.phoneNumber}
      profileName={conversation?.profileName}
      size={size}
      title={title}
    />
  );
}

function CallDetail({
  call,
  calls,
  i18n,
}: {
  call: SigmaCall | undefined;
  calls: ReadonlyArray<SigmaCall>;
  i18n: LocalizerType;
}): JSX.Element | null {
  if (!call) {
    return null;
  }
  const history = calls
    .filter(c => c.conversationId === call.conversationId)
    .slice(0, 10);
  return (
    <div className="SigmaShell__detail">
      <div className="SigmaShell__title">{call.title}</div>
      <div className="SigmaShell__detail-head">
        <SigmaAvatar
          conversation={call.conversation}
          title={call.title}
          size={AvatarSize.SIXTY_FOUR}
          i18n={i18n}
        />
        <span className="SigmaShell__detail-name">{call.title}</span>
      </div>
      <div className="SigmaShell__actions">
        <span className="SigmaShell__action SigmaShell__action--primary">
          <u>C</u>all
        </span>
        <span className="SigmaShell__action">
          <u>V</u>ideo
        </span>
        <span className="SigmaShell__action">
          <u>M</u>essage
        </span>
      </div>
      <div className="SigmaShell__title">History</div>
      {history.map(h => (
        <div key={h.id} className="SigmaShell__hist">
          <span className={h.missed ? 'SigmaShell__missed' : ''}>{h.label}</span>
          <span className="SigmaShell__sub">{h.when}</span>
        </div>
      ))}
    </div>
  );
}

export function SigmaShell({
  i18n,
  section,
  conversations,
  selectedConversationId,
  unreadChats,
  onSelectSection,
  onOpenConversation,
  onCloseConversation,
  onOpenProfile,
  onCloseProfile,
  profileOpen,
  onReply,
  onClearQuote,
  onVoice,
  reactionEmoji,
  getOwnReaction,
  onReact,
  onReactWith,
  onViewOnce,
  getPinState,
  onPin,
  call,
  onAcceptCall,
  onCutCall,
  onToggleMute,
  onToggleCamera,
  onToggleCallSettings,
  onToggleParticipants,
  ourConversationId,
  isRecording,
  hasVoiceDraft,
  onCancelRecording,
  onInfo,
  onNickname,
  onSearch,
  onSearchInChat,
  onGoToMessage,
  messageHits,
  searchScope,
  contacts,
  onMute,
  onForward,
  onDelete,
  loadPreview,
  renderConversationView,
  calls,
  onCall,
  onMarkCallsViewed,
  onSelectProfileItem,
  onSelectSettingsPage,
  renderSettingsTab,
}: SigmaShellProps): JSX.Element {
  const [zone, setZone] = useState<Zone>(
    selectedConversationId ? 'chat' : 'menu'
  );
  const [highlights, setHighlights] = useState<Record<SigmaSection, number>>({
    chats: 0,
    calls: 0,
    profile: 0,
    settings: 0,
  });
  const listRef = useRef<HTMLDivElement>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [menuIndex, setMenuIndex] = useState<number | null>(null);
  // Emoji reaction picker: which message, and which emoji is highlighted.
  const [reactFor, setReactFor] = useState<{ id: string; index: number; more?: boolean } | null>(null);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // ---- search bar (every section) and filtering
  const [query, setQuery] = useState('');
  const [chatScope, setChatScope] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);

  // Signal's call screen is position: fixed over the whole window. While a call
  // exists, hand it the rectangle of the right-hand area (below the call bar).
  const inCall = call != null;
  useEffect(() => {
    const el = rightRef.current;
    if (!el || !inCall) {
      return;
    }
    const root = document.documentElement.style;
    const apply = () => {
      const r = el.getBoundingClientRect();
      root.setProperty('--sg-call-left', `${r.left}px`);
      root.setProperty('--sg-call-top', `${r.top}px`);
      root.setProperty('--sg-call-width', `${r.width}px`);
      root.setProperty('--sg-call-height', `${r.height}px`);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    window.addEventListener('resize', apply);
    const t = setInterval(apply, 500);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', apply);
      clearInterval(t);
      for (const k of ['left', 'top', 'width', 'height']) {
        root.removeProperty(`--sg-call-${k}`);
      }
      document.documentElement.classList.remove('sigma-call-full');
    };
  }, [inCall]);
  const q = query.trim().toLowerCase();
  const matchQ = (t: string) => q === '' || t.toLowerCase().includes(q);
  const shownConversations = chatScope && q !== ''
    ? []
    : conversations.filter(c => matchQ(c.isMe ? 'Note to self' : c.title));
  const shownCalls = calls.filter(c => matchQ(c.title));
  const shownProfile = PROFILE_ITEMS.filter(i => matchQ(i.label));
  const shownSettings = SETTINGS_ITEMS.filter(i => matchQ(i.label));
  const hits = q === '' ? [] : messageHits;
  const chatTargets: ReadonlyArray<{ id: string; messageId?: string }> = [
    ...shownConversations.map(c => ({ id: c.id })),
    ...hits.map(h => ({ id: h.conversationId, messageId: h.id })),
  ];

  useEffect(() => {
    setQuery('');
    setChatScope(false);
  }, [section]);

  useEffect(() => {
    setHighlights(h => ({ ...h, [section]: 0 }));
  }, [query]);

  useEffect(() => {
    if (section !== 'chats') {
      return;
    }
    if (chatScope && q === '') {
      return; // keep the in-chat scope until something is typed
    }
    const t = setTimeout(() => onSearch(query), 150);
    return () => clearTimeout(t);
  }, [query, section, chatScope, q, onSearch]);

  // Rows of the second column, per section.
  const rows: ReadonlyArray<Row> =
    section === 'chats'
      ? [
          ...shownConversations.map(c => ({
          key: c.id,
          label: c.isMe ? 'Note to self' : c.title,
          sub: previewOf(c) || undefined,
          badge: c.unreadCount ? String(c.unreadCount) : undefined,
          avatar: { conversation: c, title: c.title },
        })),
          ...hits.map(h => ({
            key: `m-${h.id}`,
            label: h.title,
            sub: h.snippet,
          })),
        ]
      : section === 'calls'
        ? shownCalls.map(c => ({
            key: c.id,
            label: c.title,
            sub: `${c.label} · ${c.when}`,
            badge: c.missed ? '!' : undefined,
            danger: c.missed,
            avatar: { conversation: c.conversation, title: c.title },
          }))
        : section === 'profile'
          ? shownProfile.map(i => ({ key: i.label, label: i.label }))
          : shownSettings.map(i => ({ key: i.label, label: i.label }));

  const highlight = highlights[section];
  const clamped = Math.min(highlight, Math.max(rows.length - 1, 0));
  const setHighlight = useCallback(
    (n: number) => setHighlights(h => ({ ...h, [section]: n })),
    [section]
  );
  const highlightedCall = section === 'calls' ? shownCalls[clamped] : undefined;

  // Keep the chat highlight on the open chat when it changes elsewhere.
  useEffect(() => {
    if (!selectedConversationId) {
      return;
    }
    if (q !== '') {
      return;
    }
    const idx = shownConversations.findIndex(c => c.id === selectedConversationId);
    if (idx >= 0) {
      setHighlights(h => ({ ...h, chats: idx }));
    }
  }, [selectedConversationId, conversations]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      '[data-highlighted="true"]'
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [clamped, zone, section]);

  // Moving through Profile / Settings items shows that page on the right.
  useEffect(() => {
    // Only while the list has the focus. Inside the page (zone 'content') the
    // page navigates itself, e.g. Appearance > Chat color.
    if (zone !== 'list') {
      return;
    }
    if (section === 'profile') {
      const item = shownProfile[clamped];
      if (item) {
        onSelectProfileItem(item.state);
      }
    } else if (section === 'settings') {
      const item = shownSettings[clamped];
      if (item) {
        onSelectSettingsPage(item.page);
      }
    }
  }, [zone, section, clamped, query, onSelectProfileItem, onSelectSettingsPage]);

  useEffect(() => {
    if (section === 'calls' && zone !== 'menu') {
      onMarkCallsViewed();
    }
  }, [section, zone, onMarkCallsViewed]);

  useEffect(() => {
    const apply = () => {
      document
        .querySelectorAll('[data-sigma-selected]')
        .forEach(el => el.removeAttribute('data-sigma-selected'));
      if (zone !== 'messages' || !selectedMessageId) {
        return;
      }
      const el = document.querySelector<HTMLElement>(
        `.SigmaShell__conversation [data-message-id="${selectedMessageId}"]`
      );
      if (el) {
        el.setAttribute('data-sigma-selected', 'true');
        el.scrollIntoView({ block: 'nearest' });
      }
    };
    apply();
    // the conversation view may re-mount a moment later (after a panel closes)
    const t = setTimeout(apply, 150);
    return () => clearTimeout(t);
  }, [zone, selectedMessageId, menuIndex, profileOpen]);

  const selectedEl = selectedMessageId
    ? document.querySelector(
        `.SigmaShell__conversation [data-message-id="${selectedMessageId}"]`
      )
    : null;
  const selectedViewOnce = isViewOnce(selectedEl);
  // "X deleted this message": only Info and Delete make sense.
  const selectedDeleted =
    selectedEl?.querySelector('.module-message__container--deleted-for-everyone') != null;
  const menuActions = !isRealMessage(selectedEl)
    ? []
    : ACTIONS.filter(
        a =>
          (!selectedDeleted || a.key === '.' || a.key === 'd') &&
          (a.key !== ' ' || messageCanReact(selectedMessageId)) &&
          (a.key !== 'p' ||
            (selectedMessageId != null && getPinState(selectedMessageId) != null)) &&
          // view-once messages cannot be copied or forwarded
          !(selectedViewOnce && (a.key === 'f' || a.key === 'c'))
      );

  // Signal focuses the composer a moment after a chat opens; remember when the
  // user moved up into the messages so that late focus does not pull us back.
  const messagesSince = useRef(0);
  useEffect(() => {
    if (zone === 'messages') {
      messagesSince.current = Date.now();
    }
  }, [zone]);

  const reactMore = Boolean(reactFor?.more);
  useEffect(() => {
    if (!reactMore) {
      return;
    }
    // Signal focuses its search box a moment after opening; move to the first emoji.
    const timers = [80, 200, 400, 700].map(ms =>
      setTimeout(() => {
        const input = emojiSearchInput();
        if (input && input.value === '') {
          focusFirstEmoji();
        }
      }, ms)
    );
    return () => timers.forEach(clearTimeout);
  }, [reactMore]);

  const leaveChat = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    setChatScope(false);
    setMenuIndex(null);
    setSelectedMessageId(null);
    onCloseConversation();
    setZone('list');
  }, [onCloseConversation]);

  const runAction = useCallback(
    (key: ActionKey, messageId: string) => {
      const el = document.querySelector<HTMLElement>(
        `.SigmaShell__conversation [data-message-id="${messageId}"]`
      );
      setMenuIndex(null);
      if (key === 'r') {
        onReply(messageId);
        setZone('chat');
        setTimeout(focusComposer, 50);
      } else if (key === 'c') {
        const text = el?.querySelector('.module-message__text')?.textContent ?? '';
        void navigator.clipboard.writeText(text);
      } else if (key === 'f') {
        onForward(messageId);
      } else if (key === 'p') {
        onPin(messageId);
      } else if (key === ' ') {
        if (!messageCanReact(messageId)) {
          return;
        }
        setSelectedMessageId(messageId);
        const own = getOwnReaction(messageId);
        const at = own ? reactionEmoji.indexOf(own) : -1;
        setReactFor({ id: messageId, index: Math.max(at, 0) });
      } else if (key === '.') {
        onInfo(messageId);
      } else {
        onDelete(messageId);
      }
    },
    [onReply, onForward, onDelete, onInfo, onPin, getOwnReaction, reactionEmoji]
  );

  const open = useCallback(
    (id: string) => {
      onOpenConversation(id);
      setZone('chat');
    },
    [onOpenConversation]
  );

  const activateChat = useCallback(
    (i: number) => {
      const t = chatTargets[i];
      if (!t) {
        return;
      }
      if (t.messageId) {
        onGoToMessage(t.id, t.messageId);
        setZone('chat');
      } else {
        setChatScope(false);
        onSearch('');
        open(t.id);
      }
    },
    [chatTargets, onGoToMessage, open, onSearch]
  );

  const startChatSearch = useCallback(() => {
    if (!selectedConversationId) {
      return;
    }
    onSearchInChat(selectedConversationId);
    setChatScope(true);
    setQuery('');
    setZone('list');
    setTimeout(() => searchRef.current?.focus(), 30);
  }, [selectedConversationId, onSearchInChat]);

  // ---- slash commands typed in the composer
  const [slash, setSlash] = useState<string | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashPos, setSlashPos] = useState({ left: 0, bottom: 0 });
  // /mute only when it is not muted yet, /unmute only when it is.
  const currentChat = conversations.find(c => c.id === selectedConversationId);
  const isMuted =
    currentChat?.muteExpiresAt != null &&
    Number(currentChat.muteExpiresAt) > Date.now();
  const matches =
    slash == null
      ? []
      : COMMANDS.filter(
          c =>
            c.name.startsWith(slash.toLowerCase()) &&
            !(c.name === 'mute' && isMuted) &&
            !(c.name === 'unmute' && !isMuted)
        );

  useEffect(() => {
    function onInput(ev: Event) {
      const t = ev.target;
      if (!(t instanceof HTMLElement) || !t.closest('.SigmaShell__conversation .ql-editor')) {
        return;
      }
      const m = /^\/([a-z]*)$/i.exec((t.textContent ?? '').trim());
      if (m) {
        const r = t.getBoundingClientRect();
        setSlashPos({
          left: r.left,
          bottom: Math.max(8, window.innerHeight - r.top + 8),
        });
        setSlash(m[1] ?? '');
        setSlashIndex(0);
      } else {
        setSlash(null);
      }
    }
    document.addEventListener('input', onInput, true);
    return () => document.removeEventListener('input', onInput, true);
  }, []);

  useEffect(() => {
    setSlash(null);
  }, [selectedConversationId]);

  const runCommand = useCallback(
    (name: CommandName) => {
      clearComposer();
      setSlash(null);
      const id = selectedConversationId;
      if (name === 'note') {
        if (ourConversationId) {
          // Wait for Signal to store the now-empty draft before switching,
          // otherwise the old "/note" text comes back with the chat.
          setTimeout(() => {
            onSelectSection('chats');
            open(ourConversationId);
          }, 250);
        }
        return;
      }
      if (name === 'search') {
        startChatSearch();
        return;
      }
      if (!id) {
        return;
      }
      if (name === 'call') {
        onCall(id, false);
      } else if (name === 'video') {
        onCall(id, true);
      } else if (name === 'voice') {
        onVoice(id);
      } else if (name === 'profile') {
        onOpenProfile(id);
      } else if (name === 'attach') {
        const input = document.querySelector<HTMLInputElement>(
          '.SigmaShell__conversation input[data-testid="attachfile-input"]'
        );
        if (input) {
          input.value = '';
          input.click();
        }
      } else if (name === 'mute') {
        onMute(id, true);
      } else if (name === 'unmute') {
        onMute(id, false);
      } else if (name === 'close') {
        leaveChat();
      }
    },
    [selectedConversationId, ourConversationId, startChatSearch, onSelectSection, open, onCall, onVoice, onOpenProfile, onMute, leaveChat]
  );

  // ---- Ctrl+K palette and Ctrl+/ keybindings page
  const [palette, setPalette] = useState<'palette' | 'keys' | 'contacts' | null>(null);

  const closePalette = useCallback(() => {
    setPalette(null);
    if (zone === 'chat') {
      setTimeout(focusComposer, 30);
    }
  }, [zone]);

  const paletteItems = useCallback((): Array<SigmaPaletteItem> => {
    if (palette === 'contacts') {
      return contacts.map(c => ({
        id: `n${c.id}`,
        group: 'Start a chat',
        label: c.title,
        run: () => {
          onSelectSection('chats');
          open(c.id);
        },
      }));
    }
    if (palette === 'keys') {
      return SIGMA_KEYBINDINGS.map((k, i) => ({
        id: `k${i}`,
        group: k.group,
        label: k.desc,
        keys: k.keys,
      }));
    }
    const out: Array<SigmaPaletteItem> = [];
    const chat = selectedConversationId != null;
    const go = (sec: SigmaSection) => () => {
      if (selectedConversationId) {
        onCloseConversation();
      }
      onSelectSection(sec);
      setZone('list');
    };
    if (chat) {
      out.push(
        { id: 'a-call', group: 'This chat', label: 'Voice call', keys: '/call', run: () => runCommand('call') },
        { id: 'a-video', group: 'This chat', label: 'Video call', keys: '/video', run: () => runCommand('video') },
        { id: 'a-voice', group: 'This chat', label: 'Record a voice message', keys: 'Ctrl+M', run: () => runCommand('voice') },
        { id: 'a-profile', group: 'This chat', label: 'Show or hide profile', keys: 'Ctrl+.', run: () => {
          if (profileOpen) { onCloseProfile(); } else if (selectedConversationId) { onOpenProfile(selectedConversationId); }
        } },
        { id: 'a-attach', group: 'This chat', label: 'Attach a file', keys: 'Ctrl+U / Ctrl+A', run: () => runCommand('attach') },
        { id: 'a-mute', group: 'This chat', label: isMuted ? 'Unmute this chat' : 'Mute this chat', keys: isMuted ? '/unmute · M in profile' : '/mute · M in profile', run: () => runCommand(isMuted ? 'unmute' : 'mute') },
        { id: 'a-search', group: 'This chat', label: 'Search in this chat', keys: 'Ctrl+F', run: () => runCommand('search') },
        { id: 'a-close', group: 'This chat', label: 'Close this chat', keys: '/close', run: () => runCommand('close') }
      );
    }
    out.push(
      { id: 's-chats', group: 'Go to', label: 'Chats', keys: 'Ctrl+1', run: go('chats') },
      { id: 's-calls', group: 'Go to', label: 'Calls', keys: 'Ctrl+2', run: go('calls') },
      { id: 's-profile', group: 'Go to', label: 'Profile', keys: 'Ctrl+3', run: go('profile') },
      { id: 's-settings', group: 'Go to', label: 'Settings', keys: 'Ctrl+4', run: go('settings') },
      { id: 's-note', group: 'Go to', label: 'Note to self', keys: 'Ctrl+0', run: () => runCommand('note') },
      { id: 's-new', group: 'Go to', label: 'New chat', keys: 'N', run: () => setPalette('contacts') },
      { id: 's-keys', group: 'Help', label: 'Keybindings', keys: 'Ctrl+/', run: () => setPalette('keys') }
    );
    SETTINGS_ITEMS.forEach((it, i) => {
      out.push({
        id: `set${i}`,
        group: 'Settings',
        label: it.label,
        run: () => {
          if (selectedConversationId) { onCloseConversation(); }
          onSelectSection('settings');
          setHighlights(h => ({ ...h, settings: i }));
          setZone('list');
        },
      });
    });
    PROFILE_ITEMS.forEach((it, i) => {
      out.push({
        id: `prof${i}`,
        group: 'Profile',
        label: it.label,
        run: () => {
          if (selectedConversationId) { onCloseConversation(); }
          onSelectSection('profile');
          setHighlights(h => ({ ...h, profile: i }));
          setZone('list');
        },
      });
    });
    conversations.forEach(c => {
      out.push({
        id: `c${c.id}`,
        group: 'Chats',
        label: c.isMe ? 'Note to self' : c.title,
        run: () => {
          onSelectSection('chats');
          open(c.id);
        },
      });
    });
    return out;
  }, [palette, contacts, selectedConversationId, conversations, isMuted, profileOpen, runCommand, onSelectSection, onCloseConversation, onOpenProfile, onCloseProfile, open]);

  useEffect(() => {
    function onKeyDown(ev: KeyboardEvent) {
      if (palette != null) {
        return; // the palette's own input handles keys
      }
      if (ev.ctrlKey && !ev.altKey && (ev.key === 'k' || ev.key === 'K')) {
        ev.preventDefault();
        ev.stopPropagation();
        setMenuIndex(null);
        setPalette('palette');
        return;
      }
      if (ev.ctrlKey && !ev.altKey && (ev.key === '/' || ev.key === '?')) {
        ev.preventDefault();
        ev.stopPropagation();
        setMenuIndex(null);
        setPalette('keys');
        return;
      }
      // Ctrl+Enter saves the Profile / Settings page you are on.
      if (
        ev.ctrlKey &&
        ev.key === 'Enter' &&
        zone === 'content' &&
        document.querySelector('[aria-modal="true"]') == null
      ) {
        const save = document.querySelector<HTMLButtonElement>(
          '.SigmaShell__embed button[class*="strong-primary"]:not([disabled])'
        );
        if (save) {
          ev.preventDefault();
          ev.stopPropagation();
          save.click();
        }
        return;
      }

      // Full screen, from anywhere.
      if (ev.ctrlKey && ev.shiftKey && !ev.altKey && (ev.key === 'F' || ev.key === 'f')) {
        ev.preventDefault();
        ev.stopPropagation();
        if (call) {
          // During a call: the call screen fills the whole window, and back.
          document.documentElement.classList.toggle('sigma-call-full');
        } else if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else {
          void document.documentElement.requestFullscreen();
        }
        return;
      }

      // Call control: Ctrl+T take, Ctrl+X cut, Ctrl+M mute, Ctrl+E camera,
      // Ctrl+S call settings, Ctrl+P participants. Works in every section.
      if (call && ev.ctrlKey && !ev.altKey) {
        const k = ev.key.toLowerCase();
        let handled = true;
        if (k === 't' && call.ringing) {
          onAcceptCall(ev.shiftKey ? false : call.video);
        } else if (k === 'x' && !ev.shiftKey) {
          onCutCall();
        } else if (!call.ringing && !ev.shiftKey && k === 'm') {
          onToggleMute();
        } else if (!call.ringing && !ev.shiftKey && k === 'e') {
          onToggleCamera();
        } else if (!call.ringing && !ev.shiftKey && k === 's') {
          onToggleCallSettings();
        } else if (!call.ringing && !ev.shiftKey && k === 'p') {
          onToggleParticipants();
        } else {
          handled = false;
        }
        if (handled) {
          ev.preventDefault();
          ev.stopPropagation();
          return;
        }
      }

      // Ctrl shortcuts work everywhere, even while typing.
      if (ev.ctrlKey && !ev.altKey && !ev.shiftKey) {
        if (ev.key === '0' || ev.code === 'Digit0') {
          if (ourConversationId) {
            ev.preventDefault();
            ev.stopPropagation();
            onSelectSection('chats');
            open(ourConversationId);
          }
          return;
        }
        if (ev.key === 'f' || ev.key === 'F') {
          if (selectedConversationId) {
            ev.preventDefault();
            ev.stopPropagation();
            startChatSearch();
          }
          return;
        }
        if (ev.key === 'n' || ev.key === 'N') {
          ev.preventDefault();
          ev.stopPropagation();
          setMenuIndex(null);
          setPalette('contacts');
          return;
        }
        if (ev.key === ',') {
          ev.preventDefault();
          onSelectSection('settings');
          setZone('menu');
          return;
        }
        if ((ev.key >= '1' && ev.key <= '4') || /^Digit[1-4]$/.test(ev.code)) {
          const digit = ev.key >= '1' && ev.key <= '4' ? Number(ev.key) : Number(ev.code.slice(5));
          const target = SECTIONS[digit - 1];
          if (target) {
            ev.preventDefault();
            ev.stopPropagation();
            (document.activeElement as HTMLElement | null)?.blur();
            if (selectedConversationId) {
              onCloseConversation();
            }
            onSelectSection(target.id);
            setZone('list');
          }
          return;
        }
        if (ev.key === 'm' || ev.key === 'M') {
          if (selectedConversationId) {
            ev.preventDefault();
            runCommand('voice');
          }
          return;
        }
        if (ev.key === '.') {
          if (selectedConversationId) {
            ev.preventDefault();
            if (profileOpen) {
              onCloseProfile();
              setTimeout(focusComposer, 50);
            } else {
              // Take the focus out of the composer so M and B work.
              (document.activeElement as HTMLElement | null)?.blur();
              onOpenProfile(selectedConversationId);
            }
          }
          return;
        }
      }
      if (ev.ctrlKey || ev.altKey || ev.metaKey) {
        return;
      }

      // ---- picture viewer open: Esc, arrows and Ctrl+S are Signal's own.
      // We add S = save, F = forward, and Enter = close when no button has focus.
      const lightbox = document.getElementById('lightbox');
      if (lightbox) {
        const k = ev.key.toLowerCase();
        const click = (sel: string) =>
          document.querySelector<HTMLElement>(sel)?.click();
        if (k === 's') {
          ev.preventDefault();
          ev.stopPropagation();
          click('.Lightbox__button--save');
        } else if (k === 'f') {
          ev.preventDefault();
          ev.stopPropagation();
          click('.Lightbox__button--forward');
        } else if (
          ev.key === 'Enter' &&
          !(ev.target instanceof HTMLButtonElement)
        ) {
          ev.preventDefault();
          ev.stopPropagation();
          click('.Lightbox__button--close');
        }
        return;
      }

      // ---- the search bar holds the keys while it is focused
      if (ev.target === searchRef.current) {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          setQuery('');
          searchRef.current?.blur();
          if (chatScope) {
            setChatScope(false);
            onSearch('');
            if (selectedConversationId) {
              setZone('chat');
              setTimeout(focusComposer, 30);
              return;
            }
          }
          setZone('list');
        } else if (
          ev.key === 'ArrowLeft' &&
          searchRef.current?.selectionStart === 0 &&
          searchRef.current?.selectionEnd === 0
        ) {
          ev.preventDefault();
          ev.stopPropagation();
          setQuery('');
          searchRef.current?.blur();
          if (chatScope) {
            setChatScope(false);
            onSearch('');
          }
          setZone(selectedConversationId && chatScope ? 'chat' : 'menu');
          if (selectedConversationId && chatScope) {
            setTimeout(focusComposer, 30);
          }
        } else if (ev.key === 'ArrowDown' || ev.key === 'Enter') {
          ev.preventDefault();
          ev.stopPropagation();
          searchRef.current?.blur();
          setZone('list');
          setHighlight(0);
          if (ev.key === 'Enter' && section === 'chats') {
            activateChat(0);
          }
        }
        return;
      }

      // Before you enter the right-hand page, its fields must not hold the keys.
      const typing =
        (zone === 'menu' || zone === 'list') ? false : isTyping(ev.target);
      const modalOpen = document.querySelector('[aria-modal="true"]') != null;

      // ---- C cancels a voice recording, while recording and afterwards
      if (
        (isRecording || hasVoiceDraft) &&
        selectedConversationId &&
        !modalOpen &&
        (zone === 'chat' || zone === 'messages') &&
        (ev.key === 'c' || ev.key === 'C')
      ) {
        ev.preventDefault();
        ev.stopPropagation();
        onCancelRecording();
        return;
      }

      // ---- profile panel: M mute, B block, I nickname
      if (
        profileOpen &&
        selectedConversationId &&
        !modalOpen &&
        !typing &&
        (ev.key === 'm' || ev.key === 'M' || ev.key === 'b' || ev.key === 'B' || ev.key === 'i' || ev.key === 'I')
      ) {
        ev.preventDefault();
        ev.stopPropagation();
        if (ev.key.toLowerCase() === 'm') {
          onMute(selectedConversationId, !isMuted);
        } else if (ev.key.toLowerCase() === 'i') {
          onNickname(selectedConversationId);
        } else {
          const labels = [
            i18n('icu:ConversationDetailsActions--block-group'),
            i18n('icu:ConversationDetailsActions--unblock-group'),
            i18n('icu:MessageRequests--block'),
            i18n('icu:MessageRequests--unblock'),
          ];
          // The row's clickable part is a hidden button labelled by its text.
          const row = Array.from(
            document.querySelectorAll<HTMLElement>(
              '.SigmaShell__conversation [aria-labelledby]'
            )
          ).find(el => {
            const id = el.getAttribute('aria-labelledby');
            const label = id ? document.getElementById(id) : null;
            return labels.includes((label?.textContent ?? '').trim());
          });
          row?.click();
        }
        return;
      }

      // ---- message action menu
      if (zone === 'messages' && menuIndex != null && selectedMessageId) {
        ev.preventDefault();
        ev.stopPropagation();
        if (ev.key === 'Escape') {
          setMenuIndex(null);
        } else if (ev.key === 'ArrowDown') {
          setMenuIndex(Math.min(menuIndex + 1, menuActions.length - 1));
        } else if (ev.key === 'ArrowUp') {
          setMenuIndex(Math.max(menuIndex - 1, 0));
        } else if (ev.key === 'Enter') {
          const a = menuActions[menuIndex];
          if (a) {
            runAction(a.key, selectedMessageId);
          }
        } else {
          const a = menuActions.find(x => x.key === ev.key.toLowerCase());
          if (a) {
            runAction(a.key, selectedMessageId);
          }
        }
        return;
      }

      // ---- a panel is open over the chat (message info, contact profile):
      // ← or Esc closes it and the focus goes back to where it was.
      if (
        profileOpen &&
        selectedConversationId &&
        !modalOpen &&
        !typing &&
        zone !== 'menu' &&
        zone !== 'list' &&
        (ev.key === 'ArrowLeft' || ev.key === 'Escape')
      ) {
        ev.preventDefault();
        ev.stopPropagation();
        onCloseProfile();
        if (selectedMessageId) {
          setZone('messages');
        } else {
          setZone('chat');
          setTimeout(focusComposer, 80);
        }
        return;
      }

      // ---- emoji picker: ← → or 1-9 move, Enter picks, Esc / Space close.
      // The last slot is "+": Enter on it, or the + key, opens the full emoji list.
      if (reactFor) {
        if (reactFor.more) {
          // Signal's panel handles arrows / Enter / Esc. We only add: typing
          // jumps to the search bar, and ↓ / Enter in it goes back to the emojis.
          const t = ev.target;
          const inInput = t instanceof HTMLInputElement;
          if (
            !inInput &&
            ev.key.length === 1 &&
            ev.key !== ' ' &&
            !ev.ctrlKey &&
            !ev.metaKey &&
            !ev.altKey
          ) {
            emojiSearchInput()?.focus(); // the character is then typed there
          } else if (inInput && (ev.key === 'ArrowDown' || ev.key === 'Enter')) {
            ev.preventDefault();
            ev.stopPropagation();
            focusFirstEmoji();
          }
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        const n = reactionEmoji.length + 1;
        if (ev.key === 'Escape') {
          setReactFor(null);
        } else if (ev.key === 'ArrowRight') {
          setReactFor({ ...reactFor, index: (reactFor.index + 1) % n });
        } else if (ev.key === 'ArrowLeft') {
          setReactFor({ ...reactFor, index: (reactFor.index + n - 1) % n });
        } else if (ev.key === 'Enter') {
          if (reactFor.index >= reactionEmoji.length) {
            setReactFor({ ...reactFor, more: true });
          } else {
            onReact(reactFor.id, reactFor.index);
            setReactFor(null);
          }
        } else if (ev.key === '+') {
          setReactFor({ ...reactFor, more: true });
        } else if (ev.key === ' ') {
          setReactFor(null);
        } else if (/^[1-9]$/.test(ev.key) && Number(ev.key) <= reactionEmoji.length) {
          setReactFor({ ...reactFor, index: Number(ev.key) - 1 });
        }
        return;
      }

      // ---- / searches, n starts a chat
      if (
        !typing &&
        !modalOpen &&
        (zone === 'menu' || zone === 'list' || zone === 'messages')
      ) {
        if (ev.key === '/') {
          ev.preventDefault();
          ev.stopPropagation();
          if (zone === 'messages') {
            startChatSearch();
          } else {
            setZone('list');
            setTimeout(() => searchRef.current?.focus(), 0);
          }
          return;
        }
        if (ev.key === 'n' || ev.key === 'N') {
          ev.preventDefault();
          ev.stopPropagation();
          setPalette('contacts');
          return;
        }
      }

      // ---- viewing mode: moving through messages
      if (zone === 'messages') {
        if (modalOpen) {
          return;
        }
        const els = messageEls();
        const idx = els.findIndex(
          el => el.getAttribute('data-message-id') === selectedMessageId
        );
        const pick = (i: number) => {
          const id = els[i]?.getAttribute('data-message-id');
          if (id) {
            setSelectedMessageId(id);
          }
        };
        if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          ev.stopPropagation();
          pick(Math.max(idx - 1, 0));
        } else if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          ev.stopPropagation();
          if (idx >= els.length - 1) {
            setSelectedMessageId(null);
            setZone('chat');
            focusComposer();
          } else {
            pick(idx + 1);
          }
        } else if (ev.key === 'ArrowRight') {
          // → opens the action list of the selected message
          ev.preventDefault();
          ev.stopPropagation();
          const el = els[idx];
          if (el && menuActions.length > 0) {
            const r = el.getBoundingClientRect();
            const h = menuActions.length * 34 + 10;
            const below = r.bottom + 4;
            const y =
              below + h <= window.innerHeight - 8
                ? below
                : Math.max(8, r.top - h - 4);
            setMenuPos({
              x: Math.max(8, Math.min(r.left + 24, window.innerWidth - 220)),
              y: Math.min(y, window.innerHeight - h - 8),
            });
            setMenuIndex(0);
          }
        } else if (ev.key === 'Enter') {
          ev.preventDefault();
          ev.stopPropagation();
          const el = els[idx];
          const media =
            el?.querySelector<HTMLElement>(
              'button.module-image__border-overlay--with-click-handler'
            ) ??
            el?.querySelector<HTMLElement>(
              '.module-image, .module-image__image, .module-message__img-attachment'
            );
          const link =
            el?.querySelector<HTMLElement>('.module-message__link-preview') ??
            el?.querySelector<HTMLElement>(
              '.module-message__text a[href], .module-message__text a.MessageTextRenderer__formatting--link'
            ) ??
            null;
          const viewOnceReady = el?.querySelector(
            '.module-message__tap-to-view__icon--ready'
          );
          if (el && !isRealMessage(el)) {
            // Call events, date rows, ...: Enter expands / collapses them.
            el.querySelector<HTMLElement>('button, [role="button"]')?.click();
          } else if (viewOnceReady && selectedMessageId && !ev.shiftKey) {
            // View-once photo / video: opens once, then it is gone.
            onViewOnce(selectedMessageId);
          } else if (link && !media && !ev.shiftKey) {
            // Enter opens the link (preview card first, else the first link in the text)
            link.click();
          } else if (media && !ev.shiftKey) {
            // Enter opens the picture; Shift+Enter opens the action list instead
            media.click();
          } else if (el) {
            const r = el.getBoundingClientRect();
            // Room for the whole menu: below the message, or above it if needed.
            const h = menuActions.length * 34 + 10;
            const below = r.bottom + 4;
            const y =
              below + h <= window.innerHeight - 8
                ? below
                : Math.max(8, r.top - h - 4);
            setMenuPos({
              x: Math.max(8, Math.min(r.left + 24, window.innerWidth - 220)),
              y: Math.min(y, window.innerHeight - h - 8),
            });
            setMenuIndex(0);
          }
        } else if (
          selectedMessageId &&
          menuActions.some(a => a.key === ev.key.toLowerCase())
        ) {
          ev.preventDefault();
          ev.stopPropagation();
          const a = menuActions.find(x => x.key === ev.key.toLowerCase());
          if (a) {
            runAction(a.key, selectedMessageId);
          }
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          setSelectedMessageId(null);
          setZone('chat');
          focusComposer();
        } else if (ev.key === 'ArrowLeft') {
          ev.preventDefault();
          ev.stopPropagation();
          leaveChat();
        }
        return;
      }

      // ---- writing mode
      if (zone === 'chat' && section === 'chats') {
        if (modalOpen) {
          return;
        }
        if (slash != null && matches.length > 0) {
          const consume = () => {
            ev.preventDefault();
            ev.stopPropagation();
          };
          if (ev.key === 'ArrowDown') {
            consume();
            setSlashIndex(Math.min(slashIndex + 1, matches.length - 1));
            return;
          }
          if (ev.key === 'ArrowUp') {
            consume();
            setSlashIndex(Math.max(slashIndex - 1, 0));
            return;
          }
          if (ev.key === 'Enter' || ev.key === 'Tab') {
            consume();
            const c = matches[Math.min(slashIndex, matches.length - 1)];
            if (c) {
              runCommand(c.name);
            }
            return;
          }
          if (ev.key === 'Escape') {
            consume();
            clearComposer();
            setSlash(null);
            return;
          }
        }
        if (ev.key === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          if (profileOpen) {
            onCloseProfile();
            return;
          }
          // First Esc cancels a pending reply; the next one leaves the chat.
          if (document.querySelector('.SigmaShell__conversation .quote-wrapper')) {
            onClearQuote();
            return;
          }
          leaveChat();
          return;
        }
        if (ev.key === 'ArrowLeft' && (isComposerEmpty(ev.target) || !typing)) {
          ev.preventDefault();
          ev.stopPropagation();
          leaveChat();
          return;
        }
        if (ev.key === 'ArrowUp' && isComposerEmpty(ev.target)) {
          const els = messageEls();
          const last = els[els.length - 1]?.getAttribute('data-message-id');
          if (last) {
            ev.preventDefault();
            ev.stopPropagation();
            (document.activeElement as HTMLElement | null)?.blur();
            setSelectedMessageId(last);
            setZone('messages');
          }
        }
        return;
      }

      // ---- inside an embedded page (Profile / Settings)
      if (zone === 'content') {
        if (modalOpen) {
          return;
        }
        if (usesArrows(ev.target) && ev.key !== 'Escape') {
          return;
        }
        if (ev.key === 'Escape' || (ev.key === 'ArrowLeft' && !typing)) {
          ev.preventDefault();
          ev.stopPropagation();
          (document.activeElement as HTMLElement | null)?.blur();
          setZone('list');
        } else if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          ev.stopPropagation();
          focusFrom(1);
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          ev.stopPropagation();
          focusFrom(-1);
        }
        return;
      }

      if (typing) {
        return;
      }

      const idx = SECTIONS.findIndex(s => s.id === section);

      if (zone === 'menu') {
        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          onSelectSection(
            SECTIONS[Math.min(idx + 1, SECTIONS.length - 1)]?.id ?? 'chats'
          );
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          onSelectSection(SECTIONS[Math.max(idx - 1, 0)]?.id ?? 'chats');
        } else if (ev.key === 'ArrowRight' || ev.key === 'Enter') {
          ev.preventDefault();
          setZone('list');
        } else {
          const hit = SECTIONS.find(
            x => x.label[x.at]?.toLowerCase() === ev.key.toLowerCase()
          );
          if (hit) {
            ev.preventDefault();
            onSelectSection(hit.id);
          }
        }
        return;
      }

      if (zone === 'list') {
        if (ev.key === 'Escape' && (query !== '' || chatScope)) {
          ev.preventDefault();
          ev.stopPropagation();
          setQuery('');
          if (chatScope) {
            setChatScope(false);
            onSearch('');
          }
          return;
        }
        if (modalOpen) {
          return;
        }
        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          setHighlight(Math.min(clamped + 1, rows.length - 1));
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          setHighlight(Math.max(clamped - 1, 0));
        } else if (ev.key === 'ArrowLeft') {
          ev.preventDefault();
          setZone('menu');
        } else if (section === 'chats') {
          if (ev.key === 'ArrowRight' || ev.key === 'Enter') {
            ev.preventDefault();
            activateChat(clamped);
          }
        } else if (section === 'calls') {
          const call = shownCalls[clamped];
          if (!call) {
            return;
          }
          const k = ev.key.toLowerCase();
          if (ev.key === 'Enter') {
            ev.preventDefault();
            onCall(call.conversationId, call.video);
          } else if (k === 'c') {
            ev.preventDefault();
            onCall(call.conversationId, false);
          } else if (k === 'v') {
            ev.preventDefault();
            onCall(call.conversationId, true);
          } else if (k === 'm') {
            ev.preventDefault();
            onSelectSection('chats');
            open(call.conversationId);
          }
        } else if (ev.key === 'ArrowRight' || ev.key === 'Enter') {
          // Profile / Settings: move into the page on the right.
          ev.preventDefault();
          setZone('content');
          setTimeout(() => focusFirstInEmbed(), 60);
        }
      }
    }
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [
    zone,
    section,
    conversations,
    calls,
    rows.length,
    clamped,
    selectedConversationId,
    selectedMessageId,
    menuIndex,
    profileOpen,
    onSelectSection,
    onCloseConversation,
    onOpenProfile,
    onCloseProfile,
    onCall,
    open,
    leaveChat,
    runAction,
    onClearQuote,
    setHighlight,
    slash,
    slashIndex,
    matches,
    runCommand,
    palette,
    profileOpen,
    isMuted,
    onMute,
    i18n,
    isRecording,
    hasVoiceDraft,
    onCancelRecording,
    onNickname,
    startChatSearch,
    activateChat,
    chatScope,
    query,
    onSearch,
    ourConversationId,
    shownCalls,
    chatTargets,
    call,
    onAcceptCall,
    onCutCall,
    onToggleMute,
    onToggleCamera,
    onToggleCallSettings,
    onToggleParticipants,
    reactFor,
    reactionEmoji,
    onReact,
    onReactWith,
    selectedMessageId,
    onViewOnce,
    menuActions,
    selectedViewOnce,
    selectedDeleted,
    onCloseProfile,
  ]);

  function menuRow(s: (typeof SECTIONS)[number]): JSX.Element {
    const selected = s.id === section;
    const focused = zone === 'menu';
    return (
      <button
        key={s.id}
        type="button"
        className={`SigmaShell__row ${
          selected ? (focused ? 'SigmaShell__row--focus' : 'SigmaShell__row--sel') : ''
        }`}
        onClick={() => {
          if (s.id === 'chats') {
            onCloseConversation();
          }
          onSelectSection(s.id);
          setZone('menu');
        }}
      >
        <span className="SigmaShell__label">
          {s.label.slice(0, s.at)}
          <u>{s.label[s.at]}</u>
          {s.label.slice(s.at + 1)}
        </span>
        {s.id === 'chats' && unreadChats > 0 ? (
          <span className="SigmaShell__badge">{unreadChats}</span>
        ) : null}
        <span className="SigmaShell__arrow">›</span>
      </button>
    );
  }

  const sectionTitle = SECTIONS.find(x => x.id === section)?.label ?? '';

  // The big area on the right stays empty while the focus is on the menu.
  let right: ReactNode = null;
  if (zone !== 'menu') {
    if (section === 'chats') {
      right = selectedConversationId ? (
        <div
          key={selectedConversationId}
          id={`conversation-${selectedConversationId}`}
          className="SigmaShell__conversation"
          onMouseDownCapture={ev => {
            // A click on a message selects it the Sigma way (orange border).
            const t = ev.target as HTMLElement;
            if (t.closest('.ql-editor, .CompositionArea')) {
              return;
            }
            const id = t
              .closest('[data-message-id]')
              ?.getAttribute('data-message-id');
            if (id) {
              setSelectedMessageId(id);
              setZone('messages');
            }
          }}
          onFocusCapture={ev => {
            const t = ev.target as HTMLElement;
            const inComposer = t.closest('.ql-editor, .CompositionArea') != null;
            if (
              zone === 'messages' &&
              inComposer &&
              Date.now() - messagesSince.current < 2000
            ) {
              // late automatic focus of the composer: stay on the messages
              t.blur();
              return;
            }
            const id = inComposer
              ? null
              : t.closest('[data-message-id]')?.getAttribute('data-message-id');
            if (id) {
              // Signal's own focus ring (grey) is not used: select, then drop focus
              setSelectedMessageId(id);
              setZone('messages');
              requestAnimationFrame(() => t.blur());
              return;
            }
            setZone('chat');
          }}
        >
          {renderConversationView(selectedConversationId)}
        </div>
      ) : chatTargets[clamped] ? (
        <Preview
          conversationId={chatTargets[clamped].id}
          loadPreview={loadPreview}
        />
      ) : null;
    } else if (section === 'calls') {
      right = (
        <CallDetail call={highlightedCall} calls={calls} i18n={i18n} />
      );
    } else {
      right = (
        <div
          className="SigmaShell__embed"
          onMouseDownCapture={() => setZone('content')}
          onFocusCapture={ev => {
            if (zone === 'list') {
              (ev.target as HTMLElement).blur();
            }
          }}
        >
          {renderSettingsTab()}
        </div>
      );
    }
  }

  return (
    <div className="SigmaShell">
      <div className="SigmaShell__col SigmaShell__col--menu">
        <div className="SigmaShell__title">Sigma67</div>
        {SECTIONS.map(menuRow)}
      </div>
      <div className="SigmaShell__col SigmaShell__col--list" ref={listRef}>
        <div className="SigmaShell__title">{sectionTitle}</div>
        <div className="SigmaShell__search">
          <input
            ref={searchRef}
            className="SigmaShell__search-input"
            spellCheck={false}
            placeholder={
              chatScope && searchScope
                ? `Search in ${searchScope}`
                : 'Search  ( / )'
            }
            value={query}
            onChange={e => setQuery(e.target.value)}
            onFocus={() => setZone('list')}
          />
        </div>
        {rows.map((r, i) => {
          const highlighted = i === clamped;
          const focused = zone === 'list';
          return (
            <button
              key={r.key}
              type="button"
              data-highlighted={highlighted}
              className={`SigmaShell__row ${
                r.avatar ? 'SigmaShell__row--two' : ''
              } ${
                highlighted
                  ? focused
                    ? 'SigmaShell__row--focus'
                    : 'SigmaShell__row--sel'
                  : ''
              }`}
              onClick={() => {
                setHighlight(i);
                if (section === 'chats') {
                  activateChat(i);
                } else {
                  setZone('list');
                }
              }}
            >
              {r.avatar ? (
                <SigmaAvatar
                  conversation={r.avatar.conversation}
                  title={r.avatar.title}
                  size={AvatarSize.THIRTY_TWO}
                  i18n={i18n}
                />
              ) : null}
              <span className="SigmaShell__text">
                <span className="SigmaShell__name">{r.label}</span>
                {r.sub ? (
                  <span
                    className={`SigmaShell__sub ${
                      r.danger ? 'SigmaShell__missed' : ''
                    }`}
                  >
                    {r.sub}
                  </span>
                ) : null}
              </span>
              {r.badge ? (
                <span
                  className={`SigmaShell__badge ${
                    r.danger ? 'SigmaShell__missed' : ''
                  }`}
                >
                  {r.badge}
                </span>
              ) : null}
              {!r.avatar ? <span className="SigmaShell__arrow">›</span> : null}
            </button>
          );
        })}
      </div>
      <div className="SigmaShell__chat">
        {call ? (
          <div
            className={`SigmaCallBar ${call.ringing ? 'SigmaCallBar--ringing' : ''}`}
          >
            <span className="SigmaCallBar__text">
              <span className="SigmaCallBar__state">
                {call.ringing
                  ? call.video
                    ? 'Incoming video call'
                    : 'Incoming call'
                  : 'In call'}
              </span>
              <span className="SigmaCallBar__name">{call.title}</span>
              {!call.ringing && call.muted ? (
                <span className="SigmaCallBar__flag">muted</span>
              ) : null}
            </span>
            {call.ringing ? (
              <>
                <button type="button" className="SigmaCallBar__btn SigmaCallBar__btn--go" onClick={() => onAcceptCall(call.video)}>
                  <u>T</u>ake <kbd>^T</kbd>
                </button>
                {call.video ? (
                  <button type="button" className="SigmaCallBar__btn" onClick={() => onAcceptCall(false)}>
                    Audio only <kbd>^⇧T</kbd>
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <button type="button" className="SigmaCallBar__btn" onClick={onToggleMute}>
                  <u>M</u>{call.muted ? 'ic on' : 'ute'} <kbd>^M</kbd>
                </button>
                <button type="button" className="SigmaCallBar__btn" onClick={onToggleCamera}>
                  Camera {call.cameraOn ? 'off' : 'on'} <kbd>^E</kbd>
                </button>
                <button type="button" className="SigmaCallBar__btn" onClick={onToggleCallSettings}>
                  <u>S</u>ettings <kbd>^S</kbd>
                </button>
              </>
            )}
            <button type="button" className="SigmaCallBar__btn SigmaCallBar__btn--cut" onClick={onCutCall}>
              Cut <kbd>^X</kbd>
            </button>
          </div>
        ) : null}
        <div className="SigmaShell__right" ref={rightRef}>
          {right}
        </div>
      </div>
      {palette != null ? (
        <SigmaPalette
          key={palette}
          mode={palette}
          items={paletteItems()}
          onClose={closePalette}
        />
      ) : null}
      {slash != null && matches.length > 0 && zone === 'chat' ? (
        <div
          className="SigmaShell__menu SigmaShell__cmds"
          style={{ left: slashPos.left, bottom: slashPos.bottom, top: 'auto' }}
        >
          {matches.map((c, i) => (
            <div
              key={c.name}
              className={`SigmaShell__menu-row ${
                i === Math.min(slashIndex, matches.length - 1)
                  ? 'SigmaShell__menu-row--focus'
                  : ''
              }`}
            >
              <span className="SigmaShell__cmd-name">/{c.name}</span>
              <span className="SigmaShell__cmd-desc">{c.desc}</span>
            </div>
          ))}
        </div>
      ) : null}
      {reactFor ? (
        <ReactPicker
          messageId={reactFor.id}
          index={reactFor.index}
          emoji={reactionEmoji}
          own={getOwnReaction(reactFor.id)}
          more={Boolean(reactFor.more)}
          // functional update: closing the list right after a pick must not
          // bring the quick row back
          onMoreChange={more =>
            setReactFor(cur => (cur ? { ...cur, more } : cur))
          }
          onPick={i => {
            if (i >= reactionEmoji.length) {
              setReactFor(cur => (cur ? { ...cur, more: true } : cur));
              return;
            }
            onReact(reactFor.id, i);
            setReactFor(null);
          }}
          onPickEmoji={emoji => {
            onReactWith(reactFor.id, emoji);
            setReactFor(null);
          }}
        />
      ) : null}
      {menuIndex != null ? (
        <div
          className="SigmaShell__menu"
          style={{ left: menuPos.x, top: menuPos.y }}
        >
          {menuActions.map((a, i) => (
            <div
              key={a.key}
              className={`SigmaShell__menu-row ${
                i === menuIndex ? 'SigmaShell__menu-row--focus' : ''
              }`}
            >
              {a.key === 'p' && selectedMessageId && getPinState(selectedMessageId) === 'unpin' ? (
                <>
                  Un<u>p</u>in
                </>
              ) : (
                <>
                  {a.first ? <u>{a.first}</u> : null}
                  {a.label}
                </>
              )}
              {a.hint ? (
                <span className="SigmaShell__menu-hint">{a.hint}</span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
