import fakeRestDataProvider from "ra-data-fakerest";
import { describe, expect, it } from "vitest";

import type {
  Company,
  Contact,
  ContactCompany,
  Deal,
} from "../../src/components/atomic-crm/types";
import { mergeCompanies } from "../../src/components/atomic-crm/providers/commons/mergeCompanies";

const makeCompany = (
  id: number,
  name: string,
  overrides: Partial<Company> = {},
): Company => ({
  id,
  name,
  logo: { src: "" },
  sector: "technology",
  size: 10,
  linkedin_url: "",
  website: "",
  phone_number: "",
  address: "",
  zipcode: "",
  city: "",
  state_abbr: "",
  created_at: "2025-01-01T00:00:00.000Z",
  description: "",
  revenue: "",
  tax_identifier: "",
  country: "",
  context_links: [],
  ...overrides,
});

const makeContact = (id: number, companyId: number | null): Contact => ({
  id,
  first_name: `Contact ${id}`,
  last_name: "Test",
  title: "",
  company_id: companyId,
  company_affiliations: [],
  email_jsonb: [],
  phone_jsonb: [],
  first_seen: "2025-01-01T00:00:00.000Z",
  last_seen: "2025-01-01T00:00:00.000Z",
  has_newsletter: false,
  tags: [],
  gender: "",
  status: "",
  background: "",
});

const makeDeal = (id: number, companyId: number): Deal => ({
  id,
  name: `Deal ${id}`,
  company_id: companyId,
  contact_ids: [],
  category: "",
  stage: "lead",
  description: "",
  amount: 0,
  created_at: "2025-01-01T00:00:00.000Z",
  updated_at: "2025-01-01T00:00:00.000Z",
  expected_closing_date: "2025-01-01",
  sales_id: 1,
  index: 1,
});

describe("mergeCompanies", () => {
  it("transfers primary and secondary contact relationships and deals", async () => {
    const winner = makeCompany(1, "Winner", {
      nb_contacts: 1,
      nb_deals: 1,
      context_links: ["https://winner.example"],
    });
    const loser = makeCompany(2, "Loser", {
      nb_contacts: 2,
      nb_deals: 1,
      city: "Loser City",
      context_links: ["https://loser.example", "https://winner.example"],
    });
    const directContact = makeContact(10, 2);
    const secondaryContact = makeContact(11, 3);
    const affiliations: ContactCompany[] = [
      { id: 100, contact_id: 11, company_id: 2 },
      { id: 101, contact_id: 11, company_id: 1 },
    ];
    const provider = fakeRestDataProvider(
      {
        companies: [winner, loser],
        contacts: [directContact, secondaryContact],
        contact_companies: affiliations,
        contact_notes: [],
        deals: [makeDeal(20, 2)],
        deal_notes: [],
        sales: [],
        tags: [],
        tasks: [],
        configuration: [],
      },
      false,
    );

    await mergeCompanies(2, 1, provider);

    const { data: contacts } = await provider.getList<Contact>("contacts", {
      filter: {},
      pagination: { page: 1, perPage: 100 },
      sort: { field: "id", order: "ASC" },
    });
    const { data: remainingAffiliations } =
      await provider.getList<ContactCompany>("contact_companies", {
        filter: {},
        pagination: { page: 1, perPage: 100 },
        sort: { field: "id", order: "ASC" },
      });
    const { data: deals } = await provider.getList<Deal>("deals", {
      filter: {},
      pagination: { page: 1, perPage: 100 },
      sort: { field: "id", order: "ASC" },
    });
    const { data: companies } = await provider.getList<Company>("companies", {
      filter: {},
      pagination: { page: 1, perPage: 100 },
      sort: { field: "id", order: "ASC" },
    });

    expect(contacts.find((contact) => contact.id === 10)?.company_id).toBe(1);
    expect(
      remainingAffiliations.filter(
        (affiliation) => affiliation.company_id === 2,
      ),
    ).toHaveLength(0);
    expect(remainingAffiliations).toHaveLength(1);
    expect(deals[0].company_id).toBe(1);
    expect(companies).toHaveLength(1);
    expect(companies[0]).toMatchObject({
      id: 1,
      city: "Loser City",
      nb_contacts: 2,
      nb_deals: 1,
      context_links: ["https://winner.example", "https://loser.example"],
    });
  });
});
