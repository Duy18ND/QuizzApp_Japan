/**
 * Progress a learner agreed to send to the author of a shared roadmap. Only data belonging to
 * that roadmap is included: finished stages, stage tests and the scores of its bundled lessons.
 */
import { loadPassedBossStages, type StageBossRecord } from '../utils/stageBriefingBuilder';
import { DEVICE_DATA_CHANGED_EVENT } from './deviceSyncEvents';
import { stableJson } from './deviceSyncMerge';
import {
  clearLessonResults,
  LESSON_RESULT_EVENT,
  loadLessonResults,
  sanitizeLessonResults,
  type LessonResult,
} from './lessonResultService';
import { isSupabaseAccountUuid } from './sessionScope';
import {
  loadStageRoadmapState,
  STAGE_ROADMAP_SYNC_EVENT,
  type CustomRoadmapConfig,
  type UserStageRoadmapState,
} from './stageRoadmapService';
import { supabase } from './supabaseClient';

const SYNC_DELAY_MS = 4000;
/** The server refuses reports over 64 KB, counted with its own slightly longer JSON text. */
const MAX_REPORT_BYTES = 56_000;
const STAGE_KEY_RE = /^(kana-)?s\d{1,3}$/;

export interface StageReport {
  date: string;
  stars: number;
  minutes: number;
  /** Stage test: [correct, total]. */
  test?: [number, number];
}

export interface LearnerReport {
  v: 1;
  total: number;
  /** Keyed "s3" or "kana-s1". */
  stages: Record<string, StageReport>;
  lessons: Record<string, LessonResult>;
}

function lessonIdsOf(plan: CustomRoadmapConfig): Set<string> {
  const ids = new Set<string>();
  for (const override of Object.values(plan.stageOverrides ?? {})) {
    for (const task of override.extraTasks ?? []) {
      const match = task.to.match(/[?&](?:lesson|customLesson)=([A-Za-z0-9_-]+)/);
      if (match) ids.add(match[1]);
    }
  }
  return ids;
}

export function buildLearnerReport(
  plan: CustomRoadmapConfig,
  state: UserStageRoadmapState,
  tests: Record<string, StageBossRecord>,
  results: Record<string, LessonResult>,
): LearnerReport {
  const prefix = `custom-${plan.id}-${plan.level.toLowerCase()}-${plan.textbookId}-`;
  const stages: Record<string, StageReport> = {};
  for (const [stageId, record] of Object.entries(state.completedStages)) {
    if (!stageId.startsWith(prefix)) continue;
    const key = stageId.slice(prefix.length);
    if (!STAGE_KEY_RE.test(key)) continue;
    const test = tests[stageId];
    stages[key] = {
      date: record.completedDate,
      stars: record.stars,
      minutes: record.onlineMinutesSpent,
      ...(test ? { test: [test.score, test.total] as [number, number] } : {}),
    };
  }
  const ids = lessonIdsOf(plan);
  return {
    v: 1,
    total: plan.totalStages,
    stages,
    lessons: Object.fromEntries(Object.entries(results).filter(([id]) => ids.has(id))),
  };
}

const wholeNumber = (raw: unknown, max: number): number => {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
};

/** A report is written by someone else's browser, so nothing in it is trusted. */
export function sanitizeReport(raw: unknown): LearnerReport {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const stages: Record<string, StageReport> = {};
  if (r.stages && typeof r.stages === 'object') {
    for (const [key, value] of Object.entries(r.stages).slice(0, 100)) {
      if (!STAGE_KEY_RE.test(key) || !value || typeof value !== 'object') continue;
      const s = value as Record<string, unknown>;
      const test = Array.isArray(s.test) ? s.test : null;
      const testTotal = test ? wholeNumber(test[1], 1000) : 0;
      stages[key] = {
        date: typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : '',
        stars: wholeNumber(s.stars, 3),
        minutes: wholeNumber(s.minutes, 100_000),
        ...(test && testTotal > 0
          ? { test: [wholeNumber(test[0], testTotal), testTotal] as [number, number] }
          : {}),
      };
    }
  }
  return { v: 1, total: wholeNumber(r.total, 100), stages, lessons: sanitizeLessonResults(r.lessons) };
}

/** Drops missed questions first, then the oldest lessons, until the server will accept it. */
export function fitReport(report: LearnerReport): LearnerReport {
  const size = (value: LearnerReport) => new TextEncoder().encode(JSON.stringify(value)).length;
  if (size(report) <= MAX_REPORT_BYTES) return report;
  const newestFirst = Object.entries(report.lessons).sort((a, b) => b[1].at - a[1].at);
  const trimmed = (keepWrong: number, keepLessons: number): LearnerReport => ({
    ...report,
    lessons: Object.fromEntries(
      newestFirst
        .slice(0, keepLessons)
        .map(([id, lesson]) => [id, { ...lesson, wrong: lesson.wrong.slice(0, keepWrong) }]),
    ),
  });
  for (const keepWrong of [10, 5, 2, 0]) {
    const next = trimmed(keepWrong, newestFirst.length);
    if (size(next) <= MAX_REPORT_BYTES) return next;
  }
  let keep = newestFirst.length;
  while (keep > 0 && size(trimmed(0, keep)) > MAX_REPORT_BYTES) keep -= 1;
  return trimmed(0, keep);
}

/** Keeps what either device reported; the newer try wins for each lesson. */
export function mergeReports(remote: LearnerReport, local: LearnerReport): LearnerReport {
  const lessons = { ...remote.lessons };
  for (const [id, result] of Object.entries(local.lessons)) {
    if (!lessons[id] || result.at >= lessons[id].at) lessons[id] = result;
  }
  const stages = { ...remote.stages };
  for (const [key, stage] of Object.entries(local.stages)) {
    stages[key] = { ...stages[key], ...stage };
  }
  return fitReport({ v: 1, total: local.total, stages, lessons });
}

function localReport(userId: string, plan: CustomRoadmapConfig, state: UserStageRoadmapState): LearnerReport {
  // through sanitizeReport so it compares equal to the copy read back from the server
  const report = buildLearnerReport(plan, state, loadPassedBossStages(userId), loadLessonResults(userId));
  return fitReport(sanitizeReport(report));
}

export type Membership =
  | { status: 'member'; report: LearnerReport }
  | { status: 'none' }
  /** Offline, or the server has no member table yet. */
  | { status: 'unavailable' };

export async function getMyMembership(code: string, userId: string): Promise<Membership> {
  if (!supabase) return { status: 'unavailable' };
  try {
    const { data, error } = await supabase
      .from('shared_roadmap_members')
      .select('report')
      .eq('code', code)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) return { status: 'unavailable' };
    return data ? { status: 'member', report: sanitizeReport(data.report) } : { status: 'none' };
  } catch {
    return { status: 'unavailable' };
  }
}

export type SaveReportResult = 'saved' | 'not-member' | 'own' | 'unknown-code' | 'error';

async function saveReport(code: string, report: LearnerReport, join: boolean): Promise<SaveReportResult> {
  if (!supabase) return 'error';
  try {
    const { data, error } = await supabase.rpc('save_roadmap_report', {
      p_code: code,
      p_report: report,
      p_join: join,
    });
    if (error) {
      if (error.message.includes('own roadmap')) return 'own';
      if (error.message.includes('unknown code')) return 'unknown-code';
      return 'error';
    }
    return data === true ? 'saved' : 'not-member';
  } catch {
    return 'error';
  }
}

export function joinSharedRoadmap(userId: string, plan: CustomRoadmapConfig): Promise<SaveReportResult> {
  if (!plan.sharedCode) return Promise.resolve('unknown-code');
  return saveReport(plan.sharedCode, localReport(userId, plan, loadStageRoadmapState(userId)), true);
}

/** Removes a learner's row: the learner leaving, or the author removing them. */
export async function removeRoadmapMember(code: string, userId: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from('shared_roadmap_members')
      .delete()
      .eq('code', code)
      .eq('user_id', userId);
    return !error;
  } catch {
    return false;
  }
}

/** Part of resetting an account's learning data. */
export async function clearAllRoadmapReports(userId: string): Promise<void> {
  clearLessonResults(userId);
  if (!supabase || !isSupabaseAccountUuid(userId)) return;
  try {
    await supabase.from('shared_roadmap_members').delete().eq('user_id', userId);
  } catch {
    // Offline: the learner can still stop sending from the roadmap page
  }
}

export interface RoadmapMember {
  userId: string;
  name: string;
  updatedAt: string;
  report: LearnerReport;
}

export async function listRoadmapMembers(code: string): Promise<RoadmapMember[] | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('shared_roadmap_members')
      .select('user_id, display_name, report, updated_at')
      .eq('code', code)
      .order('updated_at', { ascending: false });
    if (error || !data) return null;
    return data.map((row) => ({
      userId: String(row.user_id),
      name: String(row.display_name ?? 'Học viên'),
      updatedAt: String(row.updated_at ?? ''),
      report: sanitizeReport(row.report),
    }));
  } catch {
    return null;
  }
}

const lastSent = new Map<string, string>();

/** Sends changed progress for every imported roadmap the learner has joined. */
async function pushRoadmapReports(userId: string): Promise<void> {
  const state = loadStageRoadmapState(userId);
  for (const plan of state.customRoadmaps) {
    if (!plan.sharedCode) continue;
    const report = localReport(userId, plan, state);
    const key = `${userId}:${plan.sharedCode}`;
    const signature = stableJson(report);
    if (lastSent.get(key) === signature) continue;
    const membership = await getMyMembership(plan.sharedCode, userId);
    if (membership.status === 'unavailable') continue;
    if (membership.status === 'member') {
      const merged = mergeReports(membership.report, report);
      if (stableJson(merged) !== stableJson(membership.report)) {
        // never joins: a learner who left or was removed stays out
        if ((await saveReport(plan.sharedCode, merged, false)) === 'error') continue;
      }
    }
    lastSent.set(key, signature);
  }
}

export function startRoadmapReportSync(userId: string): () => void {
  if (!supabase || !isSupabaseAccountUuid(userId)) return () => {};
  let timer = 0;
  let queue = Promise.resolve();
  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      queue = queue.then(() => pushRoadmapReports(userId)).catch(() => {});
    }, SYNC_DELAY_MS);
  };
  const events = [STAGE_ROADMAP_SYNC_EVENT, LESSON_RESULT_EVENT, DEVICE_DATA_CHANGED_EVENT, 'online'];
  events.forEach((name) => window.addEventListener(name, schedule));
  schedule();
  return () => {
    window.clearTimeout(timer);
    events.forEach((name) => window.removeEventListener(name, schedule));
  };
}
