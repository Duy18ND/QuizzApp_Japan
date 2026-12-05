import { useEffect, useState } from 'react';
import { fetchSharedRoadmap } from '../services/sharedRoadmapService';

const CHECK_KEY_PREFIX = 'nihonmaster_shared_roadmap_check_v1:';
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

interface SharedCheck {
  checkedAt: number;
  /** Share time of the newest published copy; 0 when the code no longer exists. */
  latestAt: number;
}

function readCheck(code: string): SharedCheck | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(`${CHECK_KEY_PREFIX}${code}`) ?? 'null') as SharedCheck | null;
    return parsed && typeof parsed.checkedAt === 'number' && typeof parsed.latestAt === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

/** Asks the server about a short code at most every 6 hours and remembers the answer. */
export function useSharedRoadmapLatestAt(code: string | undefined): number {
  const [fetched, setFetched] = useState<{ code: string; latestAt: number } | null>(null);

  useEffect(() => {
    if (!code) return;
    const last = readCheck(code);
    if (last && Date.now() - last.checkedAt < CHECK_INTERVAL_MS) return;
    let cancelled = false;
    void fetchSharedRoadmap(code).then((result) => {
      // offline: ask again the next time the roadmap is opened
      if (result.status === 'error') return;
      const at = result.status === 'found' ? (result.payload as { at?: unknown } | null)?.at : 0;
      const latestAt = typeof at === 'number' ? at : 0;
      try {
        window.localStorage.setItem(
          `${CHECK_KEY_PREFIX}${code}`,
          JSON.stringify({ checkedAt: Date.now(), latestAt } satisfies SharedCheck),
        );
      } catch {
        // Ignore storage quota errors
      }
      if (!cancelled) setFetched({ code, latestAt });
    });
    return () => {
      cancelled = true;
    };
  }, [code]);

  if (!code) return 0;
  return fetched?.code === code ? fetched.latestAt : (readCheck(code)?.latestAt ?? 0);
}
