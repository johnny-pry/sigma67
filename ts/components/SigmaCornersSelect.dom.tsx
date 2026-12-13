// Sigma: "Corners" choice for the Appearance page.
// SPDX-License-Identifier: AGPL-3.0-only

import { useState } from 'react';
import type { JSX } from 'react';

import { AxoSelectItem } from '../axo/items/AxoSelectItem.dom.tsx';
import {
  getSigmaCorners,
  setSigmaCorners,
} from '../util/sigmaCorners.dom.ts';
import type { SigmaCorners } from '../util/sigmaCorners.dom.ts';

export function SigmaCornersSelect(): JSX.Element {
  const [value, setValue] = useState<SigmaCorners>(getSigmaCorners());
  return (
    <AxoSelectItem.Root
      symbol="palette"
      label="Corners"
      value={value}
      placeholder=""
      onValueChange={v => {
        const next = v as SigmaCorners;
        setValue(next);
        setSigmaCorners(next);
      }}
      options={[
        { label: 'Square', value: 'square' },
        { label: 'Rounded', value: 'rounded' },
      ]}
    />
  );
}
