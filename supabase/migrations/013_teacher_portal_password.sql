-- ============================================================
-- SDIT AL FIKRI - PORTAL SECURITY MIGRATION
-- 013_teacher_portal_password.sql
-- Password pribadi wajib per guru + Trusted Portal Session
-- ============================================================

-- 1. Kolom password portal pada tabel teachers
alter table public.teachers
  add column if not exists portal_password_hash text,
  add column if not exists portal_password_updated_at timestamptz;

-- 2. Tabel sesi portal guru (RLS aktif tanpa policy anon -> hanya lewat SECURITY DEFINER)
create table if not exists public.portal_teacher_sessions (
  id uuid primary key default gen_random_uuid(),
  teacher_id text not null references public.teachers(id) on delete cascade,
  session_token text not null unique,
  device_id text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  is_active boolean not null default true,
  last_accessed_at timestamptz not null default now()
);

create index if not exists idx_portal_teacher_sessions_token
  on public.portal_teacher_sessions(session_token)
  where is_active = true;

create index if not exists idx_portal_teacher_sessions_teacher
  on public.portal_teacher_sessions(teacher_id);

alter table public.portal_teacher_sessions enable row level security;

-- 3. Helper normalisasi nama/alias (selaras dengan normalizeTeacherName di frontend)
create or replace function public.normalize_teacher_lookup_text(raw_text text)
returns text
language plpgsql
immutable
as $$
declare
  v_clean text;
  v_prev text;
begin
  if raw_text is null then
    return '';
  end if;

  v_clean := lower(trim(regexp_replace(raw_text, '[.,\-_/\\()]', ' ', 'g')));
  v_clean := regexp_replace(v_clean, '\s+', ' ', 'g');

  loop
    v_prev := v_clean;
    v_clean := trim(
      regexp_replace(
        v_clean,
        '^(ibu|bu|bapak|bpk|pak|ms|miss|mr|mister|ustadzah|ustadz|ustz|ust|hj|hajah|haji|guru)\s+',
        '',
        'i'
      )
    );
    exit when v_clean = v_prev;
  end loop;

  return trim(regexp_replace(v_clean, '\s+', ' ', 'g'));
end;
$$;

-- 4. Helper internal: catat perangkat ke teachers.active_sessions (FIFO sesuai max_devices)
create or replace function public.portal_register_teacher_device(
  p_teacher_id text,
  p_device_info jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_teacher record;
  v_sessions jsonb;
  v_filtered jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_device_id text;
  v_now timestamptz := now();
  v_max_devices int;
  v_new_entry jsonb;
  v_count int;
begin
  select id, max_devices, active_sessions
  into v_teacher
  from public.teachers
  where id = p_teacher_id;

  if not found then
    return;
  end if;

  v_device_id := nullif(trim(coalesce(p_device_info->>'deviceId', '')), '');
  if v_device_id is null then
    update public.teachers
    set last_login_at = v_now
    where id = p_teacher_id;
    return;
  end if;

  v_max_devices := greatest(coalesce(v_teacher.max_devices, 2), 1);
  v_sessions := coalesce(v_teacher.active_sessions, '[]'::jsonb);

  for v_elem in select * from jsonb_array_elements(v_sessions)
  loop
    if coalesce(v_elem->>'deviceId', '') <> v_device_id
       and coalesce(v_elem->>'lastActiveAt', '') <> ''
       and (v_elem->>'lastActiveAt')::timestamptz > (v_now - interval '7 days')
    then
      v_filtered := v_filtered || jsonb_build_array(v_elem);
    end if;
  end loop;

  -- Jika jumlah perangkat lama sudah mencapai kuota, sisakan (v_max_devices - 1) perangkat terbaru
  v_count := jsonb_array_length(v_filtered);
  if v_count >= v_max_devices then
    select coalesce(jsonb_agg(item order by ts asc), '[]'::jsonb)
    into v_filtered
    from (
      select
        value as item,
        coalesce((value->>'lastActiveAt')::timestamptz, '1970-01-01'::timestamptz) as ts
      from jsonb_array_elements(v_filtered)
      order by coalesce((value->>'lastActiveAt')::timestamptz, '1970-01-01'::timestamptz) desc
      limit greatest(v_max_devices - 1, 0)
    ) kept;
  end if;

  v_new_entry := jsonb_build_object(
    'deviceId', v_device_id,
    'deviceName', coalesce(nullif(trim(p_device_info->>'deviceName'), ''), 'Perangkat Guru'),
    'browser', coalesce(nullif(trim(p_device_info->>'browser'), ''), 'Browser'),
    'deviceType', coalesce(nullif(trim(p_device_info->>'deviceType'), ''), 'desktop'),
    'lastActiveAt', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  );

  v_filtered := v_filtered || jsonb_build_array(v_new_entry);

  update public.teachers
  set active_sessions = v_filtered,
      last_login_at = v_now,
      updated_at = v_now
  where id = p_teacher_id;
end;
$$;

-- 5. RPC: Lookup akun guru tanpa membocorkan hash password
create or replace function public.teacher_portal_lookup(
  p_name_or_alias text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_raw text := trim(coalesce(p_name_or_alias, ''));
  v_norm text;
  v_tokens text[];
  v_teacher record;
begin
  if v_raw = '' then
    return jsonb_build_object('found', false);
  end if;

  -- 1. Cek langsung berdasarkan ID guru
  select id, name, role_title, status, (portal_password_hash is not null) as has_password, portal_password_updated_at
  into v_teacher
  from public.teachers
  where id = v_raw
  limit 1;

  if found then
    return jsonb_build_object(
      'found', true,
      'teacher_id', v_teacher.id,
      'teacher_name', v_teacher.name,
      'role_title', v_teacher.role_title,
      'status', v_teacher.status,
      'has_password', v_teacher.has_password,
      'password_updated_at', v_teacher.portal_password_updated_at
    );
  end if;

  v_norm := public.normalize_teacher_lookup_text(v_raw);
  if v_norm = '' then
    return jsonb_build_object('found', false);
  end if;

  -- 2. Cocokkan persis di teachers (name / normalized_name)
  select id, name, role_title, status, (portal_password_hash is not null) as has_password, portal_password_updated_at
  into v_teacher
  from public.teachers
  where normalized_name = v_norm
     or lower(trim(name)) = lower(v_raw)
     or public.normalize_teacher_lookup_text(name) = v_norm
  order by id asc
  limit 1;

  if found then
    return jsonb_build_object(
      'found', true,
      'teacher_id', v_teacher.id,
      'teacher_name', v_teacher.name,
      'role_title', v_teacher.role_title,
      'status', v_teacher.status,
      'has_password', v_teacher.has_password,
      'password_updated_at', v_teacher.portal_password_updated_at
    );
  end if;

  -- 3. Cocokkan via teacher_login_aliases (jika tabel tersedia)
  if to_regclass('public.teacher_login_aliases') is not null then
    select t.id, t.name, t.role_title, t.status, (t.portal_password_hash is not null) as has_password, t.portal_password_updated_at
    into v_teacher
    from public.teacher_login_aliases a
    join public.teachers t on t.id = a.teacher_id
    where a.active = true
      and a.normalized_alias = v_norm
    limit 1;

    if found then
      return jsonb_build_object(
        'found', true,
        'teacher_id', v_teacher.id,
        'teacher_name', v_teacher.name,
        'role_title', v_teacher.role_title,
        'status', v_teacher.status,
        'has_password', v_teacher.has_password,
        'password_updated_at', v_teacher.portal_password_updated_at
      );
    end if;
  end if;

  -- 4. Cocokkan via token kata nama guru
  v_tokens := string_to_array(v_norm, ' ');
  if array_length(v_tokens, 1) >= 1 then
    select id, name, role_title, status, (portal_password_hash is not null) as has_password, portal_password_updated_at
    into v_teacher
    from public.teachers t
    where (
      select bool_and(
        tok = any(string_to_array(coalesce(nullif(t.normalized_name, ''), public.normalize_teacher_lookup_text(t.name)), ' '))
      )
      from unnest(v_tokens) as tok
    )
    order by t.name asc
    limit 1;

    if found then
      return jsonb_build_object(
        'found', true,
        'teacher_id', v_teacher.id,
        'teacher_name', v_teacher.name,
        'role_title', v_teacher.role_title,
        'status', v_teacher.status,
        'has_password', v_teacher.has_password,
        'password_updated_at', v_teacher.portal_password_updated_at
      );
    end if;
  end if;

  return jsonb_build_object('found', false);
end;
$$;

-- 6. RPC: Buat password baru pertama kali (atau setelah direset Admin)
create or replace function public.teacher_portal_set_password(
  p_teacher_id text,
  p_password_hash text,
  p_device_info jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_teacher record;
  v_token text;
  v_expires_at timestamptz;
  v_device_id text;
begin
  if p_teacher_id is null or p_password_hash is null or length(trim(p_password_hash)) < 16 then
    return jsonb_build_object('success', false, 'message', 'Parameter akun atau password tidak valid.');
  end if;

  select id, name, status, portal_password_hash
  into v_teacher
  from public.teachers
  where id = p_teacher_id;

  if not found then
    return jsonb_build_object('success', false, 'message', 'Akun guru tidak ditemukan.');
  end if;

  if v_teacher.status = 'blocked' then
    return jsonb_build_object('success', false, 'message', 'Akun guru sedang diblokir oleh Administrator.');
  end if;

  if v_teacher.portal_password_hash is not null then
    return jsonb_build_object(
      'success', false,
      'already_set', true,
      'message', 'Akun ini sudah memiliki password. Masukkan password Anda atau minta Admin mereset jika lupa.'
    );
  end if;

  update public.teachers
  set portal_password_hash = p_password_hash,
      portal_password_updated_at = now(),
      updated_at = now()
  where id = p_teacher_id;

  perform public.portal_register_teacher_device(p_teacher_id, p_device_info);

  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_expires_at := now() + interval '30 days';
  v_device_id := nullif(trim(coalesce(p_device_info->>'deviceId', '')), '');

  insert into public.portal_teacher_sessions (
    teacher_id,
    session_token,
    device_id,
    created_at,
    expires_at,
    is_active,
    last_accessed_at
  ) values (
    p_teacher_id,
    v_token,
    v_device_id,
    now(),
    v_expires_at,
    true,
    now()
  );

  return jsonb_build_object(
    'success', true,
    'message', 'Password pribadi berhasil dibuat dan disimpan.',
    'session_token', v_token,
    'teacher_id', v_teacher.id,
    'teacher_name', v_teacher.name,
    'expires_at', v_expires_at
  );
end;
$$;

-- 7. RPC: Login guru menggunakan password pribadi
create or replace function public.teacher_portal_login(
  p_teacher_id text,
  p_password_hash text,
  p_device_info jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_teacher record;
  v_token text;
  v_expires_at timestamptz;
  v_device_id text;
begin
  if p_teacher_id is null or p_password_hash is null or trim(p_password_hash) = '' then
    return jsonb_build_object('success', false, 'message', 'ID guru dan password wajib diisi.');
  end if;

  select id, name, status, portal_password_hash
  into v_teacher
  from public.teachers
  where id = p_teacher_id;

  if not found then
    return jsonb_build_object('success', false, 'message', 'Data guru tidak ditemukan.');
  end if;

  if v_teacher.status = 'blocked' then
    return jsonb_build_object('success', false, 'message', 'Akun guru ini sedang diblokir oleh Administrator.');
  end if;

  if v_teacher.portal_password_hash is null then
    return jsonb_build_object(
      'success', false,
      'needs_setup', true,
      'message', 'Akun ini belum memiliki password. Silakan buat password baru terlebih dahulu.'
    );
  end if;

  if v_teacher.portal_password_hash <> p_password_hash then
    return jsonb_build_object('success', false, 'message', 'Password tidak sesuai. Periksa kembali atau hubungi Admin untuk reset.');
  end if;

  perform public.portal_register_teacher_device(p_teacher_id, p_device_info);

  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_expires_at := now() + interval '30 days';
  v_device_id := nullif(trim(coalesce(p_device_info->>'deviceId', '')), '');

  insert into public.portal_teacher_sessions (
    teacher_id,
    session_token,
    device_id,
    created_at,
    expires_at,
    is_active,
    last_accessed_at
  ) values (
    p_teacher_id,
    v_token,
    v_device_id,
    now(),
    v_expires_at,
    true,
    now()
  );

  return jsonb_build_object(
    'success', true,
    'message', 'Login portal guru berhasil.',
    'session_token', v_token,
    'teacher_id', v_teacher.id,
    'teacher_name', v_teacher.name,
    'expires_at', v_expires_at
  );
end;
$$;

-- 8. RPC: Verifikasi session token portal guru saat buka web
create or replace function public.teacher_portal_verify_session(
  p_teacher_id text,
  p_session_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_teacher record;
  v_session_ok boolean := false;
begin
  if p_teacher_id is null or trim(p_teacher_id) = '' then
    return jsonb_build_object('valid', false, 'reason', 'Identitas guru tidak ditemukan.');
  end if;

  select id, name, status, (portal_password_hash is not null) as has_password
  into v_teacher
  from public.teachers
  where id = p_teacher_id;

  if not found then
    return jsonb_build_object('valid', false, 'not_found', true, 'reason', 'Akun guru tidak ditemukan.');
  end if;

  if v_teacher.status = 'blocked' then
    return jsonb_build_object('valid', false, 'blocked', true, 'has_password', v_teacher.has_password, 'reason', 'Akun guru diblokir Administrator.');
  end if;

  if not v_teacher.has_password then
    return jsonb_build_object('valid', false, 'has_password', false, 'reason', 'Guru belum membuat password pribadi.');
  end if;

  if p_session_token is null or trim(p_session_token) = '' then
    return jsonb_build_object('valid', false, 'has_password', true, 'reason', 'Silakan masukkan password untuk membuka akses.');
  end if;

  select exists (
    select 1
    from public.portal_teacher_sessions
    where teacher_id = p_teacher_id
      and session_token = p_session_token
      and is_active = true
      and expires_at > now()
  ) into v_session_ok;

  if not v_session_ok then
    return jsonb_build_object('valid', false, 'has_password', true, 'reason', 'Sesi password tidak berlaku lagi. Silakan masukkan password kembali.');
  end if;

  update public.portal_teacher_sessions
  set last_accessed_at = now()
  where teacher_id = p_teacher_id
    and session_token = p_session_token
    and is_active = true;

  return jsonb_build_object('valid', true, 'has_password', true);
end;
$$;

-- 9. RPC: Status password guru untuk panel Admin (boolean saja, tanpa hash)
create or replace function public.teacher_portal_admin_status()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_result jsonb;
begin
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'has_password', (portal_password_hash is not null),
        'password_updated_at', portal_password_updated_at
      )
    ),
    '[]'::jsonb
  )
  into v_result
  from public.teachers;

  return v_result;
end;
$$;

-- 10. RPC: Reset password guru oleh Admin (menghapus hash + mencabut seluruh sesi aktif guru)
create or replace function public.teacher_portal_reset_password(
  p_teacher_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_name text;
begin
  if p_teacher_id is null or trim(p_teacher_id) = '' then
    return jsonb_build_object('success', false, 'message', 'ID guru wajib diisi.');
  end if;

  select name into v_name
  from public.teachers
  where id = p_teacher_id;

  if not found then
    return jsonb_build_object('success', false, 'message', 'Data guru tidak ditemukan.');
  end if;

  update public.teachers
  set portal_password_hash = null,
      portal_password_updated_at = null,
      active_sessions = '[]'::jsonb,
      updated_at = now()
  where id = p_teacher_id;

  update public.portal_teacher_sessions
  set is_active = false
  where teacher_id = p_teacher_id
    and is_active = true;

  return jsonb_build_object(
    'success', true,
    'message', format('Password untuk %s berhasil direset. Guru akan diminta membuat password baru saat membuka portal.', v_name)
  );
end;
$$;

-- 11. RPC: Logout sesi portal guru
create or replace function public.teacher_portal_logout(
  p_session_token text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_session_token is null or trim(p_session_token) = '' then
    return false;
  end if;

  update public.portal_teacher_sessions
  set is_active = false
  where session_token = p_session_token;

  return true;
end;
$$;

grant execute on function public.normalize_teacher_lookup_text(text) to anon, authenticated;
grant execute on function public.teacher_portal_lookup(text) to anon, authenticated;
grant execute on function public.teacher_portal_set_password(text, text, jsonb) to anon, authenticated;
grant execute on function public.teacher_portal_login(text, text, jsonb) to anon, authenticated;
grant execute on function public.teacher_portal_verify_session(text, text) to anon, authenticated;
grant execute on function public.teacher_portal_admin_status() to anon, authenticated;
grant execute on function public.teacher_portal_reset_password(text) to anon, authenticated;
grant execute on function public.teacher_portal_logout(text) to anon, authenticated;

notify pgrst, 'reload schema';
