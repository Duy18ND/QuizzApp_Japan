/** Quiz scores of Custom Studio lessons, kept per account on this device. */
export const LESSON_RESULT_EVENT = 'nihonmaster:lesson-result';
const KEY_PREFIX = 'nihonmaster_lesson_results_v1:';
const MAX_WRONG = 20;

export interface LessonResult {
  title: string;
  correct: number;
  total: number;
  best: number;
  tries: number;
  at: number;
  /** Questions missed on the latest try. */
  wrong: string[];
}

const count = (raw: unknown, max: number): number => {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
};

/** Rebuilds results field by field: they also come back from other people through the server. */
export function sanitizeLessonResults(raw: unknown): Record<string, LessonResult> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries: Array<[string, LessonResult]> = [];
  for (const [id, value] of Object.entries(raw).slice(0, 200)) {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id) || id === '__proto__') continue;
    if (!value || typeof value !== 'object') continue;
    const r = value as Record<string, unknown>;
    const total = count(r.total, 1000);
    if (typeof r.title !== 'string' || total === 0) continue;
    entries.push([
      id,
      {
        title: r.title.slice(0, 120),
        total,
        correct: count(r.correct, total),
        best: count(r.best, total),
        tries: count(r.tries, 100_000),
        at: count(r.at, Number.MAX_SAFE_INTEGER),
        wrong: Array.isArray(r.wrong)
          ? r.wrong
              .filter((w): w is string => typeof w === 'string')
              .slice(0, MAX_WRONG)
              .map((w) => w.slice(0, 120))
          : [],
      },
    ]);
  }
  return Object.fromEntries(entries);
}

export function loadLessonResults(userId: string): Record<string, LessonResult> {
  try {
    return sanitizeLessonResults(JSON.parse(window.localStorage.getItem(`${KEY_PREFIX}${userId}`) ?? '{}'));
  } catch {
    return {};
  }
}

export function recordLessonResult(
  userId: string,
  lesson: { id: string; title: string },
  correct: number,
  total: number,
  wrong: string[],
): void {
  if (total <= 0) return;
  const all = loadLessonResults(userId);
  const previous = all[lesson.id];
  all[lesson.id] = {
    title: lesson.title,
    correct,
    total,
    // an edited quiz with another length starts a new best score
    best: previous && previous.total === total ? Math.max(previous.best, correct) : correct,
    tries: (previous?.tries ?? 0) + 1,
    at: Date.now(),
    wrong,
  };
  try {
    window.localStorage.setItem(`${KEY_PREFIX}${userId}`, JSON.stringify(sanitizeLessonResults(all)));
    window.dispatchEvent(new CustomEvent(LESSON_RESULT_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLessonResults(userId: string): void {
  try {
    window.localStorage.removeItem(`${KEY_PREFIX}${userId}`);
  } catch {
    // Ignore storage access errors
  }
}
