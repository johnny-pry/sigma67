// Sigma: square (default) or rounded corners, remembered per device.
// SPDX-License-Identifier: AGPL-3.0-only

export type SigmaCorners = 'square' | 'rounded';

const KEY = 'sigma-corners';

export function getSigmaCorners(): SigmaCorners {
  try {
    return window.localStorage.getItem(KEY) === 'rounded' ? 'rounded' : 'square';
  } catch {
    return 'square';
  }
}

export function applySigmaCorners(value: SigmaCorners): void {
  document.documentElement.classList.toggle('sigma-square', value === 'square');
}

export function setSigmaCorners(value: SigmaCorners): void {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // ignore: the choice just won't persist
  }
  applySigmaCorners(value);
}
