import type { DataProvider, Identifier } from "ra-core";

import type { Company, Contact, ContactCompany, Deal } from "../../types";

/**
 * Merge one company (loser) into another company (winner).
 *
 * All contacts and deals are reassigned before the loser is deleted. Secondary
 * contact affiliations are deduplicated when the contact is already affiliated
 * with the winner.
 */
export const mergeCompanies = async (
  loserId: Identifier,
  winnerId: Identifier,
  dataProvider: DataProvider,
) => {
  if (loserId === winnerId) {
    throw new Error("A company cannot be merged with itself");
  }

  const [{ data: winnerCompany }, { data: loserCompany }] = await Promise.all([
    dataProvider.getOne<Company>("companies", { id: winnerId }),
    dataProvider.getOne<Company>("companies", { id: loserId }),
  ]);

  if (!winnerCompany || !loserCompany) {
    throw new Error("Could not fetch companies");
  }

  const [
    { data: directContacts },
    { data: loserAffiliations },
    { data: deals },
  ] = await Promise.all([
    dataProvider.getList<Contact>("contacts", {
      filter: { company_id: loserId },
      pagination: { page: 1, perPage: 1000 },
      sort: { field: "id", order: "ASC" },
    }),
    dataProvider.getList<ContactCompany>("contact_companies", {
      filter: { company_id: loserId },
      pagination: { page: 1, perPage: 1000 },
      sort: { field: "id", order: "ASC" },
    }),
    dataProvider.getList<Deal>("deals", {
      filter: { company_id: loserId },
      pagination: { page: 1, perPage: 1000 },
      sort: { field: "id", order: "ASC" },
    }),
  ]);

  await Promise.all(
    (directContacts ?? []).map((contact) =>
      dataProvider.update<Contact>("contacts", {
        id: contact.id,
        data: { company_id: winnerId, company_name: winnerCompany.name },
        previousData: contact,
      }),
    ),
  );

  for (const affiliation of loserAffiliations ?? []) {
    const { data: winnerAffiliations } =
      await dataProvider.getList<ContactCompany>("contact_companies", {
        filter: {
          contact_id: affiliation.contact_id,
          company_id: winnerId,
        },
        pagination: { page: 1, perPage: 1 },
        sort: { field: "id", order: "ASC" },
      });

    if (winnerAffiliations?.length) {
      await dataProvider.delete<ContactCompany>("contact_companies", {
        id: affiliation.id,
        previousData: affiliation,
      });
    } else {
      await dataProvider.update<ContactCompany>("contact_companies", {
        id: affiliation.id,
        data: { company_id: winnerId },
        previousData: affiliation,
      });
    }
  }

  await Promise.all(
    (deals ?? []).map((deal) =>
      dataProvider.update<Deal>("deals", {
        id: deal.id,
        data: { company_id: winnerId },
        previousData: deal,
      }),
    ),
  );

  const [
    { data: winnerDirectContacts },
    { data: winnerAffiliations },
    { data: winnerDeals },
  ] = await Promise.all([
    dataProvider.getList<Contact>("contacts", {
      filter: { company_id: winnerId },
      pagination: { page: 1, perPage: 1000 },
      sort: { field: "id", order: "ASC" },
    }),
    dataProvider.getList<ContactCompany>("contact_companies", {
      filter: { company_id: winnerId },
      pagination: { page: 1, perPage: 1000 },
      sort: { field: "id", order: "ASC" },
    }),
    dataProvider.getList<Deal>("deals", {
      filter: { company_id: winnerId },
      pagination: { page: 1, perPage: 1000 },
      sort: { field: "id", order: "ASC" },
    }),
  ]);
  const winnerContactIds = new Set([
    ...(winnerDirectContacts ?? []).map((contact) => contact.id),
    ...(winnerAffiliations ?? []).map((affiliation) => affiliation.contact_id),
  ]);

  const mergedContextLinks = [
    ...(winnerCompany.context_links ?? []),
    ...(loserCompany.context_links ?? []),
  ].filter(
    (link, index, links): link is string =>
      Boolean(link) && links.indexOf(link) === index,
  );

  await dataProvider.update<Company>("companies", {
    id: winnerId,
    data: {
      sector: winnerCompany.sector ?? loserCompany.sector,
      size: winnerCompany.size ?? loserCompany.size,
      linkedin_url: winnerCompany.linkedin_url || loserCompany.linkedin_url,
      website: winnerCompany.website || loserCompany.website,
      phone_number: winnerCompany.phone_number || loserCompany.phone_number,
      address: winnerCompany.address || loserCompany.address,
      zipcode: winnerCompany.zipcode || loserCompany.zipcode,
      city: winnerCompany.city || loserCompany.city,
      state_abbr: winnerCompany.state_abbr || loserCompany.state_abbr,
      country: winnerCompany.country || loserCompany.country,
      description: winnerCompany.description || loserCompany.description,
      revenue: winnerCompany.revenue || loserCompany.revenue,
      tax_identifier:
        winnerCompany.tax_identifier || loserCompany.tax_identifier,
      logo: winnerCompany.logo?.src ? winnerCompany.logo : loserCompany.logo,
      context_links: mergedContextLinks,
      sales_id: winnerCompany.sales_id ?? loserCompany.sales_id,
      nb_contacts: winnerContactIds.size,
      nb_deals: winnerDeals?.length ?? 0,
    },
    previousData: winnerCompany,
  });

  await dataProvider.delete<Company>("companies", {
    id: loserId,
    previousData: loserCompany,
  });

  return winnerId;
};
