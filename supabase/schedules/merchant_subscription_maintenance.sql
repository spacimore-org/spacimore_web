create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.unschedule(jobid)
from cron.job
where jobname = 'merchant-subscription-maintenance';

select cron.schedule(
  'merchant-subscription-maintenance',
  '*/15 * * * *',
  $job$
    select net.http_post(
      url := 'https://doccdrbetbbnwplebvam.supabase.co/functions/v1/merchant-subscription-maintenance',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'merchant-subscription-cron-secret'
        )
      ),
      body := '{}'::jsonb
    );
  $job$
);
