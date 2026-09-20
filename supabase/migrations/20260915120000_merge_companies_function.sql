-- Merge a company into another company while preserving all relationships.
create or replace function public.merge_companies(loser_id bigint, winner_id bigint)
returns bigint
language plpgsql
set search_path = public
as $$
declare
  winner_company companies%rowtype;
  loser_company companies%rowtype;
  affiliation_record record;
  winner_affiliation_id bigint;
  merged_context_links jsonb;
begin
  if loser_id = winner_id then
    raise exception 'A company cannot be merged with itself';
  end if;

  select * into winner_company from companies where id = winner_id;
  select * into loser_company from companies where id = loser_id;

  if winner_company is null or loser_company is null then
    raise exception 'Company not found';
  end if;

  update contacts set company_id = winner_id where company_id = loser_id;

  for affiliation_record in
    select id, contact_id from contact_companies where company_id = loser_id
  loop
    select id into winner_affiliation_id
    from contact_companies
    where contact_id = affiliation_record.contact_id
      and company_id = winner_id;

    if winner_affiliation_id is null then
      update contact_companies set company_id = winner_id
      where id = affiliation_record.id;
    else
      delete from contact_companies where id = affiliation_record.id;
    end if;
    winner_affiliation_id := null;
  end loop;

  update deals set company_id = winner_id where company_id = loser_id;

  merged_context_links := (
    select jsonb_agg(value)
    from (
      select distinct value
      from jsonb_array_elements(
        coalesce(winner_company.context_links::jsonb, '[]'::jsonb) ||
        coalesce(loser_company.context_links::jsonb, '[]'::jsonb)
      )
    ) links
  );

  update companies set
    sector = coalesce(winner_company.sector, loser_company.sector),
    size = coalesce(winner_company.size, loser_company.size),
    linkedin_url = coalesce(winner_company.linkedin_url, loser_company.linkedin_url),
    website = coalesce(winner_company.website, loser_company.website),
    phone_number = coalesce(winner_company.phone_number, loser_company.phone_number),
    address = coalesce(winner_company.address, loser_company.address),
    zipcode = coalesce(winner_company.zipcode, loser_company.zipcode),
    city = coalesce(winner_company.city, loser_company.city),
    state_abbr = coalesce(winner_company.state_abbr, loser_company.state_abbr),
    country = coalesce(winner_company.country, loser_company.country),
    description = coalesce(winner_company.description, loser_company.description),
    revenue = coalesce(winner_company.revenue, loser_company.revenue),
    tax_identifier = coalesce(winner_company.tax_identifier, loser_company.tax_identifier),
    sales_id = coalesce(winner_company.sales_id, loser_company.sales_id),
    context_links = coalesce(merged_context_links, '[]'::jsonb)::json,
    logo = coalesce(winner_company.logo, loser_company.logo),
    created_at = least(winner_company.created_at, loser_company.created_at)
  where id = winner_id;

  delete from companies where id = loser_id;
  return winner_id;
end;
$$;

grant all on function public.merge_companies(bigint, bigint)
  to anon, authenticated, service_role;
