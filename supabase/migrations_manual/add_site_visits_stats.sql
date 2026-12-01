-- Thêm bộ đếm số lượt vào web (public.site_metrics + RPC record_site_visit)
-- và cập nhật get_public_community_stats() trả thêm trường totalVisits.
-- Chạy file này 1 lần trong Supabase SQL Editor.

create table if not exists public.site_metrics (
  metric_key text primary key,
  metric_value bigint not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.site_metrics (metric_key, metric_value)
values ('web_visits', 0)
on conflict (metric_key) do nothing;

alter table public.site_metrics enable row level security;

drop policy if exists "site_metrics_select_public" on public.site_metrics;
create policy "site_metrics_select_public"
  on public.site_metrics
  for select
  to anon, authenticated
  using (true);

create or replace function public.record_site_visit()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next bigint;
begin
  insert into public.site_metrics (metric_key, metric_value, updated_at)
  values ('web_visits', 1, now())
  on conflict (metric_key) do update
    set metric_value = public.site_metrics.metric_value + 1,
        updated_at = now()
  returning metric_value into v_next;

  return coalesce(v_next, 0);
end;
$$;

grant execute on function public.record_site_visit() to anon, authenticated;

create or replace function public.get_public_community_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_users integer := 0;
  v_visits bigint := 0;
  v_attempts integer := 0;
  v_reviews integer := 0;
  v_avg numeric := 0;
  v_level_counts jsonb := '{}'::jsonb;
begin
  select count(*)::integer into v_users from public.profiles;
  select coalesce(metric_value, 0) into v_visits
  from public.site_metrics
  where metric_key = 'web_visits';
  select count(*)::integer into v_attempts from public.quiz_attempts;
  select count(*)::integer, coalesce(round(avg(rating)::numeric, 2), 0)
    into v_reviews, v_avg
  from public.app_reviews
  where is_hidden = false;

  select coalesce(jsonb_object_agg(study_level, cnt), '{}'::jsonb)
    into v_level_counts
  from (
    select study_level, count(*)::integer as cnt
    from public.profiles
    where study_level is not null
    group by study_level
  ) level_stats;

  return jsonb_build_object(
    'totalUsers', coalesce(v_users, 0),
    'totalVisits', coalesce(v_visits, 0),
    'totalAttempts', coalesce(v_attempts, 0),
    'totalReviews', coalesce(v_reviews, 0),
    'avgRating', coalesce(v_avg, 0),
    'levelCounts', coalesce(v_level_counts, '{}'::jsonb)
  );
end;
$$;

grant execute on function public.get_public_community_stats() to anon, authenticated;
