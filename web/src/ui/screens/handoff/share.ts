/** Copy and OS share sheet (F3 "Share" = text only). Never throws. */

type Nav = Partial<Pick<Navigator, 'share' | 'clipboard'>>;

function nav(): Nav {
  if (typeof navigator === 'undefined') return {};
  const n: Nav = navigator;
  return n;
}

/** true when the text reached the clipboard. */
export async function copyText(text: string): Promise<boolean> {
  const clipboard = nav().clipboard;
  if (!clipboard || typeof clipboard.writeText !== 'function') return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

/** OS share sheet with { text } when available; otherwise (or if it fails) copies instead. */
export async function shareText(text: string): Promise<ShareOutcome> {
  const n = nav();
  if (typeof n.share === 'function') {
    try {
      await n.share.call(navigator, { text });
      return 'shared';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'cancelled';
      // NotAllowedError etc.: fall back to copying
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}
