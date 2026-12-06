-- Step 3 of 3, run in Krarim's project after the accounts and data are copied:
-- the triggers that announce events and queue answers, the profile for new
-- Rimbak accounts, and the ten-minute timer.

begin;

create trigger events_announce
  after insert on rimbak.events
  for each statement execute function rimbak.call_notify();

create trigger responses_notice
  after insert or update on rimbak.responses
  for each row execute function rimbak.queue_response_notice();

create trigger rimbak_on_auth_user_created
  after insert on auth.users
  for each row execute function rimbak.handle_new_user();

select cron.schedule('rimbak-notify', '*/10 * * * *', 'select rimbak.post_notify()');

commit;
