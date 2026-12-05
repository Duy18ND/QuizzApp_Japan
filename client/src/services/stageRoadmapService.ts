import type { CmsSnapshot } from './adminCmsService';
import {
  getLiveGrammarBooks,
  getLiveJlptListeningItems,
  getLiveJlptMcqQuestions,
  getLiveJlptReadingPassages,
  getLiveKanjis,
} from './curriculumStore';
import { getListeningSituation, getReadingSituation, SITUATION_TAGS } from '../data/jlpt/situationPackUtils';
import {
  addDaysToDateKey,
  DEFAULT_TIMEZONE,
  getLocalDateKey,
  getNowInTimezone,
  getWeekdayForDateKey,
  recordStudyCompletion,
  sanitizeDaysArray,
  saveStudySchedule,
} from './notificationService';
import { isSupabaseAccountUuid } from './sessionScope';
import { DAILY_STAGE_ACTIVITY_SYNC_EVENT, notifyDeviceDataChanged } from './deviceSyncEvents';
import { stableJson } from './deviceSyncMerge';
import { supabase } from './supabaseClient';
import { isShortShareCode } from './sharedRoadmapService';
import { syncWebPushScheduleToCloud } from './pwaReminderService';
import type { KanjiProgressEntry, QuizHistoryAttemptEntry } from './cloudProgressWriter';
import {
  countLessonEntries,
  sanitizeSharedLesson,
  type CustomLesson,
  type CustomStudioState,
} from './customStudioService';
import type { StudyLevel } from './userLevelService';
import {
  buildVocabToolQuery,
  getUnitsForVocabTextbook,
  resolveActiveVocabTextbook,
} from '../data/vocabTextbooks';

export type RoadmapMode = 'fixed' | 'custom';
export type DailyMinutesTarget = 10 | 15 | 20 | 25 | 30;
export type RepeatMinutesOption = 5 | 10 | 15;
export type TotalStagesOption = 10 | 20 | 30 | 35 | 40 | 45 | 60;

export const DAILY_PACE_PRESETS: ReadonlyArray<{
  minutes: DailyMinutesTarget;
  stages: TotalStagesOption;
  label: string;
  hint: string;
}> = [
  { minutes: 10, stages: 60, label: '10p / ngày', hint: '60 buổi · Học nhẹ' },
  { minutes: 15, stages: 45, label: '15p / ngày', hint: '45 buổi · Đều đặn' },
  { minutes: 20, stages: 40, label: '20p / ngày', hint: '40 buổi · Cân bằng' },
  { minutes: 25, stages: 35, label: '25p / ngày', hint: '35 buổi · Chuẩn nhanh' },
  { minutes: 30, stages: 30, label: '30p / ngày', hint: '30 buổi · Chuyên sâu' },
];

export function getStageCountForDailyMinutes(minutes: DailyMinutesTarget): TotalStagesOption {
  const preset = DAILY_PACE_PRESETS.find((p) => p.minutes === minutes);
  return preset ? preset.stages : 35;
}

export interface PaceWorkloadConfig {
  minutes: DailyMinutesTarget;
  /** Number of vocab cards learned in a stage session */
  vocabCount: number;
  /** Number of Kanji characters learned in a stage session */
  kanjiCount: number;
  /** Number of grammar rules covered in a stage briefing */
  grammarCount: number;
  /** Max quick-check questions per grammar rule in briefing */
  quickChecksPerRule: number;
  /** Max quiz rounds per vocab/kanji card in Flipcard trainer */
  flipcardQuizRounds: number;
  /** Question count passed to /vocabulary/quiz?count=... */
  vocabQuizCount: number;
  /** Question count passed to /jlpt/kanji|vocab|grammar?limit=... */
  jlptMcqLimit: number;
  /** Question count passed to /jlpt/star?limit=... */
  starLimit: number;
  /** Listening dialogues count in stage & /jlpt/listening?limit=... */
  listeningLimit: number;
  /** Reading passages count in stage */
  readingLimit: number;
  /** Recommended Mastery ("Chốt Màn") question count & available options */
  masteryDefault: number;
  masteryOptions: readonly number[];
  /** Suggested minute split across the 4 Stage phases [Study, Briefing, Practice, Mastery] */
  phaseMinutes: readonly [number, number, number, number];
}

export const PACE_WORKLOAD_MAP: Record<DailyMinutesTarget, PaceWorkloadConfig> = {
  10: {
    minutes: 10,
    vocabCount: 5,
    kanjiCount: 3,
    grammarCount: 2,
    quickChecksPerRule: 2,
    flipcardQuizRounds: 2,
    vocabQuizCount: 5,
    jlptMcqLimit: 3,
    starLimit: 2,
    listeningLimit: 1,
    readingLimit: 1,
    masteryDefault: 8,
    masteryOptions: [5, 8, 10],
    phaseMinutes: [3, 2, 3, 2],
  },
  15: {
    minutes: 15,
    vocabCount: 7,
    kanjiCount: 4,
    grammarCount: 3,
    quickChecksPerRule: 3,
    flipcardQuizRounds: 2,
    vocabQuizCount: 8,
    jlptMcqLimit: 4,
    starLimit: 3,
    listeningLimit: 1,
    readingLimit: 1,
    masteryDefault: 10,
    masteryOptions: [8, 10, 15],
    phaseMinutes: [4, 4, 4, 3],
  },
  20: {
    minutes: 20,
    vocabCount: 8,
    kanjiCount: 5,
    grammarCount: 4,
    quickChecksPerRule: 4,
    flipcardQuizRounds: 3,
    vocabQuizCount: 10,
    jlptMcqLimit: 5,
    starLimit: 3,
    listeningLimit: 2,
    readingLimit: 2,
    masteryDefault: 15,
    masteryOptions: [10, 15, 20],
    phaseMinutes: [6, 5, 5, 4],
  },
  25: {
    minutes: 25,
    vocabCount: 10,
    kanjiCount: 5,
    grammarCount: 4,
    quickChecksPerRule: 4,
    flipcardQuizRounds: 4,
    vocabQuizCount: 12,
    jlptMcqLimit: 6,
    starLimit: 4,
    listeningLimit: 2,
    readingLimit: 2,
    masteryDefault: 15,
    masteryOptions: [10, 15, 20],
    phaseMinutes: [7, 6, 7, 5],
  },
  30: {
    minutes: 30,
    vocabCount: 12,
    kanjiCount: 6,
    grammarCount: 5,
    quickChecksPerRule: 5,
    flipcardQuizRounds: 5,
    vocabQuizCount: 15,
    jlptMcqLimit: 8,
    starLimit: 5,
    listeningLimit: 2,
    readingLimit: 2,
    masteryDefault: 20,
    masteryOptions: [10, 15, 20],
    phaseMinutes: [9, 7, 8, 6],
  },
};

export function getPaceWorkload(minutes?: number): PaceWorkloadConfig {
  return PACE_WORKLOAD_MAP[sanitizeDailyTarget(minutes)];
}

function scaleTasksToDailyTarget(tasks: StageTask[], targetMinutes: number): StageTask[] {
  if (tasks.length === 0) return tasks;
  const rawTotal = tasks.reduce((sum, t) => sum + Math.max(1, t.minutes), 0);
  if (rawTotal <= 0 || rawTotal === targetMinutes) return tasks;

  let remaining = Math.max(tasks.length, targetMinutes);
  return tasks.map((task, idx) => {
    if (idx === tasks.length - 1) {
      return { ...task, minutes: Math.max(1, remaining) };
    }
    const share = Math.max(
      1,
      Math.min(
        remaining - (tasks.length - 1 - idx),
        Math.round((Math.max(1, task.minutes) / rawTotal) * targetMinutes),
      ),
    );
    remaining -= share;
    return { ...task, minutes: share };
  });
}
export type StageSkill =
  | 'vocab'
  | 'kanji'
  | 'grammar'
  | 'quiz'
  | 'reading'
  | 'listening'
  | 'review';

export interface StageTask {
  id: string;
  title: string;
  subtitle: string;
  skill: StageSkill;
  minutes: number;
  to: string;
  isCustomAdded?: boolean;
}

export interface RoadmapStage {
  stageNumber: number;
  id: string;
  chunkNumber: number;
  chunkTitle?: string;
  title: string;
  theme: string;
  scheduledDate: string; // YYYY-MM-DD
  minOnlineMinutes: DailyMinutesTarget;
  tasks: StageTask[];
}

export interface RoadmapForecast {
  totalStages: number;
  completedCount: number;
  remainingCount: number;
  estimatedCompletionDate: string;
  estimatedCompletionLabel: string;
  estimatedWeeks: number;
  daysPerWeek: number;
  isCompleted: boolean;
}

export interface CustomStageOverride {
  title?: string;
  theme?: string;
  extraTasks?: StageTask[];
  removedTaskIds?: string[];
  /** When true, hides auto-generated textbook tasks and shows only extraTasks (used by JSON / custom-built stages). */
  replaceBaseTasks?: boolean;
}

export interface CustomRoadmapConfig {
  id: string;
  name: string;
  level: StudyLevel;
  textbookId: string;
  startDate: string;
  dailyMinutesTarget: DailyMinutesTarget;
  totalStages: number;
  studyWeekdays: number[]; // 0 (CN) .. 6 (T7)
  skills: StageSkill[];
  reminderTime: string; // HH:MM
  repeatIntervalMinutes: RepeatMinutesOption;
  /** Independent notification toggle for this custom roadmap (defaults to true). */
  notificationsEnabled?: boolean;
  stageOverrides?: Record<number, CustomStageOverride>;
  chunkTitles?: Record<number, string>;
  authorName?: string;
  includeKanaStarter?: boolean;
  /** Author's roadmap id; only on roadmaps imported from a v2 share code. */
  sharedSourceId?: string;
  /** Share time of the last imported code; a later one carries newer content. */
  sharedAt?: number;
  /** Short server code the roadmap was imported with; used to look for updates. */
  sharedCode?: string;
}

export interface StageCompletionRecord {
  stageId: string;
  completedAt: string;
  completedDate: string; // YYYY-MM-DD
  stars: 1 | 2 | 3;
  onlineMinutesSpent: number;
}

export interface UserStageRoadmapState {
  activeMode: RoadmapMode;
  fixedStartDate: string;
  fixedDailyMinutesTarget: DailyMinutesTarget;
  fixedReminderTime: string;
  fixedRepeatIntervalMinutes: RepeatMinutesOption;
  fixedStudyWeekdays?: number[];
  fixedIncludeKanaStarter?: boolean;
  /** Independent notification toggle for the Fixed Roadmap (Giáo trình chuẩn). */
  fixedNotificationsEnabled?: boolean;
  notificationsEnabled: boolean;
  customConfig: CustomRoadmapConfig | null;
  customRoadmaps: CustomRoadmapConfig[];
  activeCustomRoadmapId: string | null;
  completedTaskIds: string[];
  completedStages: Record<string, StageCompletionRecord>;
  /** Latest tick / untick of a task, so devices can be merged without reviving unticked ones */
  taskMarks?: Record<string, { on: boolean; at: number }>;
  /** Custom roadmaps the user deleted (so another device does not bring them back) */
  deletedPlanIds?: string[];
  updatedAt: string;
}

export interface CurriculumTaskPreset {
  key: string;
  group: string;
  title: string;
  subtitle: string;
  skill: StageSkill;
  minutes: number;
  to: string;
}

export const STAGE_ROADMAP_SYNC_EVENT = 'nihonmaster:stage-roadmap-sync';
export { DAILY_STAGE_ACTIVITY_SYNC_EVENT };

const STORAGE_KEY_PREFIX = 'nihonmaster_stage_roadmap_v1:';
const DAILY_ACTIVITY_KEY_PREFIX = 'nihonmaster_daily_stage_activity_v1:';
const ALL_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];
const DEFAULT_SKILLS: StageSkill[] = [
  'vocab',
  'kanji',
  'grammar',
  'quiz',
  'reading',
  'listening',
  'review',
];
const VALID_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const STAGE_SKILL_META: Record<
  StageSkill,
  { label: string; tone: 'primary' | 'sakura' | 'success' | 'warning' | 'neutral' }
> = {
  vocab: { label: 'Từ vựng', tone: 'primary' },
  kanji: { label: 'Kanji', tone: 'primary' },
  grammar: { label: 'Ngữ pháp', tone: 'primary' },
  quiz: { label: 'Luyện Quiz', tone: 'warning' },
  reading: { label: 'Đọc hiểu', tone: 'sakura' },
  listening: { label: 'Nghe hiểu', tone: 'sakura' },
  review: { label: 'Tổng ôn & Sửa sai', tone: 'success' },
};

function sanitizeTimeStr(raw: unknown, fallback = '20:00'): string {
  return typeof raw === 'string' && VALID_TIME_RE.test(raw.trim()) ? raw.trim() : fallback;
}

function sanitizeDateStr(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && VALID_DATE_RE.test(raw.trim()) ? raw.trim() : fallback;
}

function sanitizeDailyTarget(raw: unknown): DailyMinutesTarget {
  const n = Number(raw);
  if (n === 10 || n === 15 || n === 20 || n === 25 || n === 30) return n;
  return 25;
}

function sanitizeRepeatInterval(raw: unknown): RepeatMinutesOption {
  const n = Number(raw);
  if (n === 5 || n === 10 || n === 15) return n;
  return 10;
}

function sanitizeSkills(raw: unknown): StageSkill[] {
  if (!Array.isArray(raw)) return [...DEFAULT_SKILLS];
  const allowed = new Set<StageSkill>(DEFAULT_SKILLS);
  const clean = Array.from(
    new Set(raw.filter((s): s is StageSkill => typeof s === 'string' && allowed.has(s as StageSkill))),
  );
  return clean.length > 0 ? clean : ['vocab', 'quiz', 'review'];
}

export function createDefaultStageRoadmapState(todayKey = getLocalDateKey()): UserStageRoadmapState {
  return {
    activeMode: 'fixed',
    fixedStartDate: todayKey,
    fixedDailyMinutesTarget: 25,
    fixedReminderTime: '20:00',
    fixedRepeatIntervalMinutes: 10,
    fixedStudyWeekdays: [...ALL_WEEKDAYS],
    fixedNotificationsEnabled: true,
    notificationsEnabled: true,
    customConfig: null,
    customRoadmaps: [],
    activeCustomRoadmapId: null,
    completedTaskIds: [],
    completedStages: {},
    updatedAt: new Date(0).toISOString(),
  };
}

export function getRecommendedFixedStageCount(
  level: StudyLevel,
  textbookId?: string | null,
  dailyMinutesTarget?: DailyMinutesTarget,
): TotalStagesOption {
  if (dailyMinutesTarget !== undefined) {
    return getStageCountForDailyMinutes(dailyMinutesTarget);
  }
  if (level === 'N5' && (!textbookId || textbookId === 'minna-n5')) {
    return 60;
  }
  if (level === 'N4' && (!textbookId || textbookId === 'minna-n4')) {
    return 30;
  }
  return 20;
}

export function createDefaultCustomConfig(
  level: StudyLevel,
  userId?: string | null,
  explicitBookId?: string | null,
  todayKey = getLocalDateKey(),
): CustomRoadmapConfig {
  const book = resolveActiveVocabTextbook(level, userId, explicitBookId);
  const defaultMinutes: DailyMinutesTarget = 20;
  const recommendedStages = getRecommendedFixedStageCount(level, book.id, defaultMinutes);
  return {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Lộ trình ${level} · ${book.shortTitle}`,
    level,
    textbookId: book.id,
    startDate: todayKey,
    dailyMinutesTarget: defaultMinutes,
    totalStages: recommendedStages,
    studyWeekdays: [...ALL_WEEKDAYS],
    skills: [...DEFAULT_SKILLS],
    reminderTime: '20:00',
    repeatIntervalMinutes: 10,
    notificationsEnabled: true,
    stageOverrides: {},
  };
}

/**
 * Clones the learner's current Fixed Roadmap into an editable Custom Roadmap while
 * preserving all completed Stage records (`fixed-...-sN` → `custom-...-sN`).
 */
export function cloneFixedRoadmapToCustom(options: {
  state: UserStageRoadmapState;
  level: StudyLevel;
  textbookId: string;
  bookShortTitle: string;
}): {
  config: CustomRoadmapConfig;
  nextCompletedStages: Record<string, StageCompletionRecord>;
  preservedCount: number;
} {
  const { state, level, textbookId, bookShortTitle } = options;
  const totalStages = getRecommendedFixedStageCount(
    level,
    textbookId,
    state.fixedDailyMinutesTarget,
  );
  const cloneId = `custom-clone-${Date.now().toString(36)}`;
  const levelLower = level.toLowerCase();
  const fixedPrefix = `fixed-${levelLower}-${textbookId}-`;
  const customPrefix = `custom-${cloneId}-${levelLower}-${textbookId}-`;

  const nextCompletedStages: Record<string, StageCompletionRecord> = {
    ...state.completedStages,
  };
  let preservedCount = 0;

  for (const [stageId, rec] of Object.entries(state.completedStages)) {
    if (!stageId.startsWith(fixedPrefix)) continue;
    const mappedId = `${customPrefix}${stageId.slice(fixedPrefix.length)}`;
    if (!nextCompletedStages[mappedId]) {
      nextCompletedStages[mappedId] = {
        ...rec,
        stageId: mappedId,
      };
      preservedCount += 1;
    }
  }

  const config: CustomRoadmapConfig = {
    id: cloneId,
    name: `Tùy biến · ${level} ${bookShortTitle}`,
    level,
    textbookId,
    startDate: state.fixedStartDate,
    dailyMinutesTarget: state.fixedDailyMinutesTarget,
    totalStages,
    studyWeekdays:
      state.fixedStudyWeekdays && state.fixedStudyWeekdays.length > 0
        ? [...state.fixedStudyWeekdays]
        : [...ALL_WEEKDAYS],
    skills: [...DEFAULT_SKILLS],
    reminderTime: state.fixedReminderTime || '20:00',
    repeatIntervalMinutes: state.fixedRepeatIntervalMinutes || 10,
    notificationsEnabled: state.fixedNotificationsEnabled ?? state.notificationsEnabled,
    includeKanaStarter: Boolean(state.fixedIncludeKanaStarter),
    stageOverrides: {},
    chunkTitles: {},
  };

  return { config, nextCompletedStages, preservedCount };
}

/** An in-app route such as "/jlpt/star?level=N3"; never another site or a script URL. */
function isInternalPath(raw: unknown): raw is string {
  // browsers read "\\" as "/" and drop tabs/newlines, either of which can form "//host"
  return typeof raw === 'string' && raw.length <= 2000 && /^\/(?!\/)[^\\\p{Cc}]*$/u.test(raw);
}

function asPlainObject(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
}

function sanitizeStageTask(raw: unknown): StageTask | null {
  const t = asPlainObject(raw);
  if (!t || typeof t.id !== 'string' || !t.id || typeof t.title !== 'string') return null;
  if (!isInternalPath(t.to)) return null;
  const minutes = Number(t.minutes);
  return {
    id: t.id,
    title: t.title,
    subtitle: typeof t.subtitle === 'string' ? t.subtitle : '',
    skill:
      typeof t.skill === 'string' && Object.hasOwn(STAGE_SKILL_META, t.skill)
        ? (t.skill as StageSkill)
        : 'vocab',
    minutes: Number.isFinite(minutes) ? Math.min(600, Math.max(0, minutes)) : 5,
    to: t.to,
    ...(typeof t.isCustomAdded === 'boolean' ? { isCustomAdded: t.isCustomAdded } : {}),
  };
}

function numberedEntries(raw: unknown): Array<[number, unknown]> {
  return Object.entries(asPlainObject(raw) ?? {})
    .filter(([key]) => /^\d{1,3}$/.test(key))
    .map(([key, value]) => [Number(key), value]);
}

function sanitizeStageOverrides(raw: unknown): Record<number, CustomStageOverride> {
  const result: Record<number, CustomStageOverride> = {};
  for (const [stage, value] of numberedEntries(raw)) {
    const o = asPlainObject(value);
    if (!o) continue;
    const clean: CustomStageOverride = {};
    if (typeof o.title === 'string') clean.title = o.title;
    if (typeof o.theme === 'string') clean.theme = o.theme;
    if (Array.isArray(o.extraTasks)) {
      clean.extraTasks = o.extraTasks.flatMap((task) => sanitizeStageTask(task) ?? []);
    }
    if (Array.isArray(o.removedTaskIds)) {
      clean.removedTaskIds = o.removedTaskIds.filter((id): id is string => typeof id === 'string');
    }
    if (typeof o.replaceBaseTasks === 'boolean') clean.replaceBaseTasks = o.replaceBaseTasks;
    result[stage] = clean;
  }
  return result;
}

function sanitizeChunkTitles(raw: unknown): Record<number, string> {
  return Object.fromEntries(
    numberedEntries(raw).filter((e): e is [number, string] => typeof e[1] === 'string'),
  );
}

function countOverrideTasks(raw: unknown): number {
  return numberedEntries(raw).reduce((total, [, value]) => {
    const tasks = asPlainObject(value)?.extraTasks;
    return total + (Array.isArray(tasks) ? tasks.length : 0);
  }, 0);
}

function sanitizeSingleCustomConfig(
  raw: unknown,
  todayKey: string,
  fallbackId: string,
): CustomRoadmapConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const c = raw as Record<string, unknown>;
  const rawLevel = typeof c.level === 'string' ? c.level.toUpperCase() : 'N3';
  const level: StudyLevel =
    rawLevel === 'N5' ||
    rawLevel === 'N4' ||
    rawLevel === 'N3' ||
    rawLevel === 'N2' ||
    rawLevel === 'N1'
      ? rawLevel
      : 'N3';
  const book = resolveActiveVocabTextbook(
    level,
    null,
    typeof c.textbookId === 'string' ? c.textbookId : null,
  );
  const totalRaw = Math.round(Number(c.totalStages));
  const totalStages: number =
    Number.isFinite(totalRaw) && totalRaw >= 1 && totalRaw <= 60 ? totalRaw : 30;
  const id =
    typeof c.id === 'string' && c.id.trim() ? c.id.trim().slice(0, 64) : fallbackId;
  return {
    id,
    name:
      typeof c.name === 'string' && c.name.trim()
        ? c.name.trim().slice(0, 80)
        : `Lộ trình ${level} · ${book.shortTitle}`,
    level,
    textbookId: book.id,
    startDate: sanitizeDateStr(c.startDate, todayKey),
    dailyMinutesTarget: sanitizeDailyTarget(c.dailyMinutesTarget),
    totalStages,
    studyWeekdays: sanitizeDaysArray(c.studyWeekdays, ALL_WEEKDAYS),
    skills: sanitizeSkills(c.skills),
    reminderTime: sanitizeTimeStr(c.reminderTime, '20:00'),
    repeatIntervalMinutes: sanitizeRepeatInterval(c.repeatIntervalMinutes),
    notificationsEnabled: c.notificationsEnabled !== false,
    stageOverrides: sanitizeStageOverrides(c.stageOverrides),
    chunkTitles: sanitizeChunkTitles(c.chunkTitles),
    authorName:
      typeof c.authorName === 'string' && c.authorName.trim()
        ? c.authorName.trim().slice(0, 48)
        : undefined,
    includeKanaStarter: Boolean(c.includeKanaStarter),
    sharedSourceId:
      typeof c.sharedSourceId === 'string' && c.sharedSourceId.trim()
        ? c.sharedSourceId.trim().slice(0, 64)
        : undefined,
    sharedAt:
      typeof c.sharedAt === 'number' && Number.isFinite(c.sharedAt) && c.sharedAt > 0
        ? c.sharedAt
        : undefined,
    sharedCode: isShortShareCode(c.sharedCode) ? c.sharedCode : undefined,
  };
}

export function sanitizeStageRoadmapState(
  raw: unknown,
  todayKey = getLocalDateKey(),
): UserStageRoadmapState {
  const base = createDefaultStageRoadmapState(todayKey);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const obj = raw as Record<string, unknown>;

  const list: CustomRoadmapConfig[] = [];
  const seenIds = new Set<string>();
  if (Array.isArray(obj.customRoadmaps)) {
    obj.customRoadmaps.forEach((item, idx) => {
      const clean = sanitizeSingleCustomConfig(item, todayKey, `custom-plan-${idx + 1}`);
      if (clean && !seenIds.has(clean.id)) {
        seenIds.add(clean.id);
        list.push(clean);
      }
    });
  }
  const legacySingle = sanitizeSingleCustomConfig(obj.customConfig, todayKey, 'custom-plan-1');
  if (legacySingle && !seenIds.has(legacySingle.id)) {
    seenIds.add(legacySingle.id);
    list.unshift(legacySingle);
  }

  const rawActiveId =
    typeof obj.activeCustomRoadmapId === 'string' ? obj.activeCustomRoadmapId.trim() : null;
  const activeCustom =
    (rawActiveId ? list.find((item) => item.id === rawActiveId) : undefined) ?? list[0] ?? null;

  const completedTaskIds = Array.isArray(obj.completedTaskIds)
    ? Array.from(
        new Set(
          obj.completedTaskIds.filter((item): item is string => typeof item === 'string' && item.trim().length > 0),
        ),
      )
    : [];

  const completedStages: Record<string, StageCompletionRecord> = {};
  if (
    obj.completedStages &&
    typeof obj.completedStages === 'object' &&
    !Array.isArray(obj.completedStages)
  ) {
    for (const [key, val] of Object.entries(obj.completedStages as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const rec = val as Record<string, unknown>;
      const starsNum = Number(rec.stars);
      completedStages[key] = {
        stageId: typeof rec.stageId === 'string' ? rec.stageId : key,
        completedAt: typeof rec.completedAt === 'string' ? rec.completedAt : new Date().toISOString(),
        completedDate: sanitizeDateStr(rec.completedDate, todayKey),
        stars: starsNum === 1 || starsNum === 2 || starsNum === 3 ? starsNum : 3,
        onlineMinutesSpent: Math.max(0, Math.round(Number(rec.onlineMinutesSpent) || 0)),
      };
    }
  }

  return {
    activeMode: obj.activeMode === 'custom' && activeCustom ? 'custom' : 'fixed',
    fixedStartDate: sanitizeDateStr(obj.fixedStartDate, todayKey),
    fixedDailyMinutesTarget: sanitizeDailyTarget(obj.fixedDailyMinutesTarget),
    fixedReminderTime: sanitizeTimeStr(obj.fixedReminderTime, '20:00'),
    fixedRepeatIntervalMinutes: sanitizeRepeatInterval(obj.fixedRepeatIntervalMinutes),
    fixedStudyWeekdays: sanitizeDaysArray(obj.fixedStudyWeekdays, ALL_WEEKDAYS),
    fixedIncludeKanaStarter: Boolean(obj.fixedIncludeKanaStarter),
    fixedNotificationsEnabled:
      typeof obj.fixedNotificationsEnabled === 'boolean'
        ? obj.fixedNotificationsEnabled
        : obj.notificationsEnabled !== false,
    notificationsEnabled: obj.notificationsEnabled !== false,
    customConfig: activeCustom,
    customRoadmaps: list,
    activeCustomRoadmapId: activeCustom?.id ?? null,
    completedTaskIds,
    completedStages,
    taskMarks: sanitizeTaskMarks(obj.taskMarks),
    deletedPlanIds: Array.isArray(obj.deletedPlanIds)
      ? obj.deletedPlanIds.filter((id): id is string => typeof id === 'string')
      : [],
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
  };
}

function sanitizeTaskMarks(raw: unknown): Record<string, { on: boolean; at: number }> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw as Record<string, { on?: unknown; at?: unknown }>)
      .filter(([, m]) => typeof m?.on === 'boolean' && typeof m?.at === 'number')
      .map(([id, m]) => [id, { on: m.on as boolean, at: m.at as number }]),
  );
}

function hasStoredStageRoadmap(userId: string): boolean {
  try {
    return window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${userId}`) !== null;
  } catch {
    return false;
  }
}

/** Shared content from `content`; the learner's own id and schedule from `personal`. */
function withSharedContent(
  personal: CustomRoadmapConfig,
  content: CustomRoadmapConfig,
): CustomRoadmapConfig {
  return {
    ...content,
    id: personal.id,
    sharedSourceId: personal.sharedSourceId,
    sharedCode: content.sharedCode ?? personal.sharedCode,
    startDate: personal.startDate,
    studyWeekdays: personal.studyWeekdays,
    reminderTime: personal.reminderTime,
    repeatIntervalMinutes: personal.repeatIntervalMinutes,
    notificationsEnabled: personal.notificationsEnabled,
  };
}

/**
 * Combines two copies of a roadmap. Settings come from `newer`; finished stages, ticked
 * tasks and custom roadmaps from both are kept unless they were explicitly removed.
 */
export function mergeStageRoadmapStates(
  older: UserStageRoadmapState,
  newer: UserStageRoadmapState,
): UserStageRoadmapState {
  const taskMarks = { ...(older.taskMarks ?? {}) };
  for (const [id, mark] of Object.entries(newer.taskMarks ?? {})) {
    if (!taskMarks[id] || mark.at >= taskMarks[id].at) taskMarks[id] = mark;
  }
  const completedTaskIds = Array.from(
    new Set([
      ...older.completedTaskIds,
      ...newer.completedTaskIds,
      ...Object.keys(taskMarks).filter((id) => taskMarks[id].on),
    ]),
  ).filter((id) => taskMarks[id]?.on !== false);

  // a stage finished on both devices keeps its first completion
  const completedStages = { ...older.completedStages };
  for (const [id, record] of Object.entries(newer.completedStages)) {
    const existing = completedStages[id];
    if (!existing || record.completedAt < existing.completedAt) completedStages[id] = record;
  }

  const deletedPlanIds = Array.from(
    new Set([...(older.deletedPlanIds ?? []), ...(newer.deletedPlanIds ?? [])]),
  );
  const plans = new Map(older.customRoadmaps.map((c) => [c.id, c]));
  for (const plan of newer.customRoadmaps) {
    const prev = plans.get(plan.id);
    // a device that has not imported the latest share code must not bring the old content back
    const staleContent = prev && (prev.sharedAt ?? 0) > (plan.sharedAt ?? 0);
    plans.set(plan.id, staleContent ? withSharedContent(plan, prev) : plan);
  }
  for (const id of deletedPlanIds) plans.delete(id);
  const customRoadmaps = Array.from(plans.values());
  const activeId = newer.activeCustomRoadmapId ?? older.activeCustomRoadmapId;
  const active = customRoadmaps.find((c) => c.id === activeId) ?? customRoadmaps[0] ?? null;

  return sanitizeStageRoadmapState({
    ...newer,
    customRoadmaps,
    customConfig: active,
    activeCustomRoadmapId: active?.id ?? null,
    completedTaskIds,
    completedStages,
    taskMarks,
    deletedPlanIds,
    updatedAt: newer.updatedAt > older.updatedAt ? newer.updatedAt : older.updatedAt,
  });
}

/** Records what this save ticked, unticked or deleted compared with the stored copy. */
function withChangeMarks(
  previous: UserStageRoadmapState,
  next: UserStageRoadmapState,
): UserStageRoadmapState {
  const at = Date.now();
  const before = new Set(previous.completedTaskIds);
  const after = new Set(next.completedTaskIds);
  const taskMarks = { ...(previous.taskMarks ?? {}), ...(next.taskMarks ?? {}) };
  for (const id of before) if (!after.has(id)) taskMarks[id] = { on: false, at };
  for (const id of after) if (!before.has(id)) taskMarks[id] = { on: true, at };

  const kept = new Set(next.customRoadmaps.map((c) => c.id));
  const deletedPlanIds = new Set([
    ...(previous.deletedPlanIds ?? []),
    ...(next.deletedPlanIds ?? []),
    ...previous.customRoadmaps.map((c) => c.id).filter((id) => !kept.has(id)),
  ]);
  // adding a plan again (same id) undoes its deletion
  for (const id of kept) deletedPlanIds.delete(id);

  return { ...next, taskMarks, deletedPlanIds: Array.from(deletedPlanIds) };
}

function writeStageRoadmapCache(state: UserStageRoadmapState, userId: string): void {
  try {
    window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(state));
    window.dispatchEvent(
      new CustomEvent(STAGE_ROADMAP_SYNC_EVENT, { detail: { state, userId } }),
    );
  } catch {
    // Ignore storage errors
  }
}

let roadmapUploadQueue: Promise<void> = Promise.resolve();

/** Reads the account copy first, so this device never overwrites another one's progress. */
function uploadStageRoadmap(userId: string): void {
  const client = supabase;
  if (!client || !isSupabaseAccountUuid(userId)) return;
  roadmapUploadQueue = roadmapUploadQueue
    .then(async () => {
      const { data, error } = await client.auth.getUser();
      if (error || data.user?.id !== userId) return;
      const raw = data.user.user_metadata?.stage_roadmap_v1;
      const local = loadStageRoadmapState(userId);
      const merged = raw ? mergeStageRoadmapStates(sanitizeStageRoadmapState(raw), local) : local;
      if (stableJson(merged) !== stableJson(local)) writeStageRoadmapCache(merged, userId);
      if (!raw || stableJson(merged) !== stableJson(sanitizeStageRoadmapState(raw))) {
        await client.auth.updateUser({ data: { stage_roadmap_v1: merged } });
      }
    })
    .catch(() => {
      // Offline: the next save or app resume uploads it
    });
}

export function loadStageRoadmapState(userId?: string | null): UserStageRoadmapState {
  const owner = userId || 'guest';
  if (typeof window === 'undefined') return createDefaultStageRoadmapState();
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${owner}`);
    if (!raw) return createDefaultStageRoadmapState();
    return sanitizeStageRoadmapState(JSON.parse(raw));
  } catch {
    return createDefaultStageRoadmapState();
  }
}

export function saveStageRoadmapState(
  next: UserStageRoadmapState,
  userId?: string | null,
): UserStageRoadmapState {
  const owner = userId || 'guest';
  const sanitized = sanitizeStageRoadmapState(next);
  const stamped: UserStageRoadmapState = {
    ...(typeof window !== 'undefined' && hasStoredStageRoadmap(owner)
      ? withChangeMarks(loadStageRoadmapState(userId), sanitized)
      : sanitized),
    updatedAt: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${owner}`, JSON.stringify(stamped));
    } catch {
      // Ignore storage quota errors
    }
    try {
      window.dispatchEvent(
        new CustomEvent<{ state: UserStageRoadmapState; userId: string }>(
          STAGE_ROADMAP_SYNC_EVENT,
          { detail: { state: stamped, userId: owner } },
        ),
      );
    } catch {
      // Ignore event errors
    }

    // Keep global StudyScheduleConfig (HomePage / StudyScheduleModal) synchronized with Roadmap reminder settings
    const effectiveLocal = getEffectiveReminderSettings(stamped);
    void saveStudySchedule(
      {
        enabled: effectiveLocal.enabled,
        primaryTime: effectiveLocal.reminderTime,
        continuousRepeatEnabled: true,
        continuousRepeatMinutes: effectiveLocal.repeatIntervalMinutes,
        streakDaysOfWeek: effectiveLocal.studyWeekdays,
        daysOfWeek: effectiveLocal.studyWeekdays,
      },
      userId,
    );
  }

  if (supabase && userId && isSupabaseAccountUuid(userId)) {
    uploadStageRoadmap(userId);

    const effective = getEffectiveReminderSettings(stamped);
    const completedDates = Object.values(stamped.completedStages)
      .map((rec) => rec.completedDate)
      .filter(Boolean)
      .sort();
    const lastCompletedDate = completedDates[completedDates.length - 1] ?? null;

    void syncWebPushScheduleToCloud({
      userId,
      notificationsEnabled: effective.enabled,
      reminderTime: effective.reminderTime,
      repeatIntervalMinutes: effective.repeatIntervalMinutes,
      studyWeekdays: effective.studyWeekdays,
      dailyMinutesTarget: effective.dailyMinutesTarget,
      lastCompletedDate,
      activeStageLabel: effective.roadmapLabel,
    });
  }

  return stamped;
}

export function recordDailyStageSkillActivity(
  skill: StageSkill,
  userId?: string | null,
  dateKey = getLocalDateKey(),
): void {
  if (typeof window === 'undefined') return;
  const owner = userId || 'guest';
  const key = `${DAILY_ACTIVITY_KEY_PREFIX}${owner}:${dateKey}`;
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const existing = Array.isArray(parsed)
      ? parsed.filter((s): s is StageSkill => typeof s === 'string')
      : [];
    if (existing.includes(skill)) return;
    const next = [...existing, skill];
    window.localStorage.setItem(key, JSON.stringify(next));
    notifyDeviceDataChanged();
    window.dispatchEvent(
      new CustomEvent(DAILY_STAGE_ACTIVITY_SYNC_EVENT, {
        detail: { skill, userId: owner, dateKey },
      }),
    );
  } catch {
    // Ignore storage errors
  }
}

const DAILY_METRICS_KEY_PREFIX = 'nihonmaster_daily_stage_metrics_v1:';

export interface DailyStageMetrics {
  vocabIds: string[];
  kanjiIds: string[];
  grammarIds: string[];
}

export function loadDailyStageMetrics(
  userId?: string | null,
  dateKey = getLocalDateKey(),
): DailyStageMetrics {
  const empty: DailyStageMetrics = { vocabIds: [], kanjiIds: [], grammarIds: [] };
  if (typeof window === 'undefined') return empty;
  const owner = userId || 'guest';
  try {
    const raw = window.localStorage.getItem(`${DAILY_METRICS_KEY_PREFIX}${owner}:${dateKey}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<DailyStageMetrics>;
    return {
      vocabIds: Array.isArray(parsed.vocabIds) ? parsed.vocabIds.map(String) : [],
      kanjiIds: Array.isArray(parsed.kanjiIds) ? parsed.kanjiIds.map(String) : [],
      grammarIds: Array.isArray(parsed.grammarIds) ? parsed.grammarIds.map(String) : [],
    };
  } catch {
    return empty;
  }
}

function saveDailyStageMetrics(
  metrics: DailyStageMetrics,
  userId?: string | null,
  dateKey = getLocalDateKey(),
): void {
  if (typeof window === 'undefined') return;
  const owner = userId || 'guest';
  try {
    window.localStorage.setItem(
      `${DAILY_METRICS_KEY_PREFIX}${owner}:${dateKey}`,
      JSON.stringify(metrics),
    );
    notifyDeviceDataChanged();
    window.dispatchEvent(
      new CustomEvent(DAILY_STAGE_ACTIVITY_SYNC_EVENT, {
        detail: { metrics, userId: owner, dateKey },
      }),
    );
  } catch {
    // Ignore storage errors
  }
}

export const DAILY_VOCAB_TARGET = 8;
export const DAILY_KANJI_TARGET = 3;

export function recordDailyVocabInteraction(
  wordId: string | number,
  userId?: string | null,
  requiredThreshold = DAILY_VOCAB_TARGET,
): DailyStageMetrics {
  const current = loadDailyStageMetrics(userId);
  const idStr = String(wordId);
  if (!current.vocabIds.includes(idStr)) {
    current.vocabIds = [...current.vocabIds, idStr];
    saveDailyStageMetrics(current, userId);
  }
  if (current.vocabIds.length >= Math.max(1, requiredThreshold)) {
    recordDailyStageSkillActivity('vocab', userId);
  }
  return current;
}

export function recordDailyKanjiInteraction(
  kanjiId: string,
  userId?: string | null,
  requiredThreshold = DAILY_KANJI_TARGET,
): DailyStageMetrics {
  const current = loadDailyStageMetrics(userId);
  const idStr = String(kanjiId);
  if (!current.kanjiIds.includes(idStr)) {
    current.kanjiIds = [...current.kanjiIds, idStr];
    saveDailyStageMetrics(current, userId);
  }
  if (current.kanjiIds.length >= Math.max(1, requiredThreshold)) {
    recordDailyStageSkillActivity('kanji', userId);
  }
  return current;
}

export function recordDailyGrammarInteraction(
  grammarId: string,
  userId?: string | null,
): DailyStageMetrics {
  const current = loadDailyStageMetrics(userId);
  const idStr = String(grammarId);
  if (!current.grammarIds.includes(idStr)) {
    current.grammarIds = [...current.grammarIds, idStr];
    saveDailyStageMetrics(current, userId);
  }
  recordDailyStageSkillActivity('grammar', userId);
  return current;
}

export function loadDailyStageSkillActivities(
  userId?: string | null,
  dateKey = getLocalDateKey(),
): StageSkill[] {
  if (typeof window === 'undefined') return [];
  const owner = userId || 'guest';
  try {
    const raw = window.localStorage.getItem(`${DAILY_ACTIVITY_KEY_PREFIX}${owner}:${dateKey}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s): s is StageSkill => typeof s === 'string') as StageSkill[];
  } catch {
    return [];
  }
}

export function deriveAutoCompletedSkillsToday(options: {
  userId?: string | null;
  quizHistory: QuizHistoryAttemptEntry[];
  kanjiProgress: Record<string, KanjiProgressEntry>;
  todayKey?: string;
}): Set<StageSkill> {
  const todayKey = options.todayKey ?? getLocalDateKey();
  const skills = new Set<StageSkill>(loadDailyStageSkillActivities(options.userId, todayKey));

  for (const attempt of options.quizHistory) {
    const attemptDate = getLocalDateKey(new Date(attempt.createdAt));
    if (attemptDate !== todayKey) continue;
    const qt = (attempt.quizType || '').toLowerCase();
    const totalQ = Math.max(1, attempt.totalQuestions || 1);
    const accuracy = Math.max(0, attempt.score || 0) / totalQ;
    if (qt.includes('writing')) {
      skills.add('vocab');
    } else if (qt.includes('grammar')) {
      skills.add('grammar');
    } else if (qt.includes('reading') || qt.includes('star')) {
      skills.add('reading');
    } else if (qt.includes('listening')) {
      skills.add('listening');
    } else if (qt.includes('jlpt-kanji')) {
      skills.add('kanji');
    } else if (qt.includes('jlpt-full')) {
      if (accuracy >= 0.7) {
        skills.add('quiz');
      }
      skills.add('reading');
      skills.add('listening');
    } else if (qt.includes('mistake') || qt.includes('review')) {
      skills.add('review');
    } else if (accuracy >= 0.7) {
      skills.add('quiz');
    }
  }

  for (const entry of Object.values(options.kanjiProgress)) {
    if (!entry?.lastPracticedAt) continue;
    const practicedDate = getLocalDateKey(new Date(entry.lastPracticedAt));
    if (practicedDate === todayKey) {
      skills.add('kanji');
      break;
    }
  }

  return skills;
}

export function hydrateStageRoadmapFromMetadata(
  meta: Record<string, unknown> | undefined | null,
  userId: string,
): void {
  if (typeof window === 'undefined') return;
  const remote = meta?.stage_roadmap_v1
    ? sanitizeStageRoadmapState(meta.stage_roadmap_v1)
    : null;
  // A device without its own copy must not compare timestamps: an empty default is
  // always "newer" and would hide the account's roadmap.
  if (!hasStoredStageRoadmap(userId)) {
    if (remote) writeStageRoadmapCache(remote, userId);
    return;
  }
  const local = loadStageRoadmapState(userId);
  if (!remote) {
    uploadStageRoadmap(userId);
    return;
  }
  const merged =
    remote.updatedAt > local.updatedAt
      ? mergeStageRoadmapStates(local, remote)
      : mergeStageRoadmapStates(remote, local);
  if (stableJson(merged) !== stableJson(local)) writeStageRoadmapCache(merged, userId);
  if (stableJson(merged) !== stableJson(remote)) uploadStageRoadmap(userId);
}

function generateScheduledDates(
  startDate: string,
  count: number,
  allowedWeekdays: number[],
): string[] {
  const allowed = new Set(
    allowedWeekdays.length > 0 ? allowedWeekdays : ALL_WEEKDAYS,
  );
  const dates: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (dates.length < count && guard < count * 10 + 14) {
    const wd = getWeekdayForDateKey(cursor);
    if (allowed.has(wd)) {
      dates.push(cursor);
    }
    cursor = addDaysToDateKey(cursor, 1);
    guard += 1;
  }
  return dates;
}

/**
 * Computes the exact `startDate` so that the stage at 0-based `activeStageIndex`
 * lands on `todayKey` (or the next study weekday if today is not in `studyWeekdays`).
 */
export function computeStartDateToAlignStageWithToday(
  activeStageIndex: number,
  studyWeekdays: number[],
  todayKey = getLocalDateKey(),
): string {
  if (activeStageIndex <= 0) return todayKey;
  const allowed = new Set(
    studyWeekdays.length > 0 ? studyWeekdays : ALL_WEEKDAYS,
  );
  let cursor = todayKey;
  let remainingSteps = activeStageIndex;
  let guard = 0;
  while (remainingSteps > 0 && guard < activeStageIndex * 10 + 21) {
    cursor = addDaysToDateKey(cursor, -1);
    if (allowed.has(getWeekdayForDateKey(cursor))) {
      remainingSteps -= 1;
    }
    guard += 1;
  }
  return cursor;
}

const MINNA_N5_CHUNK_TITLES: Record<number, string> = {
  1: 'Bài 1–4 · Nhập môn, Địa điểm & Giờ giấc',
  2: 'Bài 5–8 · Di chuyển, Hành động, Cho–Nhận & Tính từ',
  3: 'Bài 9–12 · Sở thích, Tồn tại, Lượng từ & So sánh',
  4: 'Bài 13–16 · Mong muốn, Thể て, Xin phép & Nối câu',
  5: 'Bài 17–21 · Thể ない/る/た, Thể thông thường & Ý kiến',
  6: 'Bài 22–25 & Thi thử Toàn bộ JLPT N5 (Về đích)',
};

type MinnaStageSlot =
  | { kind: 'lesson-a'; lessonNum: number }
  | { kind: 'lesson-b'; lessonNum: number }
  | { kind: 'lesson-ab'; lessonNum: number }
  | { kind: 'jlpt-practice'; chunkNum: number; label: string; useMediumReading?: boolean }
  | { kind: 'chunk-review'; chunkNum: number; label: string }
  | { kind: 'final-exam' };

const MINNA_N5_60_SLOTS: MinnaStageSlot[] = [
  // Chặng 1: Bài 1–4
  { kind: 'lesson-a', lessonNum: 1 },
  { kind: 'lesson-b', lessonNum: 1 },
  { kind: 'lesson-a', lessonNum: 2 },
  { kind: 'lesson-b', lessonNum: 2 },
  { kind: 'lesson-a', lessonNum: 3 },
  { kind: 'lesson-b', lessonNum: 3 },
  { kind: 'lesson-a', lessonNum: 4 },
  { kind: 'lesson-b', lessonNum: 4 },
  { kind: 'jlpt-practice', chunkNum: 1, label: 'Đọc – Nghe cơ bản Chặng 1 (Bài 1–4)' },
  { kind: 'chunk-review', chunkNum: 1, label: 'Tổng ôn & Khóa kiến thức Bài 1–4' },
  // Chặng 2: Bài 5–8
  { kind: 'lesson-a', lessonNum: 5 },
  { kind: 'lesson-b', lessonNum: 5 },
  { kind: 'lesson-a', lessonNum: 6 },
  { kind: 'lesson-b', lessonNum: 6 },
  { kind: 'lesson-a', lessonNum: 7 },
  { kind: 'lesson-b', lessonNum: 7 },
  { kind: 'lesson-a', lessonNum: 8 },
  { kind: 'lesson-b', lessonNum: 8 },
  { kind: 'jlpt-practice', chunkNum: 2, label: 'Thực chiến Đọc – Nghe Chặng 2 (Bài 5–8)' },
  { kind: 'chunk-review', chunkNum: 2, label: 'Tổng ôn & Khóa kiến thức Bài 5–8' },
  // Chặng 3: Bài 9–12
  { kind: 'lesson-a', lessonNum: 9 },
  { kind: 'lesson-b', lessonNum: 9 },
  { kind: 'lesson-a', lessonNum: 10 },
  { kind: 'lesson-b', lessonNum: 10 },
  { kind: 'lesson-a', lessonNum: 11 },
  { kind: 'lesson-b', lessonNum: 11 },
  { kind: 'lesson-a', lessonNum: 12 },
  { kind: 'lesson-b', lessonNum: 12 },
  { kind: 'jlpt-practice', chunkNum: 3, label: 'Đọc – Nghe – Hái sao (★) Chặng 3 (Bài 9–12)' },
  { kind: 'chunk-review', chunkNum: 3, label: 'Tổng ôn & Khóa kiến thức Bài 9–12' },
  // Chặng 4: Bài 13–16
  { kind: 'lesson-a', lessonNum: 13 },
  { kind: 'lesson-b', lessonNum: 13 },
  { kind: 'lesson-a', lessonNum: 14 },
  { kind: 'lesson-b', lessonNum: 14 },
  { kind: 'lesson-a', lessonNum: 15 },
  { kind: 'lesson-b', lessonNum: 15 },
  { kind: 'lesson-a', lessonNum: 16 },
  { kind: 'lesson-b', lessonNum: 16 },
  { kind: 'jlpt-practice', chunkNum: 4, label: 'Thực chiến Đọc – Nghe Thể て (Bài 13–16)' },
  { kind: 'chunk-review', chunkNum: 4, label: 'Tổng ôn & Khóa kiến thức Bài 13–16' },
  // Chặng 5: Bài 17–21
  { kind: 'lesson-a', lessonNum: 17 },
  { kind: 'lesson-b', lessonNum: 17 },
  { kind: 'lesson-a', lessonNum: 18 },
  { kind: 'lesson-b', lessonNum: 18 },
  { kind: 'lesson-a', lessonNum: 19 },
  { kind: 'lesson-b', lessonNum: 19 },
  { kind: 'lesson-a', lessonNum: 20 },
  { kind: 'lesson-b', lessonNum: 20 },
  { kind: 'lesson-ab', lessonNum: 21 },
  { kind: 'chunk-review', chunkNum: 5, label: 'Tổng ôn & Khóa kiến thức Bài 17–21' },
  // Chặng 6: Bài 22–25 & Thi thử N5
  { kind: 'lesson-a', lessonNum: 22 },
  { kind: 'lesson-b', lessonNum: 22 },
  { kind: 'lesson-a', lessonNum: 23 },
  { kind: 'lesson-b', lessonNum: 23 },
  { kind: 'lesson-a', lessonNum: 24 },
  { kind: 'lesson-b', lessonNum: 24 },
  { kind: 'lesson-a', lessonNum: 25 },
  { kind: 'lesson-b', lessonNum: 25 },
  { kind: 'jlpt-practice', chunkNum: 6, label: 'Đọc Trung văn · Nghe hiểu · Hái sao N5', useMediumReading: true },
  { kind: 'final-exam' },
];

export function generateStageMap(options: {
  mode: RoadmapMode;
  /** Unique ID of the active CustomRoadmapConfig so each custom plan tracks its own progress independently. */
  customRoadmapId?: string | null;
  level: StudyLevel;
  textbookId?: string | null;
  userId?: string | null;
  snapshot: CmsSnapshot;
  startDate: string;
  dailyMinutesTarget: DailyMinutesTarget;
  totalStages?: number;
  studyWeekdays?: number[];
  skills?: StageSkill[];
  stageOverrides?: Record<number, CustomStageOverride>;
  chunkTitles?: Record<number, string>;
  includeKanaStarter?: boolean;
}): RoadmapStage[] {
  const {
    mode,
    customRoadmapId,
    level,
    textbookId,
    userId,
    snapshot,
    startDate,
    dailyMinutesTarget,
    totalStages = 20,
    studyWeekdays = ALL_WEEKDAYS,
    skills = DEFAULT_SKILLS,
    stageOverrides = {},
    chunkTitles = {},
    includeKanaStarter = false,
  } = options;

  const book = resolveActiveVocabTextbook(level, userId, textbookId);
  const levelLower = level.toLowerCase();
  const bookUnits = getUnitsForVocabTextbook(snapshot, level, book);
  const availableUnits = bookUnits.filter((u) => u.totalWords > 0);
  const grammarBooks = getLiveGrammarBooks(snapshot).filter((b) => b.level === level);
  const exactBookGrammar = grammarBooks.filter((b) => b.id === book.id);
  const fallbackGrammarBooks =
    exactBookGrammar.length > 0
      ? [...exactBookGrammar, ...grammarBooks.filter((b) => b.id !== book.id)]
      : grammarBooks.length > 0
        ? grammarBooks
        : getLiveGrammarBooks(snapshot);
  const grammarChapters = fallbackGrammarBooks.flatMap((b) =>
    b.chapters.map((c) => ({ bookId: b.id, bookTitle: b.title, chapter: c })),
  );
  const toolQuery = buildVocabToolQuery(level, book.id);
  const jlptQuery = level === 'N5' || level === 'N4' || level === 'N3' ? `?level=${level}` : '';
  const allowedSkills = new Set<StageSkill>(skills.length > 0 ? skills : DEFAULT_SKILLS);
  const enableKanaZeroChunk = level === 'N5' && includeKanaStarter;
  const kanaStageCount = enableKanaZeroChunk ? 5 : 0;
  const scheduledDates = generateScheduledDates(
    startDate,
    totalStages + kanaStageCount,
    studyWeekdays,
  );
  const modePrefix =
    mode === 'custom'
      ? customRoadmapId
        ? `custom-${customRoadmapId}-${levelLower}-${book.id}`
        : `custom-${levelLower}-${book.id}`
      : `fixed-${levelLower}-${book.id}`;

  const getUnitAt = (idx: number) => {
    const pool = availableUnits.length > 0 ? availableUnits : bookUnits;
    if (pool.length === 0) return null;
    return pool[idx % pool.length];
  };

  const getGrammarAt = (idx: number) => {
    if (grammarChapters.length === 0) return null;
    return grammarChapters[idx % grammarChapters.length];
  };

  const useMinna60Curriculum =
    level === 'N5' && book.id === 'minna-n5' && totalStages === 60;
  const jlptLevel = level === 'N5' || level === 'N4' || level === 'N3' ? level : 'N3';
  const paceWorkload = getPaceWorkload(dailyMinutesTarget);

  const buildLessonPaths = (lessonIdx: number) => {
    const unit = getUnitAt(lessonIdx);
    const unitNum = unit ? unit.id : lessonIdx + 1;
    const lessonNum = lessonIdx + 1;
    const unitLabel = unit ? unit.name : `Bài ${lessonNum} (${book.shortTitle})`;
    const unitPath = unit
      ? `/vocabulary/${levelLower}/book/${book.id}/${unit.dbUnitId ?? unit.id}`
      : `/vocabulary/${levelLower}/book/${book.id}`;
    const flashcardPath = unit
      ? `/flashcard/${levelLower}/book/${book.id}/${unit.dbUnitId ?? unit.id}`
      : `/flashcard/${levelLower}/book/${book.id}`;
    const quickQuizParams = new URLSearchParams({
      level,
      book: book.id,
      count: String(paceWorkload.vocabQuizCount),
    });
    if (unit) {
      quickQuizParams.set('unit', String(unit.id));
      if (unit.dbUnitId) quickQuizParams.set('unitDbId', unit.dbUnitId);
      if (unit.totalWords > 0) quickQuizParams.set('autoStart', '1');
    }
    const quizPath = `/vocabulary/quiz?${quickQuizParams.toString()}`;
    const writingParams = new URLSearchParams({
      level,
      book: book.id,
      unit: String(unitNum),
      autoStart: '1',
    });
    const writingPath = `/games?game=shooter&${writingParams.toString()}`;
    const kanjiGroupPath = `/kanji?level=${level}&group=${lessonNum}&size=${paceWorkload.kanjiCount}`;
    const grammarRef = getGrammarAt(lessonIdx);
    const grammarPath = grammarRef
      ? `/grammar/${grammarRef.bookId}/${grammarRef.chapter.id}`
      : '/grammar';
    const grammarLabel = grammarRef ? grammarRef.chapter.title : `Ngữ pháp Bài ${lessonNum}`;
    const listeningLessonPath = `/jlpt/listening?level=${jlptLevel}&lesson=${lessonNum}&limit=${paceWorkload.listeningLimit}`;
    const readingShortLessonPath = `/jlpt/reading-short?level=${jlptLevel}&lesson=${lessonNum}&limit=${paceWorkload.readingLimit}`;
    const readingMediumLessonPath = `/jlpt/reading-medium?level=${jlptLevel}&lesson=${lessonNum}&limit=${paceWorkload.readingLimit}`;
    const readingLongLessonPath = `/jlpt/reading-long?level=${jlptLevel}&lesson=${lessonNum}&limit=${paceWorkload.readingLimit}`;
    const starLessonPath = `/jlpt/star?level=${jlptLevel}&lesson=${lessonNum}&limit=${paceWorkload.starLimit}`;
    const kanjiQuizLessonPath = `/jlpt/kanji?level=${jlptLevel}&lesson=${lessonNum}&limit=${paceWorkload.jlptMcqLimit}`;
    const vocabQuizLessonPath = `/jlpt/vocab?level=${jlptLevel}&lesson=${lessonNum}&limit=${paceWorkload.jlptMcqLimit}`;
    const grammarQuizLessonPath = `/jlpt/grammar?level=${jlptLevel}&lesson=${lessonNum}&limit=${paceWorkload.jlptMcqLimit}`;
    const dojoSlashPath = `/games?game=slash&level=${level}&book=${book.id}&unit=${unitNum}`;
    const dojoListeningPath = `/games?game=listening&level=${level}&book=${book.id}&unit=${unitNum}`;
    const dojoMemoryPath = `/games?game=memory&level=${level}&book=${book.id}&unit=${unitNum}`;
    const dojoMatchPath = `/games?game=match&level=${level}&book=${book.id}&unit=${unitNum}`;
    const dojoShooterPath = `/games?game=shooter&level=${level}&book=${book.id}&unit=${unitNum}`;
    return {
      unitNum,
      lessonNum,
      unitLabel,
      unitPath,
      flashcardPath,
      quizPath,
      writingPath,
      kanjiGroupPath,
      grammarPath,
      grammarLabel,
      listeningLessonPath,
      readingShortLessonPath,
      readingMediumLessonPath,
      readingLongLessonPath,
      starLessonPath,
      kanjiQuizLessonPath,
      vocabQuizLessonPath,
      grammarQuizLessonPath,
      dojoSlashPath,
      dojoListeningPath,
      dojoMemoryPath,
      dojoMatchPath,
      dojoShooterPath,
    };
  };

  const stages: RoadmapStage[] = [];

  if (enableKanaZeroChunk) {
    const firstLesson = buildLessonPaths(0);
    const secondLesson = buildLessonPaths(1);
    const kanaChunkTitle =
      chunkTitles[0]?.trim() ||
      'Chặng 0 · Khởi động Bảng chữ cái Hiragana & Katakana (5 màn cho người mới từ số 0)';
    const kanaSpecs: Array<{
      title: string;
      theme: string;
      tasks: StageTask[];
    }> = [
      {
        title: 'Bảng chữ cái Hiragana (Phần 1: あ → の) & Phát âm',
        theme: 'Khởi động Ngày 1/5 · Làm quen 25 chữ Hiragana đầu tiên',
        tasks: [
          {
            id: `${modePrefix}-kana-s1-t1`,
            title: 'Nhận diện & phát âm Hiragana (あ・か・さ・た・な) qua Từ vựng Bài 1',
            subtitle: 'Nghe mẫu âm tiết tiếng Nhật và đọc to mặt chữ Hiragana cơ bản.',
            skill: 'vocab',
            minutes: 5,
            to: firstLesson.unitPath,
          },
          {
            id: `${modePrefix}-kana-s1-t2`,
            title: 'Lật thẻ Flashcard mặt chữ Hiragana (Bài 1)',
            subtitle: 'Phản xạ nhanh mặt chữ Hiragana ↔ âm đọc & nghĩa cơ bản.',
            skill: 'quiz',
            minutes: 4,
            to: firstLesson.flashcardPath,
          },
          {
            id: `${modePrefix}-kana-s1-t3`,
            title: 'Dojo: Thính giác Ninja (Nghe & Bắt âm Bài 1)',
            subtitle: 'Nghe phát âm tiếng Nhật và chạm đúng mặt chữ trong 3 phút.',
            skill: 'listening',
            minutes: 3,
            to: firstLesson.dojoListeningPath,
          },
        ],
      },
      {
        title: 'Bảng chữ cái Hiragana (Phần 2: は → ん) & Âm đục / Âm ghép',
        theme: 'Khởi động Ngày 2/5 · Hoàn tất 46 chữ Hiragana + Trường âm & Âm ngắt',
        tasks: [
          {
            id: `${modePrefix}-kana-s2-t1`,
            title: 'Luyện gõ mặt chữ Hiragana (Bài 1)',
            subtitle: 'Gõ chuẩn trường âm (おう/えい), âm ngắt (っ) và âm ghép (きゃ/しゅ/ちょ).',
            skill: 'vocab',
            minutes: 5,
            to: firstLesson.writingPath,
          },
          {
            id: `${modePrefix}-kana-s2-t2`,
            title: 'Dojo: Lật Thẻ Ký Ức (Ghép cặp mặt chữ Bài 1)',
            subtitle: 'Lật 12 thẻ bùa Nhật để nhớ sâu toàn bộ bảng Hiragana.',
            skill: 'quiz',
            minutes: 4,
            to: firstLesson.dojoMemoryPath,
          },
          {
            id: `${modePrefix}-kana-s2-t3`,
            title: 'Nghe hội thoại chào hỏi cơ bản N5 (Bài 1)',
            subtitle: 'Làm quen nhịp điệu câu chào hỏi tiếng Nhật kèm Transcript Hiragana.',
            skill: 'listening',
            minutes: 4,
            to: firstLesson.listeningLessonPath,
          },
        ],
      },
      {
        title: 'Bảng chữ cái Katakana (Phần 1: ア → ノ) & Từ ngoại lai',
        theme: 'Khởi động Ngày 3/5 · 25 chữ Katakana đầu tiên qua từ mượn tiếng Anh',
        tasks: [
          {
            id: `${modePrefix}-kana-s3-t1`,
            title: 'Đọc mặt chữ Katakana & từ mượn thông dụng (Bài 2)',
            subtitle: 'Phân biệt các nét cứng của Katakana với Hiragana tương ứng.',
            skill: 'vocab',
            minutes: 5,
            to: secondLesson.unitPath,
          },
          {
            id: `${modePrefix}-kana-s3-t2`,
            title: 'Dojo: Nối Cặp 2 Cột (Liên kết mặt chữ Bài 2)',
            subtitle: 'Nối nhanh mặt chữ với nghĩa Việt để không nhầm ソ/ン, シ/ツ.',
            skill: 'quiz',
            minutes: 4,
            to: secondLesson.dojoMatchPath,
          },
          {
            id: `${modePrefix}-kana-s3-t3`,
            title: `Làm quen ${paceWorkload.kanjiCount} chữ Kanji tượng hình đầu tiên (Nhóm Bài 1)`,
            subtitle: 'Xem cách người Nhật kết hợp Hiragana, Katakana và Kanji.',
            skill: 'kanji',
            minutes: 4,
            to: firstLesson.kanjiGroupPath,
          },
        ],
      },
      {
        title: 'Bảng chữ cái Katakana (Phần 2: ハ → ン) & Phản xạ tốc độ',
        theme: 'Khởi động Ngày 4/5 · Hoàn tất 46 chữ Katakana & Trường âm ー',
        tasks: [
          {
            id: `${modePrefix}-kana-s4-t1`,
            title: 'Luyện gõ chính tả Hiragana & Katakana (Bài 2)',
            subtitle: 'Kiểm tra khả năng đọc & gõ lại chính xác không cần nhìn bảng.',
            skill: 'vocab',
            minutes: 5,
            to: secondLesson.writingPath,
          },
          {
            id: `${modePrefix}-kana-s4-t2`,
            title: 'Dojo: Chém Hoa Quả Mặt Chữ (Bài 1)',
            subtitle: 'Phản xạ mắt nhìn nghĩa Việt — chém ngay chữ Nhật tương ứng.',
            skill: 'quiz',
            minutes: 4,
            to: firstLesson.dojoSlashPath,
          },
          {
            id: `${modePrefix}-kana-s4-t3`,
            title: 'Đọc câu ngắn bằng Hiragana/Katakana (Bài đọc 1)',
            subtitle: 'Tập đọc trôi chảy các câu giới thiệu bản thân đầu tiên.',
            skill: 'reading',
            minutes: 4,
            to: firstLesson.readingShortLessonPath,
          },
        ],
      },
      {
        title: 'Thi vượt rào Bảng chữ cái Kana (Mở khóa vào Bài 1)',
        theme: 'Khởi động Ngày 5/5 · Chốt chắc 92 chữ Hiragana & Katakana trước khi vào Bài 1',
        tasks: [
          {
            id: `${modePrefix}-kana-s5-t1`,
            title: `Bài kiểm tra phản xạ Mặt chữ & Từ vựng Bài 1 (${paceWorkload.vocabQuizCount} câu)`,
            subtitle: 'Đạt ≥ 80% để chính thức tốt nghiệp Bảng chữ cái Kana.',
            skill: 'quiz',
            minutes: 5,
            to: firstLesson.quizPath,
          },
          {
            id: `${modePrefix}-kana-s5-t2`,
            title: 'Dojo Boss: Chém Từ Vựng Cầu Anh Đào (Bài 1)',
            subtitle: 'Gõ Hiragana hoặc chạm chọn để hạ Yōkai bảo vệ Cầu Anh Đào.',
            skill: 'vocab',
            minutes: 5,
            to: firstLesson.dojoShooterPath,
          },
        ],
      },
    ];

    kanaSpecs.forEach((spec, kIdx) => {
      const stNum = kIdx + 1;
      const override = stageOverrides[stNum];
      const removedSet = new Set(override?.removedTaskIds ?? []);
      const filteredBase = scaleTasksToDailyTarget(
        spec.tasks.filter((t) => !removedSet.has(t.id)),
        dailyMinutesTarget,
      );
      const tasks = [...filteredBase, ...(override?.extraTasks ?? [])];
      stages.push({
        stageNumber: stNum,
        id: `${modePrefix}-kana-s${stNum}`,
        chunkNumber: 0,
        chunkTitle: kanaChunkTitle,
        title: override?.title?.trim() ? override.title.trim() : spec.title,
        theme: spec.theme,
        scheduledDate: scheduledDates[kIdx] ?? addDaysToDateKey(startDate, kIdx),
        minOnlineMinutes: dailyMinutesTarget,
        tasks,
      });
    });
  }

  for (let i = 0; i < totalStages; i += 1) {
    const stageNumber = i + 1 + kanaStageCount;
    const chunkNumber = Math.floor(i / 10) + 1;
    const stageId = `${modePrefix}-s${i + 1}`;
    const candidateTasks: StageTask[] = [];
    let theme = '';
    let title = '';
    const totalChunks = Math.max(1, Math.ceil(totalStages / 10));
    const customChunkTitle = chunkTitles[chunkNumber]?.trim();
    const defaultGenericChunkTitle =
      chunkNumber === totalChunks
        ? `Chặng ${chunkNumber} · Thực chiến 5 kỹ năng & Về đích JLPT ${level}`
        : `Chặng ${chunkNumber} · Chu kỳ 5 kỹ năng (${book.shortTitle})`;
    const chunkTitle =
      customChunkTitle ||
      (useMinna60Curriculum
        ? MINNA_N5_CHUNK_TITLES[chunkNumber]
        : defaultGenericChunkTitle);

    if (useMinna60Curriculum) {
      const slot = MINNA_N5_60_SLOTS[i];
      if (slot.kind === 'lesson-a') {
        const { unitLabel, unitPath, kanjiGroupPath, listeningLessonPath } = buildLessonPaths(
          slot.lessonNum - 1,
        );
        title = `Nạp Từ vựng, Kanji & Nghe ngắn · ${unitLabel}`;
        theme = `Bài ${slot.lessonNum} (Ngày 1/2: Nạp từ → Chữ Hán → Phản xạ nghe)`;
        if (allowedSkills.has('vocab')) {
          candidateTasks.push({
            id: `${stageId}-t1`,
            title: `Đọc từ vựng & lật Flashcard · ${unitLabel}`,
            subtitle: 'Nghe phát âm, gắn ★ các từ dễ quên rồi lật nhanh Flashcard kiểm tra nghĩa.',
            skill: 'vocab',
            minutes: 6,
            to: unitPath,
          });
        }
        if (allowedSkills.has('kanji')) {
          candidateTasks.push({
            id: `${stageId}-t2`,
            title: `Học ${paceWorkload.kanjiCount} chữ Kanji N5 · Nhóm Bài ${slot.lessonNum}`,
            subtitle: `Chỉ lọc đúng ${paceWorkload.kanjiCount} chữ Kanji của Bài ${slot.lessonNum} để học âm Hán Việt, On-Kun & tập viết nét.`,
            skill: 'kanji',
            minutes: 5,
            to: kanjiGroupPath,
          });
        }
        if (allowedSkills.has('listening')) {
          candidateTasks.push({
            id: `${stageId}-t3`,
            title: `Vi-bài tập Nghe hiểu & Bắt âm N5 (Bài ${slot.lessonNum})`,
            subtitle: `Mở đúng ${paceWorkload.listeningLimit} đoạn hội thoại ngắn của Bài này, nghe và mở Transcript đọc nhại.`,
            skill: 'listening',
            minutes: 4,
            to: listeningLessonPath,
          });
        }
      } else if (slot.kind === 'lesson-b') {
        const { unitLabel, quizPath, grammarPath, grammarLabel, writingPath } = buildLessonPaths(
          slot.lessonNum - 1,
        );
        title = `Quiz 24h & Ngữ pháp · Bài ${slot.lessonNum}`;
        theme = `Bài ${slot.lessonNum} (Ngày 2/2: Củng cố & Đặt câu)`;
        if (allowedSkills.has('quiz')) {
          candidateTasks.push({
            id: `${stageId}-t1`,
            title: `Quiz nhanh ${paceWorkload.vocabQuizCount} câu · ${unitLabel}`,
            subtitle: 'Nhắc lại từ vựng vừa học sau 24 giờ để khóa trí nhớ dài hạn.',
            skill: 'quiz',
            minutes: 4,
            to: quizPath,
          });
        }
        if (allowedSkills.has('grammar')) {
          candidateTasks.push({
            id: `${stageId}-t2`,
            title: `Học ${grammarLabel}`,
            subtitle: 'Nắm công thức kết hợp, ví dụ mẫu và làm bài tập vận dụng của đúng bài này.',
            skill: 'grammar',
            minutes: 6,
            to: grammarPath,
          });
        }
        if (allowedSkills.has('vocab')) {
          candidateTasks.push({
            id: `${stageId}-t3`,
            title: `Luyện gõ chính tả · Bài ${slot.lessonNum}`,
            subtitle: `Vào gõ ngay các từ vựng của riêng Bài ${slot.lessonNum} (chuẩn trường âm & âm ngắt).`,
            skill: 'vocab',
            minutes: 4,
            to: writingPath,
          });
        }
      } else if (slot.kind === 'lesson-ab') {
        const { unitLabel, unitPath, quizPath, grammarPath, grammarLabel } = buildLessonPaths(
          slot.lessonNum - 1,
        );
        title = `Trọn gói Bài ${slot.lessonNum} · Từ vựng & Ngữ pháp`;
        theme = `Bài ${slot.lessonNum} (Ý kiến & Trích dẫn)`;
        if (allowedSkills.has('vocab')) {
          candidateTasks.push({
            id: `${stageId}-t1`,
            title: `Đọc từ vựng ${unitLabel}`,
            subtitle: 'Học nhanh bộ từ vựng Bài 21 và đánh dấu từ cần ôn.',
            skill: 'vocab',
            minutes: 5,
            to: unitPath,
          });
        }
        if (allowedSkills.has('grammar')) {
          candidateTasks.push({
            id: `${stageId}-t2`,
            title: `Học ${grammarLabel}`,
            subtitle: 'Thành thạo ～と思います, ～と言います và ～でしょう？',
            skill: 'grammar',
            minutes: 6,
            to: grammarPath,
          });
        }
        if (allowedSkills.has('quiz')) {
          candidateTasks.push({
            id: `${stageId}-t3`,
            title: `Quiz chốt Bài ${slot.lessonNum}`,
            subtitle: 'Kiểm tra nhanh từ vựng vừa nạp.',
            skill: 'quiz',
            minutes: 4,
            to: quizPath,
          });
        }
      } else if (slot.kind === 'jlpt-practice') {
        const chunkLessonPaths = buildLessonPaths(slot.chunkNum - 1);
        title = slot.label;
        theme = `Chặng ${slot.chunkNum} — Thực chiến Đọc hiểu · Nghe hiểu · Hái sao`;
        if (allowedSkills.has('reading')) {
          candidateTasks.push({
            id: `${stageId}-t1`,
            title: slot.useMediumReading
              ? `Đọc hiểu Trung văn N5 (Bài ${slot.chunkNum})`
              : `Đọc hiểu Đoản văn N5 (Bài ${slot.chunkNum})`,
            subtitle: slot.useMediumReading
              ? 'Mở đúng bài Trung văn của Chặng này và trả lời câu hỏi lý giải.'
              : 'Mở đúng bài Đoản văn của Chặng này (có Furigana & giải thích).',
            skill: 'reading',
            minutes: 6,
            to: slot.useMediumReading
              ? chunkLessonPaths.readingMediumLessonPath
              : chunkLessonPaths.readingShortLessonPath,
          });
        }
        if (allowedSkills.has('listening')) {
          candidateTasks.push({
            id: `${stageId}-t2`,
            title: `Luyện Nghe hiểu N5 (Bài nghe Chặng ${slot.chunkNum})`,
            subtitle: 'Nghe hội thoại tình huống của Chặng này kèm phát âm & transcript.',
            skill: 'listening',
            minutes: 6,
            to: chunkLessonPaths.listeningLessonPath,
          });
        }
        if (allowedSkills.has('reading') || allowedSkills.has('grammar')) {
          candidateTasks.push({
            id: `${stageId}-t3`,
            title: `Luyện Hái sao (★) N5 (Nhóm Chặng ${slot.chunkNum})`,
            subtitle: `Sắp xếp ${paceWorkload.starLimit} câu Hái sao ★ trọng tâm của Chặng này.`,
            skill: 'reading',
            minutes: 4,
            to: chunkLessonPaths.starLessonPath,
          });
        }
      } else if (slot.kind === 'chunk-review') {
        const chunkLessonPaths = buildLessonPaths(slot.chunkNum - 1);
        title = slot.label;
        theme = `Chặng ${slot.chunkNum} — Review Day (Không nạp bài mới)`;
        if (allowedSkills.has('review')) {
          candidateTasks.push({
            id: `${stageId}-t1`,
            title: 'Xử lý toàn bộ Bài sai cần ôn',
            subtitle: 'Làm lại các câu sai trong chặng cho tới khi đạt 100%.',
            skill: 'review',
            minutes: 5,
            to: '/grammar/mistakes',
          });
          candidateTasks.push({
            id: `${stageId}-t2`,
            title: `Ôn từ đánh dấu ★ (${book.shortTitle})`,
            subtitle: 'Rà lại toàn bộ từ khó bạn đã gắn sao trong chặng vừa qua.',
            skill: 'review',
            minutes: 4,
            to: `/vocabulary/unmastered${toolQuery}`,
          });
        }
        if (allowedSkills.has('quiz')) {
          candidateTasks.push({
            id: `${stageId}-t3`,
            title: `Quiz tổng hợp Chặng ${slot.chunkNum}`,
            subtitle: `Đánh giá ${paceWorkload.jlptMcqLimit} câu ngữ pháp trọng tâm của Chặng trước khi sang chặng mới.`,
            skill: 'quiz',
            minutes: 6,
            to: chunkLessonPaths.grammarQuizLessonPath,
          });
        }
      } else {
        title = 'Thi thử Toàn bộ JLPT N5 (Full Test — Về đích)';
        theme = 'Màn 60 · Hoàn tất 25 bài N5';
        candidateTasks.push(
          {
            id: `${stageId}-t1`,
            title: 'Làm đề Thi thử Toàn bộ JLPT N5 (Full Test)',
            subtitle: 'Tổng kiểm tra Chữ Hán – Từ vựng – Ngữ pháp – Đọc hiểu – Nghe hiểu có bấm giờ.',
            skill: 'quiz',
            minutes: 15,
            to: `/jlpt/full-test${jlptQuery}`,
          },
          {
            id: `${stageId}-t2`,
            title: 'Rà soát lỗi sai cuối cùng & Xuất phiếu ôn PDF',
            subtitle: 'Chốt toàn bộ lỗ hổng để sẵn sàng đỗ JLPT N5.',
            skill: 'review',
            minutes: 5,
            to: '/grammar/mistakes',
          },
        );
      }
    } else if (i === totalStages - 1 && totalStages >= 10) {
      title = `Thi thử Toàn bộ JLPT ${level} (Full Test — Về đích)`;
      theme = `Màn ${stageNumber} · Tổng lực 5 kỹ năng & Hoàn tất ${book.shortTitle}`;
      if (allowedSkills.has('quiz') || allowedSkills.has('reading') || allowedSkills.has('listening')) {
        candidateTasks.push({
          id: `${stageId}-t1`,
          title: `Làm đề Thi thử Toàn bộ JLPT ${level} (Full Test)`,
          subtitle: 'Đánh giá tổng lực Chữ Hán – Từ vựng – Ngữ pháp – Đọc hiểu – Nghe hiểu có bấm giờ.',
          skill: 'quiz',
          minutes: 15,
          to: `/jlpt/full-test${jlptQuery}`,
        });
      }
      if (allowedSkills.has('review')) {
        candidateTasks.push({
          id: `${stageId}-t2`,
          title: 'Rà soát lỗi sai cuối chặng & Xuất phiếu ôn tập',
          subtitle: 'Chốt toàn bộ lỗ hổng đã tích lũy trước khi qua trình độ mới.',
          skill: 'review',
          minutes: 5,
          to: '/grammar/mistakes',
        });
      }
    } else {
      const dayInCycle = i % 7;
      const unitIndex = Math.floor((i * 2) / 7) + (dayInCycle >= 3 ? 1 : 0);
      const curPaths = buildLessonPaths(unitIndex);
      const {
        lessonNum,
        unitLabel,
        unitPath,
        flashcardPath,
        quizPath,
        writingPath,
        kanjiGroupPath,
        grammarPath,
        grammarLabel,
        listeningLessonPath,
        readingShortLessonPath,
        readingMediumLessonPath,
        readingLongLessonPath,
        starLessonPath,
        kanjiQuizLessonPath,
        vocabQuizLessonPath,
        grammarQuizLessonPath,
        dojoSlashPath,
        dojoListeningPath,
      } = curPaths;
      const prevPaths = buildLessonPaths(Math.max(0, unitIndex - 1));
      const grammarRef = getGrammarAt(Math.floor(i / 2));
      const resolvedGrammarPath = grammarRef
        ? `/grammar/${grammarRef.bookId}/${grammarRef.chapter.id}`
        : grammarPath;
      const resolvedGrammarLabel = grammarRef ? grammarRef.chapter.title : grammarLabel;

      switch (dayInCycle) {
        case 0: {
          title = `Nạp Từ vựng, Kanji & Nghe ngắn · ${unitLabel}`;
          theme = 'Ngày 1/7 · Nạp mặt chữ + Chạm phản xạ nghe mỗi ngày';
          if (allowedSkills.has('vocab')) {
            candidateTasks.push({
              id: `${stageId}-t1`,
              title: `Đọc từ vựng & lật Flashcard · ${unitLabel}`,
              subtitle: `Học ${paceWorkload.vocabCount} từ trọng tâm, gắn ★ từ khó rồi lật nhanh Flashcard (${book.shortTitle}).`,
              skill: 'vocab',
              minutes: 6,
              to: unitPath,
            });
          }
          if (allowedSkills.has('kanji')) {
            candidateTasks.push({
              id: `${stageId}-t2`,
              title: `Học ${paceWorkload.kanjiCount} chữ Kanji ${level} · Nhóm Bài ${lessonNum}`,
              subtitle: `Chỉ lọc đúng ${paceWorkload.kanjiCount} chữ Kanji thuộc Nhóm Bài ${lessonNum} để học âm đọc & tập viết nét.`,
              skill: 'kanji',
              minutes: 5,
              to: kanjiGroupPath,
            });
          }
          if (allowedSkills.has('listening')) {
            candidateTasks.push({
              id: `${stageId}-t3`,
              title: `Vi-bài tập Nghe hiểu ${level} (Bài nghe ${lessonNum})`,
              subtitle: `Mở đúng ${paceWorkload.listeningLimit} đoạn hội thoại của Bài hôm nay, nghe và bật Transcript đọc nhại.`,
              skill: 'listening',
              minutes: 4,
              to: listeningLessonPath,
            });
          }
          break;
        }
        case 1: {
          title = 'Nhắc 24h, Ngữ pháp & Hái sao ★';
          theme = 'Ngày 2/7 · Khóa trí nhớ 24h + Ghép cấu trúc câu';
          if (allowedSkills.has('quiz')) {
            candidateTasks.push({
              id: `${stageId}-t1`,
              title: `Quiz nhắc lại 24h (${paceWorkload.vocabQuizCount} câu) · ${unitLabel}`,
              subtitle: 'Kiểm tra ngay từ vựng vừa nạp ở Màn trước để giữ trí nhớ dài hạn.',
              skill: 'quiz',
              minutes: 4,
              to: quizPath,
            });
          }
          if (allowedSkills.has('grammar')) {
            candidateTasks.push({
              id: `${stageId}-t2`,
              title: `Học ${resolvedGrammarLabel}`,
              subtitle: `Nắm ${paceWorkload.grammarCount} mẫu công thức, ví dụ và làm bài tập vận dụng tự động.`,
              skill: 'grammar',
              minutes: 6,
              to: resolvedGrammarPath,
            });
          }
          if (allowedSkills.has('reading')) {
            candidateTasks.push({
              id: `${stageId}-t3`,
              title: `Vi-bài tập Hái sao (★) ${level} (Bài ${lessonNum})`,
              subtitle: `Giải ${paceWorkload.starLimit} câu xếp trật tự từ & trợ từ của đúng Bài học hôm nay.`,
              skill: 'reading',
              minutes: 4,
              to: starLessonPath,
            });
          }
          break;
        }
        case 2: {
          title = 'Gõ chính tả, Đọc Đoản văn & Dojo';
          theme = 'Ngày 3/7 · Chủ động viết đúng & đọc lướt nắm ý chính';
          if (allowedSkills.has('vocab')) {
            candidateTasks.push({
              id: `${stageId}-t1`,
              title: `Luyện gõ chính tả · ${unitLabel}`,
              subtitle: 'Vào gõ ngay từ vựng của riêng bài này để không nhầm trường âm & âm ngắt.',
              skill: 'vocab',
              minutes: 4,
              to: writingPath,
            });
          }
          if (allowedSkills.has('reading')) {
            candidateTasks.push({
              id: `${stageId}-t2`,
              title: `Đọc hiểu Đoản văn ${level} (Bài đọc ${lessonNum})`,
              subtitle: 'Mở thẳng Bài đọc ngắn số này, luyện tìm thông tin chính trong 4 phút.',
              skill: 'reading',
              minutes: 5,
              to: readingShortLessonPath,
            });
          }
          if (allowedSkills.has('quiz') || allowedSkills.has('vocab')) {
            candidateTasks.push({
              id: `${stageId}-t3`,
              title: `Dojo Mini-game: Chém Hoa Quả · ${unitLabel}`,
              subtitle: 'Giải trí 3 phút chém đúng bộ từ vựng của bài đang học.',
              skill: 'quiz',
              minutes: 3,
              to: dojoSlashPath,
            });
          }
          break;
        }
        case 3: {
          title = `Từ vựng mới, Kanji JLPT & Nghe · ${unitLabel}`;
          theme = 'Ngày 4/7 · Mở rộng vốn từ + Phản xạ chữ Hán & nghe';
          if (allowedSkills.has('vocab')) {
            candidateTasks.push({
              id: `${stageId}-t1`,
              title: `Lật Flashcard tốc độ · ${unitLabel}`,
              subtitle: `Nạp nhóm từ vựng mới của ${unitLabel} & đánh dấu ★ từ khó.`,
              skill: 'vocab',
              minutes: 5,
              to: flashcardPath,
            });
          }
          if (allowedSkills.has('kanji')) {
            candidateTasks.push({
              id: `${stageId}-t2`,
              title: `Trắc nghiệm Kanji JLPT ${level} (Nhóm Bài ${lessonNum})`,
              subtitle: `Giải ${paceWorkload.jlptMcqLimit} câu chọn cách đọc Hiragana / chữ Hán của bài học hôm nay.`,
              skill: 'kanji',
              minutes: 5,
              to: kanjiQuizLessonPath,
            });
          }
          if (allowedSkills.has('listening')) {
            candidateTasks.push({
              id: `${stageId}-t3`,
              title: `Luyện Nghe hiểu & Transcript ${level} (Bài nghe ${lessonNum})`,
              subtitle: `Mở đúng ${paceWorkload.listeningLimit} đoạn hội thoại của Bài này và bắt từ khóa câu hỏi.`,
              skill: 'listening',
              minutes: 4,
              to: listeningLessonPath,
            });
          }
          break;
        }
        case 4: {
          title = 'Quiz 24h, Ngữ pháp & Đọc hiểu';
          theme = 'Ngày 5/7 · Nối mệnh đề nâng cao + Phân tích mạch văn';
          if (allowedSkills.has('quiz')) {
            candidateTasks.push({
              id: `${stageId}-t1`,
              title: `Quiz nhanh 24h · ${prevPaths.unitLabel}`,
              subtitle: 'Quét lại bài hôm qua để đạt ≥ 80% trước khi chuyển cấu trúc mới.',
              skill: 'quiz',
              minutes: 4,
              to: prevPaths.quizPath,
            });
          }
          if (allowedSkills.has('grammar')) {
            candidateTasks.push({
              id: `${stageId}-t2`,
              title: `Học ${resolvedGrammarLabel}`,
              subtitle: 'Phân biệt sắc thái với các mẫu tương đồng và làm bài tập thực hành.',
              skill: 'grammar',
              minutes: 6,
              to: resolvedGrammarPath,
            });
          }
          if (allowedSkills.has('reading')) {
            candidateTasks.push({
              id: `${stageId}-t3`,
              title:
                level === 'N5'
                  ? `Đọc hiểu Đoản văn ${level} (Bài đọc ${lessonNum})`
                  : `Đọc hiểu Trung văn ${level} (Bài đọc ${lessonNum})`,
              subtitle:
                level === 'N5'
                  ? 'Mở thẳng Bài đọc ngắn của ngày hôm nay kèm câu hỏi suy luận.'
                  : 'Mở thẳng Bài đọc Trung văn của ngày hôm nay, xác định câu chủ đề.',
              skill: 'reading',
              minutes: 5,
              to:
                level === 'N5'
                  ? readingShortLessonPath
                  : readingMediumLessonPath,
            });
          }
          break;
        }
        case 5: {
          title = 'Thực chiến Phòng thi 5 Kỹ năng';
          theme = 'Ngày 6/7 · Mondai JLPT tổng hợp + Thính giác Ninja';
          if (allowedSkills.has('quiz') || allowedSkills.has('vocab')) {
            candidateTasks.push({
              id: `${stageId}-t1`,
              title: `Mondai Từ vựng JLPT ${level} (Bài ${lessonNum})`,
              subtitle: `Giải ${paceWorkload.jlptMcqLimit} câu chọn từ đúng ngữ cảnh thuộc phạm vi bài học này.`,
              skill: 'quiz',
              minutes: 5,
              to: vocabQuizLessonPath,
            });
          }
          if (allowedSkills.has('reading')) {
            candidateTasks.push({
              id: `${stageId}-t2`,
              title:
                level === 'N5'
                  ? `Đọc hiểu Trung văn N5 (Bài đọc ${lessonNum})`
                  : `Đọc hiểu Trường văn ${level} (Bài đọc ${lessonNum})`,
              subtitle: 'Mở thẳng bài đọc nâng cao của ngày hôm nay & đối chiếu giải thích.',
              skill: 'reading',
              minutes: 6,
              to:
                level === 'N5'
                  ? readingMediumLessonPath
                  : readingLongLessonPath,
            });
          }
          if (allowedSkills.has('listening')) {
            candidateTasks.push({
              id: `${stageId}-t3`,
              title: `Dojo Mini-game: Thính giác Ninja · ${unitLabel}`,
              subtitle: 'Ẩn mặt chữ, nghe giọng đọc tiếng Nhật và bắt đúng từ của bài này.',
              skill: 'listening',
              minutes: 3,
              to: dojoListeningPath,
            });
          }
          break;
        }
        default: {
          title = 'Review Day · Dọn sạch lỗi sai & Tổng ôn tuần';
          theme = 'Ngày 7/7 · Không nạp bài mới — Khóa chắc 100% kiến thức tuần';
          if (allowedSkills.has('review')) {
            candidateTasks.push({
              id: `${stageId}-t1`,
              title: 'Xử lý toàn bộ Bài sai cần ôn',
              subtitle: 'Làm lại tất cả câu ngữ pháp & từ vựng từng trả lời nhầm trong tuần.',
              skill: 'review',
              minutes: 5,
              to: '/grammar/mistakes',
            });
            candidateTasks.push({
              id: `${stageId}-t2`,
              title: `Ôn từ đánh dấu ★ (${book.shortTitle})`,
              subtitle: 'Rà soát kho từ khó bạn đã gắn sao để hạ tỷ lệ quên xuống 0%.',
              skill: 'review',
              minutes: 4,
              to: `/vocabulary/unmastered${toolQuery}`,
            });
          }
          if (allowedSkills.has('quiz')) {
            candidateTasks.push({
              id: `${stageId}-t3`,
              title: `Mini-test Ngữ pháp JLPT ${level} (Chốt tuần · Bài ${lessonNum})`,
              subtitle: `Kiểm tra ${paceWorkload.jlptMcqLimit} câu ngữ pháp cuối tuần để sẵn sàng bước sang chu kỳ mới.`,
              skill: 'quiz',
              minutes: 5,
              to: grammarQuizLessonPath,
            });
          }
          break;
        }
      }
    }

    // Fallback: guarantee every stage has at least 1 actionable task even if user unchecked many skills
    if (candidateTasks.length === 0) {
      const { unitPath } = buildLessonPaths(0);
      candidateTasks.push({
        id: `${stageId}-fallback`,
        title: `Luyện tập nhanh ${book.shortTitle} (${level})`,
        subtitle: `Hoàn thành phiên luyện tập ${dailyMinutesTarget} phút để giữ chuỗi học hằng ngày.`,
        skill: 'vocab',
        minutes: dailyMinutesTarget,
        to: unitPath,
      });
    }

    const override = stageOverrides[stageNumber];
    const removedSet = new Set(override?.removedTaskIds ?? []);
    const filteredBase = override?.replaceBaseTasks
      ? []
      : scaleTasksToDailyTarget(
          candidateTasks.filter((t) => !removedSet.has(t.id)),
          dailyMinutesTarget,
        );
    const tasks = [...filteredBase, ...(override?.extraTasks ?? [])];
    const resolvedTitle = override?.title?.trim() ? override.title.trim() : title;
    const resolvedTheme = override?.theme?.trim() ? override.theme.trim() : theme;

    stages.push({
      stageNumber,
      id: stageId,
      chunkNumber,
      chunkTitle,
      title: resolvedTitle,
      theme: resolvedTheme,
      scheduledDate:
        scheduledDates[i + kanaStageCount] ?? addDaysToDateKey(startDate, i + kanaStageCount),
      minOnlineMinutes: dailyMinutesTarget,
      tasks,
    });
  }

  return stages;
}

/**
 * Builds a real Admin-style curriculum catalog for any (level, textbook) so users
 * building a custom roadmap can assign specific Units, Grammar chapters, Kanji sets,
 * and JLPT modules directly into any Stage (Màn).
 */
export function buildCurriculumTaskCatalog(options: {
  snapshot: CmsSnapshot;
  level: StudyLevel;
  textbookId?: string | null;
  userId?: string | null;
}): CurriculumTaskPreset[] {
  const { snapshot, level, textbookId, userId } = options;
  const book = resolveActiveVocabTextbook(level, userId, textbookId);
  const lvlLower = level.toLowerCase();
  const toolQuery = buildVocabToolQuery(level, book.id);
  const jlptQuery = level === 'N5' || level === 'N4' || level === 'N3' ? `?level=${level}` : '';
  const presets: CurriculumTaskPreset[] = [];

  const units = getUnitsForVocabTextbook(snapshot, level, book);
  for (const unit of units) {
    const unitKey = unit.dbUnitId ?? unit.id;
    const countLabel = unit.totalWords > 0 ? ` (${unit.totalWords} từ)` : '';
    presets.push({
      key: `vocab-read-${unitKey}`,
      group: `Từ vựng · ${book.shortTitle}`,
      title: `Đọc từ vựng: ${unit.name}${countLabel}`,
      subtitle: `Học bảng từ, nghe phát âm & đánh dấu ★ (${book.title}).`,
      skill: 'vocab',
      minutes: 5,
      to: `/vocabulary/${lvlLower}/book/${book.id}/${unitKey}`,
    });
    presets.push({
      key: `vocab-fc-${unitKey}`,
      group: `Flashcard · ${book.shortTitle}`,
      title: `Flashcard: ${unit.name}${countLabel}`,
      subtitle: 'Ôn thẻ lật Hiragana/Kanji ↔ nghĩa tiếng Việt.',
      skill: 'vocab',
      minutes: 4,
      to: `/flashcard/${lvlLower}/book/${book.id}/${unitKey}`,
    });
    const quizParams = new URLSearchParams({
      level,
      book: book.id,
      unit: String(unit.id),
    });
    if (unit.dbUnitId) quizParams.set('unitDbId', unit.dbUnitId);
    if (unit.totalWords > 0) quizParams.set('autoStart', '1');
    presets.push({
      key: `vocab-quiz-${unitKey}`,
      group: `Luyện Quiz · ${book.shortTitle}`,
      title: `Quiz nhanh: ${unit.name}`,
      subtitle: 'Trắc nghiệm 4 đáp án khóa trí nhớ ngay lập tức.',
      skill: 'quiz',
      minutes: 5,
      to: `/vocabulary/quiz?${quizParams.toString()}`,
    });
    presets.push({
      key: `minigame-shooter-${unitKey}`,
      group: `Mini-game Dojo · ${book.shortTitle}`,
      title: `Chém Từ Vựng (Ninja): ${unit.name}`,
      subtitle: 'Gõ Romaji / chạm bùa tiêu diệt Yōkai theo đúng bài học này.',
      skill: 'vocab',
      minutes: 4,
      to: `/games?game=shooter&level=${level}&book=${book.id}&unit=${unit.id}`,
    });
  }

  presets.push(
    {
      key: `minigame-slash-${book.id}`,
      group: `Mini-game Dojo · ${book.shortTitle}`,
      title: `Mini-game Chém Hoa Quả Từ Vựng (${book.shortTitle})`,
      subtitle: 'Nhìn nghĩa tiếng Việt phía trên, vuốt chém đôi quả cầu tiếng Nhật đúng nghĩa.',
      skill: 'vocab',
      minutes: 4,
      to: `/games?game=slash&level=${level}&book=${book.id}`,
    },
    {
      key: `minigame-match-${book.id}`,
      group: `Mini-game Dojo · ${book.shortTitle}`,
      title: `Mini-game Nối Cặp 2 Cột (Kanji & Từ vựng ${level})`,
      subtitle: 'Nối nhanh Chữ Hán ↔ Nghĩa, Chữ Hán ↔ Âm đọc, Từ vựng & Ngữ pháp.',
      skill: 'kanji',
      minutes: 4,
      to: `/games?game=match&level=${level}&book=${book.id}`,
    },
    {
      key: `minigame-memory-${book.id}`,
      group: `Mini-game Dojo · ${book.shortTitle}`,
      title: `Mini-game Lật Thẻ Ký Ức (${book.shortTitle})`,
      subtitle: 'Lật mở 12 thẻ bùa tìm cặp Từ vựng / Kanji ↔ Nghĩa Việt.',
      skill: 'vocab',
      minutes: 4,
      to: `/games?game=memory&level=${level}&book=${book.id}`,
    },
    {
      key: `minigame-truefalse-${book.id}`,
      group: `Mini-game Dojo · ${book.shortTitle}`,
      title: `Mini-game Phản Xạ Đúng / Sai 45s (${level})`,
      subtitle: 'Phán đoán siêu tốc cặp Từ vựng & Kanji Đúng (○) hay Sai (×).',
      skill: 'quiz',
      minutes: 3,
      to: `/games?game=truefalse&level=${level}&book=${book.id}`,
    },
    {
      key: `minigame-listening-${book.id}`,
      group: `Mini-game Dojo · ${book.shortTitle}`,
      title: `Mini-game Thính Giác Ninja (${book.shortTitle})`,
      subtitle: 'Nghe phát âm tiếng Nhật và bắt đúng mục tiêu.',
      skill: 'listening',
      minutes: 4,
      to: `/games?game=listening&level=${level}&book=${book.id}`,
    },
  );

  const levelGrammarBooks = getLiveGrammarBooks(snapshot).filter((b) => b.level === level);
  const grammarList = levelGrammarBooks.length > 0 ? levelGrammarBooks : getLiveGrammarBooks(snapshot);
  for (const gBook of grammarList) {
    for (const ch of gBook.chapters) {
      presets.push({
        key: `grammar-${gBook.id}-${ch.id}`,
        group: `Ngữ pháp · ${gBook.level}`,
        title: `Ngữ pháp: ${ch.title} (${ch.grammars.length} mẫu)`,
        subtitle: `Bài học và luyện tập thuộc ${gBook.title}.`,
        skill: 'grammar',
        minutes: 6,
        to: `/grammar/${gBook.id}/${ch.id}`,
      });
    }
  }

  const levelKanjis = getLiveKanjis(snapshot).filter((k) => k.jlptLevel === level);
  const KANJI_GROUP_SIZE = 10;
  for (let start = 0; start < levelKanjis.length; start += KANJI_GROUP_SIZE) {
    const group = start / KANJI_GROUP_SIZE + 1;
    const chars = levelKanjis.slice(start, start + KANJI_GROUP_SIZE).map((k) => k.kanji);
    presets.push({
      key: `kanji-${level}-g${group}`,
      group: `Chữ Hán · ${level}`,
      title: `Chữ Hán nhóm ${group}: ${chars.join(' ')}`,
      subtitle: `${chars.length} chữ Kanji ${level}.`,
      skill: 'kanji',
      minutes: 5,
      to: `/kanji?level=${level}&group=${group}&size=${KANJI_GROUP_SIZE}`,
    });
  }

  // JLPT practice: every module that has content at this level, plus one entry per topic
  if (level === 'N5' || level === 'N4' || level === 'N3') {
    const mcqModules = [
      { id: 'kanji', label: 'Luyện đề Chữ Hán', skill: 'kanji' },
      { id: 'vocab', label: 'Luyện đề Từ vựng', skill: 'quiz' },
      { id: 'grammar', label: 'Luyện đề Ngữ pháp', skill: 'grammar' },
    ] as const;
    for (const mod of mcqModules) {
      const count = getLiveJlptMcqQuestions(snapshot, mod.id, level).length;
      if (count === 0) continue;
      presets.push({
        key: `jlpt-${mod.id}`,
        group: 'Luyện đề JLPT',
        title: `${mod.label} ${level} (${count} câu)`,
        subtitle: 'Trắc nghiệm theo dạng đề JLPT.',
        skill: mod.skill,
        minutes: 6,
        to: `/jlpt/${mod.id}${jlptQuery}`,
      });
    }

    const topicEntries = (
      key: string,
      label: string,
      path: string,
      skill: StageSkill,
      topics: Array<string | null>,
    ) => {
      for (const topic of SITUATION_TAGS) {
        const count = topics.filter((t) => t === topic).length;
        if (count === 0) continue;
        presets.push({
          key: `${key}-${topic}`,
          group: `${label} · ${level}`,
          title: `${label}: ${topic} (${count} bài)`,
          subtitle: `${label} theo chủ đề ${topic}.`,
          skill,
          minutes: 6,
          to: `${path}${jlptQuery}&topic=${encodeURIComponent(topic)}`,
        });
      }
    };
    const readingModules = [
      { id: 'reading-short', label: 'Đọc đoạn ngắn' },
      { id: 'reading-medium', label: 'Đọc đoạn vừa' },
      { id: 'reading-long', label: 'Đọc đoạn dài' },
    ] as const;
    for (const mod of readingModules) {
      topicEntries(
        mod.id,
        mod.label,
        `/jlpt/${mod.id}`,
        'reading',
        getLiveJlptReadingPassages(snapshot, mod.id, level).map(getReadingSituation),
      );
    }
    topicEntries(
      'listening-topic',
      'Nghe hiểu',
      '/jlpt/listening',
      'listening',
      getLiveJlptListeningItems(snapshot, level).map(getListeningSituation),
    );

    presets.push({
      key: 'jlpt-reading-long',
      group: 'Luyện đề JLPT',
      title: `Đọc hiểu Trường văn ${level}`,
      subtitle: 'Bài đọc dài, nhiều câu hỏi.',
      skill: 'reading',
      minutes: 10,
      to: `/jlpt/reading-long${jlptQuery}`,
    });
  }

  presets.push(
    {
      key: 'jlpt-star',
      group: 'Luyện đề JLPT',
      title: `Luyện Hái sao (★) ${level}`,
      subtitle: 'Sắp xếp 4 mảnh ghép câu chuẩn đề thi JLPT.',
      skill: 'reading',
      minutes: 5,
      to: `/jlpt/star${jlptQuery}`,
    },
    {
      key: 'jlpt-reading-short',
      group: 'Luyện đề JLPT',
      title: `Đọc hiểu Đoản văn ${level}`,
      subtitle: 'Luyện đọc đoạn ngắn 150–200 chữ tìm ý chính.',
      skill: 'reading',
      minutes: 6,
      to: `/jlpt/reading-short${jlptQuery}`,
    },
    {
      key: 'jlpt-reading-medium',
      group: 'Luyện đề JLPT',
      title: `Đọc hiểu Trung văn ${level}`,
      subtitle: 'Phân tích bài viết 400–500 chữ chuẩn JLPT.',
      skill: 'reading',
      minutes: 8,
      to: `/jlpt/reading-medium${jlptQuery}`,
    },
    {
      key: 'jlpt-listening',
      group: 'Luyện đề JLPT',
      title: `Luyện Nghe hiểu ${level}`,
      subtitle: 'Nghe hội thoại tình huống kèm transcript.',
      skill: 'listening',
      minutes: 6,
      to: `/jlpt/listening${jlptQuery}`,
    },
    {
      key: 'jlpt-full-test',
      group: 'Luyện đề JLPT',
      title: `Thi thử Full Test ${level}`,
      subtitle: 'Đề thi tổng hợp có bấm giờ và chấm điểm tự động.',
      skill: 'quiz',
      minutes: 15,
      to: `/jlpt/full-test${jlptQuery}`,
    },
    {
      key: 'review-mistakes',
      group: 'Tổng ôn & Sửa sai',
      title: 'Dọn sạch Bài sai cần ôn',
      subtitle: 'Làm lại các câu sai đã lưu tới khi đạt 100%.',
      skill: 'review',
      minutes: 5,
      to: '/grammar/mistakes',
    },
    {
      key: 'review-starred',
      group: 'Tổng ôn & Sửa sai',
      title: `Ôn từ đánh dấu ★ (${book.shortTitle})`,
      subtitle: 'Ôn lại các từ khó đã gắn sao của giáo trình này.',
      skill: 'review',
      minutes: 4,
      to: `/vocabulary/unmastered${toolQuery}`,
    },
  );

  return presets;
}

export function getActiveStageForMap(
  stages: RoadmapStage[],
  completedStages: Record<string, StageCompletionRecord>,
): RoadmapStage | null {
  for (const stage of stages) {
    if (!completedStages[stage.id]) return stage;
  }
  return stages[stages.length - 1] ?? null;
}

export function isStageUnlocked(
  stage: RoadmapStage,
  stages: RoadmapStage[],
  completedStages: Record<string, StageCompletionRecord>,
): boolean {
  if (stage.stageNumber <= 1) return true;
  if (completedStages[stage.id]) return true;
  const prev = stages.find((s) => s.stageNumber === stage.stageNumber - 1);
  return prev ? Boolean(completedStages[prev.id]) : true;
}

export interface StageStarParams {
  allTasksCompleted?: boolean;
  bossPassed?: boolean;
  onlineTargetMet?: boolean;
  isJumpPass?: boolean;
}

/**
 * Computes stage stars (1–3) purely from completion quality (100% tasks + Boss + online target),
 * never penalizing learners for starting or studying on a later calendar date.
 */
export function computeStageStars(params: StageStarParams = {}): 1 | 2 | 3 {
  const {
    allTasksCompleted = true,
    bossPassed = true,
    onlineTargetMet = true,
    isJumpPass = false,
  } = params;

  if (allTasksCompleted && bossPassed && onlineTargetMet) return 3;
  if (isJumpPass || (allTasksCompleted && bossPassed) || onlineTargetMet) return 2;
  return 1;
}

export async function completeStageAndUnlockNext(options: {
  state: UserStageRoadmapState;
  stage: RoadmapStage;
  todayOnlineSeconds: number;
  userId?: string | null;
  allTasksCompleted?: boolean;
  bossPassed?: boolean;
  isJumpPass?: boolean;
}): Promise<UserStageRoadmapState> {
  const {
    state,
    stage,
    todayOnlineSeconds,
    userId,
    allTasksCompleted = true,
    bossPassed = true,
    isJumpPass = false,
  } = options;
  const todayKey = getLocalDateKey();
  const onlineTargetMet = todayOnlineSeconds >= stage.minOnlineMinutes * 60;
  const stars = computeStageStars({
    allTasksCompleted,
    bossPassed,
    onlineTargetMet,
    isJumpPass,
  });
  const mergedTaskIds = Array.from(
    new Set([...state.completedTaskIds, ...stage.tasks.map((t) => t.id)]),
  );

  const nextState: UserStageRoadmapState = {
    ...state,
    completedTaskIds: mergedTaskIds,
    completedStages: {
      ...state.completedStages,
      [stage.id]: {
        stageId: stage.id,
        completedAt: new Date().toISOString(),
        completedDate: todayKey,
        stars,
        onlineMinutesSpent: Math.max(stage.minOnlineMinutes, Math.floor(todayOnlineSeconds / 60)),
      },
    },
  };

  const saved = saveStageRoadmapState(nextState, userId);
  if (userId) {
    await recordStudyCompletion(todayKey, userId);
  }
  return saved;
}

export function hasCompletedStageToday(
  state: UserStageRoadmapState,
  todayKey = getLocalDateKey(),
): boolean {
  return Object.values(state.completedStages).some((rec) => rec.completedDate === todayKey);
}

export function getEffectiveReminderSettings(state: UserStageRoadmapState): {
  enabled: boolean;
  reminderTime: string;
  repeatIntervalMinutes: RepeatMinutesOption;
  dailyMinutesTarget: DailyMinutesTarget;
  studyWeekdays: number[];
  roadmapLabel: string;
} {
  if (state.activeMode === 'custom' && state.customConfig) {
    return {
      enabled: state.customConfig.notificationsEnabled !== false,
      reminderTime: state.customConfig.reminderTime,
      repeatIntervalMinutes: state.customConfig.repeatIntervalMinutes,
      dailyMinutesTarget: state.customConfig.dailyMinutesTarget,
      studyWeekdays: state.customConfig.studyWeekdays,
      roadmapLabel: state.customConfig.name,
    };
  }
  return {
    enabled: state.fixedNotificationsEnabled ?? state.notificationsEnabled,
    reminderTime: state.fixedReminderTime,
    repeatIntervalMinutes: state.fixedRepeatIntervalMinutes,
    dailyMinutesTarget: state.fixedDailyMinutesTarget,
    studyWeekdays:
      state.fixedStudyWeekdays && state.fixedStudyWeekdays.length > 0
        ? state.fixedStudyWeekdays
        : ALL_WEEKDAYS,
    roadmapLabel: 'Giáo trình chuẩn',
  };
}

export function isDailyEnforcementPending(
  state: UserStageRoadmapState,
  todayOnlineSeconds: number,
  now = new Date(),
): {
  isDueNow: boolean;
  isCompletedToday: boolean;
  remainingSeconds: number;
  targetSeconds: number;
  reminderTime: string;
  repeatIntervalMinutes: RepeatMinutesOption;
} {
  const settings = getEffectiveReminderSettings(state);
  const nowParts = getNowInTimezone(now, DEFAULT_TIMEZONE);
  const targetSeconds = settings.dailyMinutesTarget * 60;
  const remainingSeconds = Math.max(0, targetSeconds - todayOnlineSeconds);
  const completedToday =
    hasCompletedStageToday(state, nowParts.dateKey) && remainingSeconds === 0;

  const isStudyWeekday = settings.studyWeekdays.includes(nowParts.weekday);
  const [rh, rm] = settings.reminderTime.split(':').map(Number);
  const reminderMinutes = (rh || 20) * 60 + (rm || 0);
  const isPastReminderTime = nowParts.totalMinutes >= reminderMinutes;

  return {
    isDueNow: settings.enabled && isStudyWeekday && isPastReminderTime && !completedToday,
    isCompletedToday: completedToday,
    remainingSeconds,
    targetSeconds,
    reminderTime: settings.reminderTime,
    repeatIntervalMinutes: settings.repeatIntervalMinutes,
  };
}

export function formatMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatShortDayMonth(dateKey: string): string {
  if (!VALID_DATE_RE.test(dateKey)) return dateKey;
  const [, m, d] = dateKey.split('-');
  return `${d}/${m}`;
}

export function formatFullDayMonthYear(dateKey: string): string {
  if (!VALID_DATE_RE.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-');
  return `${d}/${m}/${y}`;
}

export function calculateRoadmapForecast(options: {
  totalStages: number;
  completedCount: number;
  startDate: string;
  studyWeekdays: number[];
  completedToday?: boolean;
  todayKey?: string;
}): RoadmapForecast {
  const {
    totalStages,
    completedCount,
    startDate,
    studyWeekdays,
    completedToday = false,
    todayKey = getLocalDateKey(),
  } = options;
  const safeDays = studyWeekdays.length > 0 ? studyWeekdays : ALL_WEEKDAYS;
  const remainingCount = Math.max(0, totalStages - completedCount);

  if (remainingCount === 0) {
    return {
      totalStages,
      completedCount,
      remainingCount: 0,
      estimatedCompletionDate: todayKey,
      estimatedCompletionLabel: formatFullDayMonthYear(todayKey),
      estimatedWeeks: 0,
      daysPerWeek: safeDays.length,
      isCompleted: true,
    };
  }

  const effectiveAnchor =
    startDate > todayKey
      ? startDate
      : completedToday
        ? addDaysToDateKey(todayKey, 1)
        : todayKey;

  const projectedDates = generateScheduledDates(effectiveAnchor, remainingCount, safeDays);
  const finishDate =
    projectedDates[projectedDates.length - 1] ?? addDaysToDateKey(effectiveAnchor, remainingCount - 1);
  const estimatedWeeks = Math.max(1, Math.ceil(remainingCount / Math.max(1, safeDays.length)));

  return {
    totalStages,
    completedCount,
    remainingCount,
    estimatedCompletionDate: finishDate,
    estimatedCompletionLabel: formatFullDayMonthYear(finishDate),
    estimatedWeeks,
    daysPerWeek: safeDays.length,
    isCompleted: false,
  };
}

/* ============================================================================
   CUSTOM ROADMAP SHARE / IMPORT CODEC
   ============================================================================ */

const SHARE_CODE_PREFIX = 'NIHON-';
/** Far above a real roadmap with embedded audio; stops a huge paste from freezing the page. */
const SHARE_CODE_MAX_LENGTH = 8_000_000;

export function buildRoadmapSharePayload(
  config: CustomRoadmapConfig,
  sharedAt: number,
  authorName?: string,
  studioLessons?: CustomLesson[],
): Record<string, unknown> {
  // Collect any Custom Studio lessons referenced inside stageOverrides (/studio?lesson=... or /games?customLesson=...)
  const referencedLessonIds = new Set<string>();
  for (const ov of Object.values(config.stageOverrides ?? {})) {
    for (const task of ov.extraTasks ?? []) {
      const m = task.to.match(/[?&](?:lesson|customLesson)=([A-Za-z0-9_-]+)/);
      if (m) referencedLessonIds.add(m[1]);
    }
  }
  const bundledLessons =
    studioLessons && referencedLessonIds.size > 0
      ? studioLessons.filter((l) => referencedLessonIds.has(l.id))
      : [];

  const payload: Record<string, unknown> = {
    v: 2,
    i: config.id,
    at: sharedAt,
    n: config.name,
    l: config.level,
    b: config.textbookId,
    m: config.dailyMinutesTarget,
    t: config.totalStages,
    w: config.studyWeekdays,
    s: config.skills,
    r: config.reminderTime,
    p: config.repeatIntervalMinutes,
    o: config.stageOverrides ?? {},
    c: config.chunkTitles ?? {},
    a: authorName || config.authorName || 'Nihongo Creator',
    k: Boolean(config.includeKanaStarter),
  };
  if (bundledLessons.length > 0) {
    payload.sl = bundledLessons;
  }
  return payload;
}

/** The long, self-contained code: the payload itself, base64url encoded. */
export function encodeRoadmapShareCode(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${SHARE_CODE_PREFIX}${b64}`;
}

export interface DecodedRoadmapShare {
  /** Sanitized roadmap; its id is assigned when the code is imported. */
  config: CustomRoadmapConfig;
  /** Custom Studio lessons bundled with the roadmap. */
  lessons: CustomLesson[];
  /** Null for v1 codes, which cannot be matched to an earlier import. */
  sourceId: string | null;
  sharedAt: number | null;
  /** Tasks, lessons and lesson entries left out because they were malformed or unsafe. */
  skipped: number;
}

export function decodeRoadmapShareCode(
  rawInput: string,
  todayKey = getLocalDateKey(),
): DecodedRoadmapShare | null {
  if (!rawInput || typeof rawInput !== 'string' || rawInput.length > SHARE_CODE_MAX_LENGTH) return null;
  let token = rawInput.trim();

  // If user pasted a full URL containing ?import=NIHON-..., extract the token
  const importMatch = token.match(/[?&]import=(NIHON-[A-Za-z0-9_-]+)/);
  if (importMatch) {
    token = importMatch[1];
  }
  if (!token.startsWith(SHARE_CODE_PREFIX)) return null;

  try {
    const b64Url = token.slice(SHARE_CODE_PREFIX.length);
    const padded = b64Url
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(b64Url.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return decodeRoadmapSharePayload(JSON.parse(new TextDecoder().decode(bytes)), todayKey);
  } catch {
    return null;
  }
}

/** Validates a share payload, whether it came inside a long code or from the server. */
export function decodeRoadmapSharePayload(
  raw: unknown,
  todayKey = getLocalDateKey(),
  sharedCode?: string,
): DecodedRoadmapShare | null {
  try {
    const parsed = asPlainObject(raw);
    if (!parsed || (parsed.v !== 1 && parsed.v !== 2) || typeof parsed.n !== 'string') return null;
    const config = sanitizeSingleCustomConfig(
      {
        name: parsed.n,
        level: parsed.l,
        textbookId: parsed.b,
        startDate: todayKey,
        dailyMinutesTarget: parsed.m,
        totalStages: parsed.t,
        studyWeekdays: parsed.w,
        skills: parsed.s,
        reminderTime: parsed.r,
        repeatIntervalMinutes: parsed.p,
        stageOverrides: parsed.o,
        chunkTitles: parsed.c,
        authorName: parsed.a,
        includeKanaStarter: Boolean(parsed.k),
        sharedCode,
      },
      todayKey,
      'shared-preview',
    );
    if (!config) return null;
    const rawLessons: unknown[] = Array.isArray(parsed.sl) ? parsed.sl : [];
    let skipped = countOverrideTasks(parsed.o) - countOverrideTasks(config.stageOverrides);
    const lessons: CustomLesson[] = [];
    for (const raw of rawLessons) {
      const lesson = sanitizeSharedLesson(raw);
      if (!lesson) {
        skipped += 1;
        continue;
      }
      skipped += countLessonEntries(raw) - countLessonEntries(lesson);
      lessons.push(lesson);
    }
    const sourceId =
      typeof parsed.i === 'string' ? parsed.i.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) : '';
    const sharedAt = typeof parsed.at === 'number' && parsed.at > 0 ? parsed.at : 0;
    const versioned = Boolean(sourceId && sharedAt);
    return {
      config,
      lessons,
      sourceId: versioned ? sourceId : null,
      sharedAt: versioned ? sharedAt : null,
      skipped,
    };
  } catch {
    return null;
  }
}

export type SharedImportOutcome = 'created' | 'updated' | 'same' | 'older';

function findImportedPlan(
  state: UserStageRoadmapState,
  sourceId: string | null,
): CustomRoadmapConfig | null {
  if (!sourceId) return null;
  return state.customRoadmaps
    .filter((plan) => plan.sharedSourceId === sourceId)
    .reduce<CustomRoadmapConfig | null>(
      (best, plan) => (!best || (plan.sharedAt ?? 0) > (best.sharedAt ?? 0) ? plan : best),
      null,
    );
}

export function previewSharedRoadmapImport(
  state: UserStageRoadmapState,
  decoded: DecodedRoadmapShare,
): SharedImportOutcome {
  const existing = findImportedPlan(state, decoded.sourceId);
  if (!existing) return 'created';
  const incoming = decoded.sharedAt ?? 0;
  const current = existing.sharedAt ?? 0;
  if (incoming > current) return 'updated';
  return incoming === current ? 'same' : 'older';
}

/** Fixed per source so stage ids (and the progress keyed by them) survive a re-import. */
function newImportedPlanId(
  state: UserStageRoadmapState,
  sourceId: string | null,
  now: number,
): string {
  const stamp = now.toString(36);
  if (!sourceId) return `shared-${stamp}`;
  let base = `shared-${sourceId}`;
  // plan ids are cut to 64 characters, so keep room for the suffix below
  if (base.length > 50) {
    let hash = 2166136261;
    for (let i = 0; i < sourceId.length; i += 1) {
      hash = Math.imul(hash ^ sourceId.charCodeAt(i), 16777619);
    }
    base = `shared-${(hash >>> 0).toString(36)}`;
  }
  // a deleted id must not come back: syncing another device would delete it again
  const taken =
    (state.deletedPlanIds ?? []).includes(base) ||
    state.customRoadmaps.some((plan) => plan.id === base);
  return taken ? `${base}-${stamp}` : base;
}

/** Adds bundled lessons; a copy already on this device is replaced only by a later edit. */
function mergeSharedLessons(
  studio: CustomStudioState,
  incoming: CustomLesson[],
): { studio: CustomStudioState; added: number; updated: number } {
  const editedAt = (lesson: CustomLesson) => Date.parse(lesson.updatedAt) || 0;
  const current = new Map(studio.lessons.map((lesson) => [lesson.id, lesson]));
  const added: CustomLesson[] = [];
  const replaced = new Map<string, CustomLesson>();
  for (const lesson of new Map(incoming.map((l) => [l.id, l])).values()) {
    const existing = current.get(lesson.id);
    if (!existing) added.push(lesson);
    else if (editedAt(lesson) > editedAt(existing)) replaced.set(lesson.id, lesson);
  }
  if (added.length === 0 && replaced.size === 0) return { studio, added: 0, updated: 0 };
  return {
    studio: {
      ...studio,
      lessons: [...added, ...studio.lessons.map((l) => replaced.get(l.id) ?? l)],
    },
    added: added.length,
    updated: replaced.size,
  };
}

export function applySharedRoadmapImport(input: {
  state: UserStageRoadmapState;
  studio: CustomStudioState;
  decoded: DecodedRoadmapShare;
  now: number;
}): {
  outcome: SharedImportOutcome;
  state: UserStageRoadmapState;
  studio: CustomStudioState;
  plan: CustomRoadmapConfig;
  lessonsAdded: number;
  lessonsUpdated: number;
} {
  const { state, studio, decoded, now } = input;
  const outcome = previewSharedRoadmapImport(state, decoded);
  const existing = findImportedPlan(state, decoded.sourceId);
  const incoming: CustomRoadmapConfig = {
    ...decoded.config,
    sharedSourceId: decoded.sourceId ?? undefined,
    sharedAt: decoded.sharedAt ?? undefined,
  };

  let plan: CustomRoadmapConfig;
  if (!existing) {
    plan = { ...incoming, id: newImportedPlanId(state, decoded.sourceId, now) };
  } else {
    plan =
      outcome === 'updated'
        ? withSharedContent(existing, incoming)
        : { ...existing, sharedCode: incoming.sharedCode ?? existing.sharedCode };
  }

  if (outcome === 'older') {
    return { outcome, state, studio, plan, lessonsAdded: 0, lessonsUpdated: 0 };
  }

  const lessons =
    outcome === 'same'
      ? { studio, added: 0, updated: 0 }
      : mergeSharedLessons(studio, decoded.lessons);

  return {
    outcome,
    state: {
      ...state,
      activeMode: 'custom',
      customConfig: plan,
      customRoadmaps: existing
        ? state.customRoadmaps.map((item) => (item.id === plan.id ? plan : item))
        : [...state.customRoadmaps, plan],
      activeCustomRoadmapId: plan.id,
    },
    studio: lessons.studio,
    plan,
    lessonsAdded: lessons.added,
    lessonsUpdated: lessons.updated,
  };
}
