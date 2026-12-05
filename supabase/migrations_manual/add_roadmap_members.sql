-- Học viên gửi tiến độ cho gia sư: bảng public.shared_roadmap_members + RPC save_roadmap_report.
-- Thiết kế: docs/design/theo-doi-hoc-vien.md
-- Chạy SAU file add_shared_roadmaps.sql trong Supabase SQL Editor (chạy lại nhiều lần vẫn an toàn).

create table if not exists public.shared_roadmap_members (
  -- gia sư ngừng chia sẻ thì mã bị xóa, báo cáo của học viên bị xóa theo
  code text not null references public.shared_roadmaps (code) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- lấy từ profiles trên server, học viên không tự đặt được qua RPC
  display_name text not null,
  -- tóm tắt tiến độ riêng của lộ trình này; dữ liệu do client gửi, đọc ra phải lọc lại
  report jsonb not null default '{}'::jsonb,
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (code, user_id)
);

create index if not exists idx_shared_roadmap_members_user on public.shared_roadmap_members (user_id);

alter table public.shared_roadmap_members enable row level security;

-- Chỉ chính học viên và chủ mã xem được. Admin không xem tiến độ của học viên.
drop policy if exists "shared_roadmap_members_select" on public.shared_roadmap_members;
create policy "shared_roadmap_members_select"
  on public.shared_roadmap_members
  for select
  to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.shared_roadmaps r
      where r.code = shared_roadmap_members.code and r.owner_id = auth.uid()
    )
  );

-- Học viên rời đi, hoặc chủ mã xóa học viên
drop policy if exists "shared_roadmap_members_delete" on public.shared_roadmap_members;
create policy "shared_roadmap_members_delete"
  on public.shared_roadmap_members
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.shared_roadmaps r
      where r.code = shared_roadmap_members.code and r.owner_id = auth.uid()
    )
  );

-- Không có policy insert/update: chỉ ghi qua RPC dưới đây, mỗi người chỉ ghi dòng của mình.
-- p_join = true: học viên đồng ý tham gia. p_join = false: chỉ cập nhật nếu đang tham gia
-- (đã rời hoặc bị xóa thì không tự vào lại).
create or replace function public.save_roadmap_report(p_code text, p_report jsonb, p_join boolean default false)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_name text;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_report is null or jsonb_typeof(p_report) <> 'object' then
    raise exception 'invalid report' using errcode = '22023';
  end if;
  if octet_length(p_report::text) > 65536 then
    raise exception 'report too large' using errcode = '54000';
  end if;

  update public.shared_roadmap_members
     set report = p_report,
         updated_at = now()
   where code = p_code
     and user_id = v_uid;
  if found then
    return true;
  end if;
  if not coalesce(p_join, false) then
    return false;
  end if;

  -- khóa dòng mã để hai người tham gia cùng lúc không vượt giới hạn
  select owner_id into v_owner from public.shared_roadmaps where code = p_code for update;
  if v_owner is null then
    raise exception 'unknown code' using errcode = 'P0002';
  end if;
  if v_owner = v_uid then
    raise exception 'own roadmap' using errcode = '22023';
  end if;
  if (select count(*) from public.shared_roadmap_members where code = p_code) >= 200 then
    raise exception 'too many members' using errcode = '54000';
  end if;
  if (select count(*) from public.shared_roadmap_members where user_id = v_uid) >= 50 then
    raise exception 'too many memberships' using errcode = '54000';
  end if;

  select nullif(trim(display_name), '') into v_name from public.profiles where id = v_uid;

  insert into public.shared_roadmap_members (code, user_id, display_name, report)
  values (p_code, v_uid, left(coalesce(v_name, 'Học viên'), 80), p_report)
  on conflict (code, user_id) do update
    set report = excluded.report,
        updated_at = now();
  return true;
end;
$$;

revoke all on function public.save_roadmap_report(text, jsonb, boolean) from public, anon;
grant execute on function public.save_roadmap_report(text, jsonb, boolean) to authenticated;
