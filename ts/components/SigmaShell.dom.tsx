// Sigma: column-based, keyboard-first shell replacing Signal's NavTabs + LeftPane.
// SPDX-License-Identifier: AGPL-3.0-only

import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX, ReactNode } from 'react';

import { Avatar, AvatarSize } from './Avatar.dom.tsx';
import type { ConversationType } from '../state/ducks/conversations.preload.ts';
import type { LocalizerType } from '../types/Util.std.ts';

export type SigmaSection = 'chats' | 'calls' | 'profile' | 'settings';

const SECTIONS: ReadonlyArray<{ id: SigmaSection; label: string }> = [
  { id: 'chats', label: 'Chats' },
  { id: 'calls', label: 'Calls' },
  { id: 'profile', label: 'Profile' },
  { id: 'settings', label: 'Settings' },
];

type Zone = 'menu' | 'list' | 'chat' | 'messages';

export type SigmaPreviewMessage = Readonly<{
  id: string;
  outgoing: boolean;
  text: string;
}>;

const ACTIONS = [
  { key: 'r', label: 'eply', first: 'R' },
  { key: 'c', label: 'opy', first: 'C' },
  { key: 'f', label: 'orward', first: 'F' },
  { key: 'd', label: 'elete', first: 'D' },
] as const;
type ActionKey = (typeof ACTIONS)[number]['key'];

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
  onForward: (messageId: string) => void;
  onDelete: (messageId: string) => void;
  loadPreview: (conversationId: string) => Promise<ReadonlyArray<SigmaPreviewMessage>>;
  renderConversationView: (id: string) => JSX.Element;
  renderCallsTab: () => ReactNode;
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
  onForward,
  onDelete,
  loadPreview,
  renderConversationView,
  renderCallsTab,
  renderSettingsTab,
}: SigmaShellProps): JSX.Element {
  const [zone, setZone] = useState<Zone>(
    selectedConversationId ? 'chat' : 'menu'
  );
  const [highlight, setHighlight] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [menuIndex, setMenuIndex] = useState<number | null>(null);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Keep the highlight on the open chat when it changes elsewhere.
  useEffect(() => {
    if (!selectedConversationId) {
      return;
    }
    const idx = conversations.findIndex(c => c.id === selectedConversationId);
    if (idx >= 0) {
      setHighlight(idx);
    }
  }, [selectedConversationId, conversations]);

  const clamped = Math.min(highlight, Math.max(conversations.length - 1, 0));

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      '[data-highlighted="true"]'
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [clamped, zone]);

  useEffect(() => {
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
  }, [zone, selectedMessageId, menuIndex]);

  const leaveChat = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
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
      } else {
        onDelete(messageId);
      }
    },
    [onReply, onForward, onDelete]
  );

  const open = useCallback(
    (id: string) => {
      onOpenConversation(id);
      setZone('chat');
    },
    [onOpenConversation]
  );

  useEffect(() => {
    function onKeyDown(ev: KeyboardEvent) {
      // Ctrl shortcuts work everywhere, even while typing.
      if (ev.ctrlKey && !ev.altKey && !ev.shiftKey) {
        if (ev.key === '0') {
          const me = conversations.find(c => c.isMe);
          if (me) {
            ev.preventDefault();
            onSelectSection('chats');
            open(me.id);
          }
          return;
        }
        if (ev.key === ',') {
          ev.preventDefault();
          onSelectSection('settings');
          setZone('menu');
          return;
        }
        if (ev.key === '.') {
          if (selectedConversationId) {
            ev.preventDefault();
            if (profileOpen) {
              onCloseProfile();
            } else {
              onOpenProfile(selectedConversationId);
            }
          }
          return;
        }
      }
      if (ev.ctrlKey || ev.altKey || ev.metaKey) {
        return;
      }

      const typing = isTyping(ev.target);
      const modalOpen = document.querySelector('[aria-modal="true"]') != null;

      // ---- message action menu
      if (zone === 'messages' && menuIndex != null && selectedMessageId) {
        ev.preventDefault();
        ev.stopPropagation();
        if (ev.key === 'Escape') {
          setMenuIndex(null);
        } else if (ev.key === 'ArrowDown') {
          setMenuIndex(Math.min(menuIndex + 1, ACTIONS.length - 1));
        } else if (ev.key === 'ArrowUp') {
          setMenuIndex(Math.max(menuIndex - 1, 0));
        } else if (ev.key === 'Enter') {
          const a = ACTIONS[menuIndex];
          if (a) {
            runAction(a.key, selectedMessageId);
          }
        } else {
          const a = ACTIONS.find(x => x.key === ev.key.toLowerCase());
          if (a) {
            runAction(a.key, selectedMessageId);
          }
        }
        return;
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
        } else if (ev.key === 'Enter') {
          ev.preventDefault();
          ev.stopPropagation();
          const el = els[idx];
          const media = el?.querySelector<HTMLElement>(
            '.module-image, .module-image__image, .module-message__img-attachment'
          );
          if (media) {
            media.click();
          } else if (el) {
            const r = el.getBoundingClientRect();
            setMenuPos({
              x: Math.max(8, Math.min(r.left + 24, window.innerWidth - 220)),
              y: Math.max(8, Math.min(r.bottom + 4, window.innerHeight - 160)),
            });
            setMenuIndex(0);
          }
        } else if (ev.key.toLowerCase() === 'r' && selectedMessageId) {
          ev.preventDefault();
          ev.stopPropagation();
          runAction('r', selectedMessageId);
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
        if (ev.key === 'Escape') {
          if (profileOpen) {
            ev.preventDefault();
            ev.stopPropagation();
            onCloseProfile();
            return;
          }
          ev.preventDefault();
          ev.stopPropagation();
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
      if (typing) {
        return;
      }

      const idx = SECTIONS.findIndex(s => s.id === section);

      if (zone === 'menu') {
        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          onSelectSection(SECTIONS[Math.min(idx + 1, SECTIONS.length - 1)]?.id ?? 'chats');
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          onSelectSection(SECTIONS[Math.max(idx - 1, 0)]?.id ?? 'chats');
        } else if (ev.key === 'ArrowRight' || ev.key === 'Enter') {
          ev.preventDefault();
          if (section === 'chats') {
            setZone('list');
          }
        }
        return;
      }

      if (zone === 'list') {
        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          setHighlight(Math.min(clamped + 1, conversations.length - 1));
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          setHighlight(Math.max(clamped - 1, 0));
        } else if (ev.key === 'ArrowRight' || ev.key === 'Enter') {
          ev.preventDefault();
          const c = conversations[clamped];
          if (c) {
            open(c.id);
          }
        } else if (ev.key === 'ArrowLeft') {
          ev.preventDefault();
          setZone('menu');
        }
      }
    }
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [
    zone,
    section,
    conversations,
    clamped,
    selectedConversationId,
    selectedMessageId,
    menuIndex,
    profileOpen,
    onSelectSection,
    onOpenProfile,
    onCloseProfile,
    open,
    leaveChat,
    runAction,
    onClearQuote,
  ]);

  // Leaving the chats section closes nothing, but menu focus is implied.
  useEffect(() => {
    if (section !== 'chats' && zone === 'list') {
      setZone('menu');
    }
  }, [section, zone]);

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
          onSelectSection(s.id);
          setZone('menu');
        }}
      >
        <span className="SigmaShell__label">{s.label}</span>
        {s.id === 'chats' && unreadChats > 0 ? (
          <span className="SigmaShell__badge">{unreadChats}</span>
        ) : null}
        <span className="SigmaShell__arrow">›</span>
      </button>
    );
  }

  let content: ReactNode;
  if (section === 'chats') {
    content = (
      <>
        <div className="SigmaShell__col SigmaShell__col--list" ref={listRef}>
          <div className="SigmaShell__title">Chats</div>
          {conversations.map((c, i) => {
            const highlighted = i === clamped;
            const focused = zone === 'list';
            const preview = previewOf(c);
            return (
              <button
                key={c.id}
                type="button"
                data-highlighted={highlighted}
                className={`SigmaShell__row SigmaShell__row--two ${
                  highlighted
                    ? focused
                      ? 'SigmaShell__row--focus'
                      : 'SigmaShell__row--sel'
                    : ''
                }`}
                onClick={() => {
                  setHighlight(i);
                  open(c.id);
                }}
              >
                <Avatar
                  avatarUrl={c.avatarUrl}
                  avatarPlaceholderGradient={c.avatarPlaceholderGradient}
                  badge={undefined}
                  color={c.color}
                  conversationType={c.type}
                  hasAvatar={c.hasAvatar}
                  i18n={i18n}
                  noteToSelf={c.isMe}
                  phoneNumber={c.phoneNumber}
                  profileName={c.profileName}
                  size={AvatarSize.THIRTY_TWO}
                  title={c.title}
                />
                <span className="SigmaShell__text">
                  <span className="SigmaShell__name">
                    {c.isMe ? 'Note to self' : c.title}
                  </span>
                  {preview ? (
                    <span className="SigmaShell__sub">{preview}</span>
                  ) : null}
                </span>
                {c.unreadCount ? (
                  <span className="SigmaShell__badge">{c.unreadCount}</span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="SigmaShell__chat">
          {selectedConversationId ? (
            <div
              key={selectedConversationId}
              id={`conversation-${selectedConversationId}`}
              className="SigmaShell__conversation"
              onFocusCapture={() => setZone('chat')}
            >
              {renderConversationView(selectedConversationId)}
            </div>
          ) : conversations[clamped] ? (
            <Preview
              conversationId={conversations[clamped].id}
              loadPreview={loadPreview}
            />
          ) : null}
        </div>
      </>
    );
  } else if (section === 'calls') {
    content = <div className="SigmaShell__embed">{renderCallsTab()}</div>;
  } else {
    content = <div className="SigmaShell__embed">{renderSettingsTab()}</div>;
  }

  return (
    <div className="SigmaShell">
      <div className="SigmaShell__col SigmaShell__col--menu">
        <div className="SigmaShell__title">Sigma</div>
        {SECTIONS.map(menuRow)}
      </div>
      {content}
      {menuIndex != null ? (
        <div
          className="SigmaShell__menu"
          style={{ left: menuPos.x, top: menuPos.y }}
        >
          {ACTIONS.map((a, i) => (
            <div
              key={a.key}
              className={`SigmaShell__menu-row ${
                i === menuIndex ? 'SigmaShell__menu-row--focus' : ''
              }`}
            >
              <u>{a.first}</u>
              {a.label}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
