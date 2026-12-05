-- Mã chia sẻ ngắn cho lộ trình: bảng public.shared_roadmaps + RPC publish_shared_roadmap / get_shared_roadmap.
-- Thiết kế: docs/design/ma-chia-se-ngan.md
-- Chạy file này 1 lần trong Supabase SQL Editor (chạy lại nhiều lần vẫn an toàn).

create table if not exists public.shared_roadmaps (
  -- 8 ký tự, bỏ 0 O 1 I cho dễ đọc; 32^8 ≈ 1,1 nghìn tỉ mã nên không đoán mò được
  code text primary key check (code ~ '^[2-9A-HJ-NP-Z]{8}$'),
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- id lộ trình bên người chia sẻ (trường `i` trong payload)
  source_id text not null check (source_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  -- nội dung mã chia sẻ v2 dạng JSON (cùng cấu trúc với mã NIHON-...)
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_shared_roadmaps_owner_source unique (owner_id, source_id)
);

alter table public.shared_roadmaps enable row level security;

-- Không có policy insert/update cho người dùng: chỉ ghi qua publish_shared_roadmap (có kiểm tra).
-- Người nhận đọc qua get_shared_roadmap theo đúng mã, không liệt kê được bảng.
drop policy if exists "shared_roadmaps_owner_select" on public.shared_roadmaps;
create policy "shared_roadmaps_owner_select"
  on public.shared_roadmaps
  for select
  to authenticated
  using (auth.uid() = owner_id or public.is_admin_or_super());

drop policy if exists "shared_roadmaps_owner_delete" on public.shared_roadmaps;
create policy "shared_roadmaps_owner_delete"
  on public.shared_roadmaps
  for delete
  to authenticated
  using (auth.uid() = owner_id or public.is_admin_or_super());

-- Tạo mã mới, hoặc cập nhật nội dung nếu lộ trình này đã có mã (mã giữ nguyên).
create or replace function public.publish_shared_roadmap(p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_source text := p_payload ->> 'i';
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_code text;
  v_bytes bytea;
  v_pos integer;
  v_attempt integer := 0;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_payload is null
     or jsonb_typeof(p_payload) <> 'object'
     or (p_payload -> 'v') is distinct from '2'::jsonb
     or v_source is null
     or v_source !~ '^[A-Za-z0-9_-]{1,64}$'
     or coalesce(jsonb_typeof(p_payload -> 'at'), '') <> 'number'
     or coalesce(jsonb_typeof(p_payload -> 'n'), '') <> 'string' then
    raise exception 'invalid payload' using errcode = '22023';
  end if;
  if octet_length(p_payload::text) > 1048576 then
    raise exception 'payload too large' using errcode = '54000';
  end if;

  loop
    v_attempt := v_attempt + 1;

    -- chỉ ghi khi nội dung đổi: mở lại hộp chia sẻ mà không sửa gì thì học viên không bị báo bản mới
    update public.shared_roadmaps
       set payload = p_payload,
           updated_at = now()
     where owner_id = v_uid
       and source_id = v_source
       and (payload - 'at') is distinct from (p_payload - 'at');

    select code into v_code
      from public.shared_roadmaps
     where owner_id = v_uid
       and source_id = v_source;
    if v_code is not null then
      return v_code;
    end if;

    if (select count(*) from public.shared_roadmaps where owner_id = v_uid) >= 50 then
      raise exception 'too many shared roadmaps' using errcode = '54000';
    end if;

    -- bỏ byte 6 và 8 của UUID v4 vì có bit cố định (version, variant)
    v_bytes := uuid_send(gen_random_uuid());
    v_code := '';
    foreach v_pos in array array[0, 1, 2, 3, 4, 5, 10, 11] loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_pos) % 32) + 1, 1);
    end loop;

    begin
      insert into public.shared_roadmaps (code, owner_id, source_id, payload)
      values (v_code, v_uid, v_source, p_payload);
      return v_code;
    exception when unique_violation then
      -- trùng mã, hoặc cùng lộ trình được chia sẻ đồng thời: thử lại (lần sau sẽ vào nhánh update)
      if v_attempt >= 5 then
        raise;
      end if;
    end;
  end loop;
end;
$$;

-- Đọc một mã. Nhận cả "abcd-efgh", "ABCD EFGH". Trả null nếu không có.
create or replace function public.get_shared_roadmap(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('code', code, 'payload', payload, 'updatedAt', updated_at)
  from public.shared_roadmaps
  where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

revoke all on function public.publish_shared_roadmap(jsonb) from public, anon;
grant execute on function public.publish_shared_roadmap(jsonb) to authenticated;

revoke all on function public.get_shared_roadmap(text) from public, anon;
grant execute on function public.get_shared_roadmap(text) to authenticated;
