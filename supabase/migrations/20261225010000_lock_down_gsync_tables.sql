-- The Google sync tables were created without RLS, so anyone holding the
-- public anon key could read and write them, sync token included.
-- The sync connects with service_role or as postgres, which both bypass RLS:
-- no policy is needed.

alter table public.gsync_state enable row level security;
alter table public.gsync_contact_map enable row level security;

revoke all on table public.gsync_state, public.gsync_contact_map from anon, authenticated;
grant all on table public.gsync_state, public.gsync_contact_map to service_role;
