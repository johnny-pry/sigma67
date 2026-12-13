// Sigma: follow the live Omarchy theme.
// Reads ~/.local/state/omarchy/current/theme/colors.toml, watches it, and sets
// the --sg-*-in CSS variables on every window. Without Omarchy nothing is set
// and the stylesheet's Tokyo Night defaults apply.
// SPDX-License-Identifier: AGPL-3.0-only

import { app, BrowserWindow } from 'electron';
import { readFileSync, watch, existsSync } from 'node:fs';
import type { FSWatcher } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const STATE_DIR = join(homedir(), '.local', 'state', 'omarchy');
const COLORS = join(STATE_DIR, 'current', 'theme', 'colors.toml');

// CSS variable -> colors.toml key
const MAP: Record<string, string> = {
  '--sg-bg-in': 'background',
  '--sg-fg-in': 'foreground',
  '--sg-accent-in': 'accent',
  '--sg-green-in': 'green',
  '--sg-red-in': 'red',
  '--sg-yellow-in': 'yellow',
  '--sg-orange-in': 'orange',
  '--sg-panel-in': 'dark_background',
  '--sg-muted-in': 'dark_foreground',
  '--sg-sel-in': 'selection',
  '--sg-raised-in': 'lighter_background',
  '--sg-bubble-in-in': 'lighter_background',
};

function parse(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const m = /^\s*([A-Za-z0-9_]+)\s*=\s*["']?(#?[0-9A-Za-z]+)["']?\s*(?:#.*)?$/.exec(
      line
    );
    if (m?.[1] && m[2]) {
      out[m[1]] = m[2];
    }
  }
  return out;
}

function validColor(v: string | undefined): string | undefined {
  if (v == null) {
    return undefined;
  }
  const withHash = v.startsWith('#') ? v : `#${v}`;
  return /^#[0-9a-fA-F]{3,8}$/.test(withHash) ? withHash : undefined;
}

function buildScript(): string | undefined {
  let text: string;
  try {
    text = readFileSync(COLORS, 'utf8');
  } catch {
    return undefined;
  }
  const colors = parse(text);
  const set: Record<string, string> = {};
  const clear: Array<string> = [];
  for (const [cssVar, key] of Object.entries(MAP)) {
    const value = validColor(colors[key]);
    if (value) {
      set[cssVar] = value;
    } else {
      clear.push(cssVar);
    }
  }
  const scheme = colors.mode === 'light' ? 'light' : 'dark';
  return `(() => {
    const s = document.documentElement.style;
    const set = ${JSON.stringify(set)};
    for (const k in set) { s.setProperty(k, set[k]); }
    for (const k of ${JSON.stringify(clear)}) { s.removeProperty(k); }
    s.colorScheme = ${JSON.stringify(scheme)};
  })();`;
}

function applyTo(win: BrowserWindow): void {
  const script = buildScript();
  if (!script || win.isDestroyed() || win.webContents.isDestroyed()) {
    return;
  }
  win.webContents.executeJavaScript(script).catch(() => undefined);
}

function applyAll(): void {
  for (const win of BrowserWindow.getAllWindows()) {
    applyTo(win);
  }
}

let watcher: FSWatcher | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

function arm(): void {
  watcher?.close();
  watcher = undefined;
  if (!existsSync(STATE_DIR)) {
    return;
  }
  try {
    // A theme switch replaces files and symlinks, so watch the whole tree.
    watcher = watch(STATE_DIR, { recursive: true }, (_event, filename) => {
      if (filename != null && !String(filename).includes('theme')) {
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(applyAll, 200);
    });
    watcher.on('error', () => {
      setTimeout(arm, 2000);
    });
  } catch {
    setTimeout(arm, 5000);
  }
}

export function startSigmaTheme(): void {
  app.on('browser-window-created', (_event, win) => {
    win.webContents.on('did-finish-load', () => applyTo(win));
  });
  arm();
  applyAll();
}
