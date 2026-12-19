begin;

create table public.vendor_verification_rate_limits (
  identifier_hash text primary key
    check (identifier_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count > 0)
);

create index vendor_verification_rate_limits_window_started_at_idx
  on public.vendor_verification_rate_limits (window_started_at);

alter table public.vendor_verification_rate_limits enable row level security;
revoke all on public.vendor_verification_rate_limits from public, anon, authenticated, service_role;

comment on table public.vendor_verification_rate_limits is
  'Stores HMAC-keyed identifiers and attempt counts for public billable vendor verifications.';

create or replace function public.consume_vendor_verification_rate_limit(
  p_client_hash text,
  p_subject_hash text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_now timestamptz := now();
  v_client_attempts integer;
  v_subject_attempts integer;
begin
  if p_client_hash !~ '^[0-9a-f]{64}$'
    or p_subject_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid rate-limit key';
  end if;

  insert into public.vendor_verification_rate_limits as current_limit (
    identifier_hash,
    window_started_at,
    attempt_count
  )
  values (p_client_hash, v_now, 1)
  on conflict (identifier_hash) do update
  set
    window_started_at = case
      when current_limit.window_started_at <= v_now - interval '15 minutes'
        then v_now
      else current_limit.window_started_at
    end,
    attempt_count = case
      when current_limit.window_started_at <= v_now - interval '15 minutes'
        then 1
      else least(current_limit.attempt_count + 1, 6)
    end
  returning attempt_count into v_client_attempts;

  if v_client_attempts > 5 then
    delete from public.vendor_verification_rate_limits
    where window_started_at < v_now - interval '7 days';
    return false;
  end if;

  insert into public.vendor_verification_rate_limits as current_limit (
    identifier_hash,
    window_started_at,
    attempt_count
  )
  values (p_subject_hash, v_now, 1)
  on conflict (identifier_hash) do update
  set
    window_started_at = case
      when current_limit.window_started_at <= v_now - interval '24 hours'
        then v_now
      else current_limit.window_started_at
    end,
    attempt_count = case
      when current_limit.window_started_at <= v_now - interval '24 hours'
        then 1
      else least(current_limit.attempt_count + 1, 4)
    end
  returning attempt_count into v_subject_attempts;

  delete from public.vendor_verification_rate_limits
  where window_started_at < v_now - interval '7 days';

  return v_subject_attempts <= 3;
end;
$function$;

revoke all on function public.consume_vendor_verification_rate_limit(text, text)
  from public, anon, authenticated;
grant execute on function public.consume_vendor_verification_rate_limit(text, text)
  to service_role;

commit;
