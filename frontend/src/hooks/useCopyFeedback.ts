import { useCallback, useEffect, useRef, useState } from 'react';

export type CopyStatus = 'copied' | 'failed';

/**
 * Copy text to the clipboard.
 *
 * Uses the async Clipboard API when available. Falls back to a hidden textarea for
 * insecure contexts (e.g. the dashboard opened over a LAN IP via plain http), where
 * `navigator.clipboard` is undefined.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permission denied or unsupported: fall through to the legacy path.
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    document.body.removeChild(textarea);
  }
  return ok;
}

/**
 * Track transient "Copied!" feedback for one or more copy buttons.
 *
 * Each button passes its own `key`, so a list of playlists can share one hook while
 * only the clicked row shows feedback. Feedback clears after `resetMs`.
 */
export function useCopyFeedback(resetMs = 2000) {
  const [state, setState] = useState<{ key: string; status: CopyStatus } | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const copy = useCallback(
    async (key: string, text: string) => {
      const ok = await copyToClipboard(text);
      window.clearTimeout(timerRef.current);
      setState({ key, status: ok ? 'copied' : 'failed' });
      timerRef.current = window.setTimeout(() => setState(null), resetMs);
      return ok;
    },
    [resetMs],
  );

  const statusFor = useCallback(
    (key: string): CopyStatus | null => (state?.key === key ? state.status : null),
    [state],
  );

  return { copy, statusFor };
}
