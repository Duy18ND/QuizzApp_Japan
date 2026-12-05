const JAPANESE_CHAR_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF\u3400-\u4DBF々ヶ]/;

export function containsJapanese(text: string): boolean {
  return JAPANESE_CHAR_RE.test(text);
}

/**
 * Clean Range Extraction (Strips <rt>/<rp> & Captures Ruby Context).
 * Kept separate from japaneseLookup.ts so AppLayout does not preload curriculum datasets.
 */
export function extractCleanSelection(selection: Selection): {
  text: string;
  rubyMap: Record<string, string>;
  rect: DOMRect | null;
} {
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return { text: '', rubyMap: {}, rect: null };
  }

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) {
    return { text: '', rubyMap: {}, rect: null };
  }

  const fragment = range.cloneContents();
  const rubyMap: Record<string, string> = {};

  fragment.querySelectorAll('ruby').forEach((rubyEl) => {
    const rtEl = rubyEl.querySelector('rt');
    const rtText = rtEl?.textContent?.trim();
    const clonedRuby = rubyEl.cloneNode(true) as HTMLElement;
    clonedRuby.querySelectorAll('rt, rp').forEach((n) => n.remove());
    const baseText = clonedRuby.textContent?.trim();
    if (baseText && rtText) {
      rubyMap[baseText] = rtText;
    }
  });

  fragment.querySelectorAll('rt, rp').forEach((el) => el.remove());

  const cleanText = (fragment.textContent || '').replace(/\s+/g, ' ').trim();
  return { text: cleanText, rubyMap, rect };
}
