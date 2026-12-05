import { supabase } from './supabaseClient';

/** Server alphabet: no 0, O, 1 or I. */
const SHORT_CODE_RE = /^[2-9A-HJ-NP-Z]{8}$/;
const REQUEST_TIMEOUT_MS = 10_000;

export function isShortShareCode(raw: unknown): raw is string {
  return typeof raw === 'string' && SHORT_CODE_RE.test(raw);
}

/** Reads "K7QM-3XPA", "k7qm 3xpa" or a link with ?code=. Null for anything else, long codes included. */
export function parseShortShareCode(input: string): string | null {
  const trimmed = input.trim();
  const fromLink = trimmed.match(/[?&]code=([A-Za-z0-9-]+)/)?.[1];
  const token = fromLink ?? trimmed;
  if (!/^[A-Za-z0-9]{4}[\s-]?[A-Za-z0-9]{4}$/.test(token)) return null;
  const code = token.replace(/[\s-]/g, '').toUpperCase();
  return isShortShareCode(code) ? code : null;
}

export function formatShortShareCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

function timeoutSignal(): AbortSignal {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  return controller.signal;
}

export type PublishResult = { ok: true; code: string } | { ok: false; reason: string };

export async function publishSharedRoadmap(payload: Record<string, unknown>): Promise<PublishResult> {
  const offline: PublishResult = { ok: false, reason: 'Không kết nối được máy chủ' };
  if (!supabase) return offline;
  try {
    const { data, error } = await supabase
      .rpc('publish_shared_roadmap', { p_payload: payload })
      .abortSignal(timeoutSignal());
    if (error) {
      if (error.message.includes('payload too large')) return { ok: false, reason: 'Lộ trình lớn hơn 1 MB' };
      if (error.message.includes('too many shared roadmaps')) return { ok: false, reason: 'Đã đủ 50 mã chia sẻ' };
      if (error.code === 'PGRST202') return { ok: false, reason: 'Máy chủ chưa bật mã ngắn' };
      return offline;
    }
    return isShortShareCode(data) ? { ok: true, code: data } : offline;
  } catch {
    return offline;
  }
}

export type FetchResult =
  | { status: 'found'; payload: unknown }
  | { status: 'missing' }
  | { status: 'error' };

export async function fetchSharedRoadmap(code: string): Promise<FetchResult> {
  if (!supabase) return { status: 'error' };
  try {
    const { data, error } = await supabase
      .rpc('get_shared_roadmap', { p_code: code })
      .abortSignal(timeoutSignal());
    if (error) return { status: 'error' };
    if (!data || typeof data !== 'object') return { status: 'missing' };
    return { status: 'found', payload: (data as { payload?: unknown }).payload };
  } catch {
    return { status: 'error' };
  }
}

/** The code of the caller's own roadmap, without publishing anything. */
export async function findOwnShareCode(
  sourceId: string,
  userId: string,
): Promise<{ status: 'ok'; code: string | null } | { status: 'error' }> {
  if (!supabase) return { status: 'error' };
  try {
    const { data, error } = await supabase
      .from('shared_roadmaps')
      .select('code')
      .eq('owner_id', userId)
      .eq('source_id', sourceId)
      .abortSignal(timeoutSignal())
      .maybeSingle();
    if (error) return { status: 'error' };
    return { status: 'ok', code: isShortShareCode(data?.code) ? data.code : null };
  } catch {
    return { status: 'error' };
  }
}

/** Used when the author deletes a roadmap, so its code does not live on. */
export async function stopSharingDeletedRoadmap(sourceId: string, userId: string): Promise<void> {
  const own = await findOwnShareCode(sourceId, userId);
  if (own.status === 'ok' && own.code) await stopSharingRoadmap(own.code);
}

/** Deletes the caller's own code; learners keep the copy they imported. */
export async function stopSharingRoadmap(code: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase
      .from('shared_roadmaps')
      .delete()
      .eq('code', code)
      .select('code')
      .abortSignal(timeoutSignal());
    return !error && Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}
