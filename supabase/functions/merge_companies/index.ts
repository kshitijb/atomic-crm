import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { type Selectable } from "https://esm.sh/kysely@0.27.2";
import { CompiledQuery, db, type CompaniesTable } from "../_shared/db.ts";
import { corsHeaders, OptionsMiddleware } from "../_shared/cors.ts";
import { AuthMiddleware, UserMiddleware } from "../_shared/authentication.ts";
import { createErrorResponse } from "../_shared/utils.ts";

type Company = Selectable<CompaniesTable>;

const parseStringArray = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string");
  }

  if (typeof value === "string") {
    try {
      return parseStringArray(JSON.parse(value));
    } catch {
      return [];
    }
  }

  return [];
};

const mergeCompanyData = (winner: Company, loser: Company) => {
  const contextLinks = [
    ...parseStringArray(winner.context_links),
    ...parseStringArray(loser.context_links),
  ].filter((link, index, links) => link && links.indexOf(link) === index);

  const winnerLogo = winner.logo as { src?: string } | null;
  const _loserLogo = loser.logo as { src?: string } | null;
  const logo = winnerLogo?.src ? winner.logo : loser.logo;

  return {
    sector: winner.sector ?? loser.sector,
    size: winner.size ?? loser.size,
    linkedin_url: winner.linkedin_url || loser.linkedin_url,
    website: winner.website || loser.website,
    phone_number: winner.phone_number || loser.phone_number,
    address: winner.address || loser.address,
    zipcode: winner.zipcode || loser.zipcode,
    city: winner.city || loser.city,
    state_abbr: winner.state_abbr || loser.state_abbr,
    country: winner.country || loser.country,
    description: winner.description || loser.description,
    revenue: winner.revenue || loser.revenue,
    tax_identifier: winner.tax_identifier || loser.tax_identifier,
    sales_id: winner.sales_id ?? loser.sales_id,
    context_links: JSON.stringify(contextLinks) as unknown,
    logo: logo == null ? null : (JSON.stringify(logo) as unknown),
  };
};

async function mergeCompanies(
  loserId: number,
  winnerId: number,
  userId: string,
) {
  return await db.transaction().execute(async (trx) => {
    await trx.executeQuery(CompiledQuery.raw("SET LOCAL ROLE authenticated"));
    await trx.executeQuery(
      CompiledQuery.raw(
        `SELECT set_config('request.jwt.claim.sub', '${userId}', true)`,
      ),
    );

    const [winner, loser] = await Promise.all([
      trx
        .selectFrom("companies")
        .selectAll()
        .where("id", "=", winnerId)
        .executeTakeFirstOrThrow(),
      trx
        .selectFrom("companies")
        .selectAll()
        .where("id", "=", loserId)
        .executeTakeFirstOrThrow(),
    ]);

    await trx
      .updateTable("contacts")
      .set({ company_id: winnerId })
      .where("company_id", "=", loserId)
      .execute();

    const loserAffiliations = await trx
      .selectFrom("contact_companies")
      .selectAll()
      .where("company_id", "=", loserId)
      .execute();

    for (const affiliation of loserAffiliations) {
      const winnerAffiliation = await trx
        .selectFrom("contact_companies")
        .select("id")
        .where("contact_id", "=", affiliation.contact_id)
        .where("company_id", "=", winnerId)
        .executeTakeFirst();

      if (winnerAffiliation) {
        await trx
          .deleteFrom("contact_companies")
          .where("id", "=", affiliation.id)
          .execute();
      } else {
        await trx
          .updateTable("contact_companies")
          .set({ company_id: winnerId })
          .where("id", "=", affiliation.id)
          .execute();
      }
    }

    await trx
      .updateTable("deals")
      .set({ company_id: winnerId })
      .where("company_id", "=", loserId)
      .execute();

    await trx
      .updateTable("companies")
      .set(mergeCompanyData(winner as Company, loser as Company))
      .where("id", "=", winnerId)
      .execute();

    await trx.deleteFrom("companies").where("id", "=", loserId).execute();

    return { success: true, winnerId };
  });
}

Deno.serve(async (req: Request) =>
  OptionsMiddleware(req, async (req) =>
    AuthMiddleware(req, async (req) =>
      UserMiddleware(req, async (req, user) => {
        if (req.method !== "POST") {
          return createErrorResponse(405, "Method Not Allowed");
        }

        try {
          const { loserId, winnerId } = await req.json();
          if (!loserId || !winnerId || loserId === winnerId) {
            return createErrorResponse(
              400,
              "Two different company IDs are required",
            );
          }

          const result = await mergeCompanies(loserId, winnerId, user.id);
          return new Response(JSON.stringify(result), {
            headers: { "Content-Type": "application/json", ...corsHeaders },
          });
        } catch (error) {
          console.error("Company merge failed:", error);
          return createErrorResponse(
            500,
            `Failed to merge companies: ${
              error instanceof Error ? error.message : "Unknown error"
            }`,
          );
        }
      }),
    ),
  ),
);
