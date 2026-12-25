-- Extend the 20261223* hardening to contact_companies and merge_companies,
-- which those migrations do not know about.

revoke all on table public.contact_companies from anon;
revoke all on sequence public.contact_companies_id_seq from anon;

revoke all on function public.merge_companies(bigint, bigint) from public, anon;
grant all on function public.merge_companies(bigint, bigint) to authenticated, service_role;

alter policy "Enable insert for authenticated users only" on public.contact_companies with check ((select public.is_active_sale()));
alter policy "Enable update for authenticated users only" on public.contact_companies using ((select public.is_active_sale())) with check ((select public.is_active_sale()));
alter policy "Contact Company Delete Policy" on public.contact_companies using ((select public.is_active_sale()));
