// Sigma: Ctrl+K command palette and searchable keybindings page.
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useMemo, useRef, useState } from 'react';
import type { JSX } from 'react';

export type SigmaPaletteItem = {
  id: string;
  group: string;
  label: string;
  detail?: string;
  keys?: string;
  run?: () => void;
};

export type SigmaKeyBinding = {
  group: string;
  keys: string;
  desc: string;
};

export const SIGMA_KEYBINDINGS: ReadonlyArray<SigmaKeyBinding> = [
  { group: 'Everywhere', keys: 'Ctrl+K', desc: 'Command palette: jump to a chat, page or action' },
  { group: 'Everywhere', keys: 'Ctrl+/', desc: 'Keybindings (this page)' },
  { group: 'Everywhere', keys: 'Ctrl+F', desc: 'Search in this chat' },
  { group: 'Everywhere', keys: 'Ctrl+N', desc: 'New chat (pick a contact)' },
  { group: 'Everywhere', keys: 'Ctrl+1 … Ctrl+4', desc: 'Go to Chats, Calls, Profile, Settings' },
  { group: 'Everywhere', keys: 'Ctrl+0', desc: 'Open Note to self' },
  { group: 'Everywhere', keys: 'Ctrl+,', desc: 'Settings' },
  { group: 'Everywhere', keys: 'Ctrl+.', desc: "Show or hide this contact's profile panel" },
  { group: 'Everywhere', keys: 'Ctrl+U', desc: 'Attach a file (add an attachment, upload, photo)' },
  { group: 'Everywhere', keys: 'Ctrl+A', desc: 'Attach a file (same as Ctrl+U)' },
  { group: 'Everywhere', keys: 'Ctrl+M', desc: 'Record a voice message (microphone, audio)' },
  { group: 'Everywhere', keys: 'Ctrl+Enter', desc: 'Send the message (Enter works too), or save a Profile / Settings page' },
  { group: 'Lists', keys: '/', desc: 'Search this list (chats also search messages)' },
  { group: 'Lists', keys: 'N', desc: 'New chat: pick a contact' },
  { group: 'Lists', keys: 'Esc (in search)', desc: 'Clear the search and leave the search bar' },
  { group: 'During a call', keys: 'Ctrl+T', desc: 'Take the incoming call (video if it is a video call)' },
  { group: 'During a call', keys: 'Ctrl+Shift+T', desc: 'Take the incoming call, audio only' },
  { group: 'During a call', keys: 'Ctrl+X', desc: 'Cut: decline a ringing call or hang up' },
  { group: 'During a call', keys: 'Ctrl+M', desc: 'Mute or unmute the microphone' },
  { group: 'During a call', keys: 'Ctrl+E', desc: 'Camera on or off' },
  { group: 'During a call', keys: 'Ctrl+S', desc: 'Call settings (microphone, camera, speakers)' },
  { group: 'During a call', keys: 'Ctrl+P', desc: 'Show or hide participants' },
  { group: 'Everywhere', keys: 'Ctrl+Shift+F', desc: 'Full screen on or off (during a call: the call fills the whole window, and back)' },
  { group: 'Menu column', keys: '↑ ↓', desc: 'Move between sections' },
  { group: 'Menu column', keys: 'C  L  P  S', desc: 'Chats, Calls, Profile, Settings' },
  { group: 'Menu column', keys: '→ / Enter', desc: 'Enter the section list' },
  { group: 'Lists', keys: '↑ ↓', desc: 'Move; the right side previews without marking read' },
  { group: 'Lists', keys: '→ / Enter', desc: 'Open the chat, or enter the page' },
  { group: 'Lists', keys: '← / Esc', desc: 'Back to the previous column' },
  { group: 'Calls', keys: 'Enter', desc: 'Call back' },
  { group: 'Calls', keys: 'C  V  M', desc: 'Voice call, video call, message' },
  { group: 'Writing', keys: 'Enter / Ctrl+Enter', desc: 'Send' },
  { group: 'Writing', keys: 'Shift+Enter', desc: 'New line' },
  { group: 'Writing', keys: '↑ (empty box)', desc: 'Viewing mode: select messages' },
  { group: 'Writing', keys: '/search', desc: 'Search in this chat' },
  { group: 'Writing', keys: 'C (recording or voice draft)', desc: 'Cancel the voice message, while recording and after' },
  { group: 'Writing', keys: '/attach', desc: 'Attach a file (attachment)' },
  { group: 'Writing', keys: '/voice', desc: 'Record a voice message' },
  { group: 'Writing', keys: '/', desc: 'Commands: call, video, voice, profile, attach, mute, unmute, note, close' },
  { group: 'Writing', keys: 'Esc', desc: 'Cancel a pending reply, then leave the chat' },
  { group: 'Writing', keys: '←  (empty box)', desc: 'Leave the chat' },
  { group: 'Viewing messages', keys: '↑ ↓', desc: 'Select a message' },
  { group: 'Viewing messages', keys: 'Enter', desc: 'Message actions (opens a picture)' },
  { group: 'Viewing messages', keys: 'R  C  F  D', desc: 'Reply, copy, forward, delete (no need to open the menu)' },
  { group: 'Viewing messages', keys: 'Space', desc: 'React with an emoji (← → or 1-9 move, Enter picks, + key or the + slot opens the full list, Esc closes)' },
  { group: 'Viewing messages', keys: '.', desc: 'Message info (sent, delivered, read)' },
  { group: 'Viewing messages', keys: '→', desc: 'Open the action list of the message' },
  { group: 'Viewing messages', keys: 'Enter', desc: 'Open the picture or the link in the message' },
  { group: 'Viewing messages', keys: 'Shift+Enter', desc: 'Open the action list on a picture or link message' },
  { group: 'Pin dialog', keys: '↑ ↓ / 1-4', desc: 'Choose how long to pin' },
  { group: 'Pin dialog', keys: 'Enter / Esc', desc: 'Pin / cancel' },
  { group: 'Viewing messages', keys: 'P', desc: 'Pin or unpin the message' },
  { group: 'Viewing messages', keys: 'Enter (call events)', desc: 'Expand or collapse a group of call events' },
  { group: 'Forward dialog', keys: '↑ ↓', desc: 'Move through the contacts' },
  { group: 'Forward dialog', keys: 'Enter', desc: 'Tick or untick the highlighted contact' },
  { group: 'Forward dialog', keys: 'Ctrl+Enter', desc: 'Continue to the message, and send' },
  { group: 'Forward dialog', keys: 'Type', desc: 'Search contacts' },
  { group: 'Forward dialog', keys: 'Esc', desc: 'Back / close' },
  { group: 'Picture viewer', keys: 'Enter', desc: 'Close the picture (or press the focused button)' },
  { group: 'Picture viewer', keys: 'Esc', desc: 'Close the picture' },
  { group: 'Picture viewer', keys: 'S', desc: 'Save the picture (download)' },
  { group: 'Picture viewer', keys: 'F', desc: 'Forward the picture' },
  { group: 'Picture viewer', keys: '← →', desc: 'Previous / next picture' },
  { group: 'Viewing messages', keys: '/', desc: 'Search in this chat' },
  { group: 'Viewing messages', keys: 'Esc', desc: 'Back to the writing box' },
  { group: 'Contact profile panel', keys: 'M', desc: 'Mute or unmute this chat' },
  { group: 'Contact profile panel', keys: 'I', desc: 'Edit nickname and note' },
  { group: 'Contact profile panel', keys: 'B', desc: 'Block or unblock (asks to confirm)' },
  { group: 'Profile & Settings', keys: '↑ ↓', desc: 'Move between controls' },
  { group: 'Profile & Settings', keys: 'Enter / Space', desc: 'Activate a control or open a dropdown' },
  { group: 'Profile & Settings', keys: 'Ctrl+Enter', desc: 'Save' },
  { group: 'Profile & Settings', keys: '← / Esc', desc: 'Back to the list' },
];

export function SigmaPalette({
  mode,
  items,
  onClose,
}: {
  mode: 'palette' | 'keys' | 'contacts';
  items: ReadonlyArray<SigmaPaletteItem>;
  onClose: () => void;
}): JSX.Element {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return items
      .filter(it => {
        const hay = `${it.group} ${it.label} ${it.detail ?? ''} ${it.keys ?? ''}`.toLowerCase();
        return words.every(w => hay.includes(w));
      })
      .slice(0, 80);
  }, [items, query]);

  const at = Math.min(index, Math.max(0, shown.length - 1));

  useEffect(() => {
    listRef.current
      ?.querySelector('[data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [at, shown]);

  function onKeyDown(ev: React.KeyboardEvent<HTMLInputElement>) {
    ev.nativeEvent.stopPropagation();
    if (ev.key === 'Escape') {
      ev.preventDefault();
      onClose();
    } else if (ev.key === 'ArrowDown' || (ev.ctrlKey && ev.key === 'n')) {
      ev.preventDefault();
      setIndex(Math.min(at + 1, shown.length - 1));
    } else if (ev.key === 'ArrowUp' || (ev.ctrlKey && ev.key === 'p')) {
      ev.preventDefault();
      setIndex(Math.max(at - 1, 0));
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      const it = shown[at];
      onClose();
      if (it?.run) {
        // after the palette has closed, so focus lands where the action wants it
        setTimeout(() => it.run?.(), 0);
      }
    }
  }

  let lastGroup = '';
  return (
    <div className="SigmaPalette" onMouseDown={onClose}>
      <div className="SigmaPalette__box" onMouseDown={e => e.stopPropagation()}>
        <input
          className="SigmaPalette__input"
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          spellCheck={false}
          placeholder={
            mode === 'keys'
              ? 'Search keybindings'
              : mode === 'contacts'
                ? 'Start a chat with…'
                : 'Search chats, pages and actions'
          }
          value={query}
          onChange={e => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={onKeyDown}
        />
        <div className="SigmaPalette__list" ref={listRef}>
          {shown.length === 0 ? (
            <div className="SigmaPalette__empty">Nothing matches</div>
          ) : null}
          {shown.map((it, i) => {
            const header = it.group !== lastGroup ? it.group : null;
            lastGroup = it.group;
            return (
              <div key={it.id}>
                {header ? <div className="SigmaPalette__group">{header}</div> : null}
                <div
                  className="SigmaPalette__row"
                  data-active={i === at}
                  onMouseMove={() => setIndex(i)}
                  onClick={() => {
                    onClose();
                    if (it.run) {
                      setTimeout(() => it.run?.(), 0);
                    }
                  }}
                >
                  <span className="SigmaPalette__label">{it.label}</span>
                  {it.detail ? <span className="SigmaPalette__detail">{it.detail}</span> : null}
                  {it.keys ? <span className="SigmaPalette__keys">{it.keys}</span> : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
