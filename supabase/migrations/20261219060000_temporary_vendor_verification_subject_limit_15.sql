begin;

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
      else least(current_limit.attempt_count + 1, 16)
    end
  returning attempt_count into v_subject_attempts;

  delete from public.vendor_verification_rate_limits
  where window_started_at < v_now - interval '7 days';

  return v_subject_attempts <= 15;
end;
$function$;

revoke all on function public.consume_vendor_verification_rate_limit(text, text)
  from public, anon, authenticated;
grant execute on function public.consume_vendor_verification_rate_limit(text, text)
  to service_role;

commit;
