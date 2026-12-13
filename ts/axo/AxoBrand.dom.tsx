// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only
import type { CSSProperties, FC } from 'react';
import { memo, useMemo } from 'react';

/**
 * @example Anatomy
 * ```tsx
 * <AxoBrand.LogoAndWordMark maxWidth={100} />
 * ```
 */
export namespace AxoBrand {
  /**
   * <AxoBrand.LogoAndWordMark>
   * --------------------------------------------------------------------------
   */

  const LOGO_AND_WORD_MARK_WIDTH = 560;
  const LOGO_AND_WORD_MARK_HEIGHT = 160;

  export type LogoAndWordMarkProps = Readonly<{
    maxWidth: number;
  }>;

  /**
   * The Signal logo followed by the "Signal" word mark.
   */
  export const LogoAndWordMark: FC<LogoAndWordMarkProps> = memo(props => {
    const { maxWidth } = props;

    const style = useMemo((): CSSProperties => {
      return { maxWidth };
    }, [maxWidth]);

    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${LOGO_AND_WORD_MARK_WIDTH} ${LOGO_AND_WORD_MARK_HEIGHT}`}
        width={LOGO_AND_WORD_MARK_WIDTH}
        height={LOGO_AND_WORD_MARK_HEIGHT}
        fill="currentColor"
        className="axo-brand-logo-and-watermark"
        style={style}
        aria-label="Sigma67"
      >
        <path
          d="M110 22 H30 L76 80 L30 138 H110 V122"
          fill="none"
          stroke="currentColor"
          strokeWidth="14"
        />
        <text
          x="150"
          y="104"
          fontFamily="JetBrains Mono, monospace"
          fontSize="72"
          fontWeight="700"
        >
          Sigma67
        </text>
      </svg>
    );
  });

  LogoAndWordMark.displayName = 'AxoBrand.LogoAndWordMark';
}
