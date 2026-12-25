import { Mars, NonBinary, Venus } from "lucide-react";

import type { Identifier } from "ra-core";
import type { Company, Contact, ContactCompany, ContactGender } from "../types";

export const defaultEmailJsonb = [{ email: null, type: null }];
export const defaultPhoneJsonb = [{ number: null, type: null }];

const cleanContactArrayFields = (data: Contact) => {
  const cleanedEmailJsonb =
    data.email_jsonb?.filter((e) => e.email != null) || [];
  const cleanedPhoneJsonb =
    data.phone_jsonb?.filter((p) => p.number != null) || [];
  const companyAffiliations = data.company_affiliations?.filter(
    (affiliation) => affiliation.company_id != null,
  );

  return {
    ...data,
    phone_jsonb: cleanedPhoneJsonb.length > 0 ? cleanedPhoneJsonb : null,
    email_jsonb: cleanedEmailJsonb.length > 0 ? cleanedEmailJsonb : null,
    // Keep company_id as the legacy primary-company field used by existing
    // lists, filters, activity, and integrations.
    company_id:
      companyAffiliations != null
        ? (companyAffiliations[0]?.company_id ?? null)
        : data.company_id,
    company_affiliations: companyAffiliations,
  };
};

export const normalizeContactCompanyAffiliations = (
  contact: Contact,
): Contact => {
  if (contact.company_affiliations?.length || contact.company_id == null) {
    return contact;
  }

  return {
    ...contact,
    company_affiliations: [
      {
        id: `legacy-company-${contact.company_id}`,
        contact_id: contact.id,
        company_id: contact.company_id,
        start_date: null,
        end_date: null,
      } satisfies ContactCompany,
    ],
  };
};

/**
 * Adds a company without removing any existing company affiliations.
 *
 * The primary company remains unchanged when one already exists. Contacts
 * without a primary company get the new company as their primary affiliation.
 */
export const addCompanyAffiliation = (
  contact: Contact,
  companyId: Identifier,
): Contact | null => {
  const normalizedContact = normalizeContactCompanyAffiliations(contact);
  const affiliations = normalizedContact.company_affiliations ?? [];

  if (
    affiliations.some((affiliation) => affiliation.company_id === companyId)
  ) {
    return null;
  }

  const newAffiliation: ContactCompany = {
    id: `bulk-company-${contact.id}-${companyId}`,
    contact_id: contact.id,
    company_id: companyId,
    start_date: null,
    end_date: null,
  };

  const hasPrimaryCompany = normalizedContact.company_id != null;

  return {
    ...normalizedContact,
    company_id: hasPrimaryCompany ? normalizedContact.company_id : companyId,
    company_affiliations: hasPrimaryCompany
      ? [...affiliations, newAffiliation]
      : [newAffiliation, ...affiliations],
  };
};

export const cleanupContactForCreate = (data: Contact) => {
  return cleanContactArrayFields({
    ...data,
    first_seen: new Date().toISOString(),
    last_seen: new Date().toISOString(),
    tags: [],
  });
};

export const cleanupContactForEdit = cleanContactArrayFields;

export const validateCompanyAffiliations = (
  value?: Contact["company_affiliations"],
) => {
  if (!value) return undefined;
  return value.some(
    (affiliation) =>
      affiliation.start_date &&
      affiliation.end_date &&
      affiliation.start_date > affiliation.end_date,
  )
    ? "resources.contacts.validation.company_date_order"
    : undefined;
};

type TranslateFn = (key: string, options?: { [key: string]: any }) => string;

export const contactGenderDefaultLabels: Record<string, string> = {
  male: "He/Him",
  female: "She/Her",
  nonbinary: "They/Them",
};

const personalInfoTypeMap: Record<string, string> = {
  Work: "work",
  Home: "home",
  Other: "other",
};

export const contactGender: ContactGender[] = [
  {
    value: "male",
    label: "resources.contacts.inputs.genders.male",
    icon: Mars,
  },
  {
    value: "female",
    label: "resources.contacts.inputs.genders.female",
    icon: Venus,
  },
  {
    value: "nonbinary",
    label: "resources.contacts.inputs.genders.nonbinary",
    icon: NonBinary,
  },
];

export const translateContactGenderLabel = (
  gender: { value: string; label: string },
  translate: TranslateFn,
) =>
  translate(gender.label, {
    _: contactGenderDefaultLabels[gender.value] ?? gender.label,
  });

export const translatePersonalInfoTypeLabel = (
  type: string,
  translate: TranslateFn,
) =>
  translate(
    `resources.contacts.inputs.personal_info_types.${personalInfoTypeMap[type] ?? type.toLowerCase()}`,
    {
      _: type,
    },
  );

/**
 * Escapes a text value according to the vCard 3.0 specification (RFC 2426):
 * backslashes, commas, semicolons and line breaks must be escaped, otherwise
 * a semicolon splits the value into components and a raw line break ends
 * the property line.
 */
function escapeText(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/**
 * Folds a long line according to vCard specification (max 75 chars per line)
 * Continuation lines start with a space
 */
function foldLine(line: string): string {
  const maxLength = 75;
  if (line.length <= maxLength) return line;

  const result: string[] = [];
  let currentLine = line.substring(0, maxLength);
  let remaining = line.substring(maxLength);

  result.push(currentLine);

  while (remaining.length > 0) {
    // Continuation lines start with a space and can have 74 more chars
    const chunkSize = maxLength - 1;
    currentLine = " " + remaining.substring(0, chunkSize);
    remaining = remaining.substring(chunkSize);
    result.push(currentLine);
  }

  return result.join("\r\n");
}

/**
 * Converts a contact and their company to vCard 3.0 format
 */
export function exportToVCard(
  contact: Contact,
  company?: Company,
  photoData?: { base64: string; mimeType: string },
): string {
  const lines: string[] = [];

  // vCard header
  lines.push("BEGIN:VCARD");
  lines.push("VERSION:3.0");

  // Name (N: Family Name;Given Name;Additional Names;Honorific Prefixes;Honorific Suffixes)
  lines.push(
    `N:${escapeText(contact.last_name)};${escapeText(contact.first_name)};;;`,
  );

  // Formatted name
  lines.push(
    `FN:${escapeText(contact.first_name)} ${escapeText(contact.last_name)}`,
  );

  // Title/Job position
  if (contact.title) {
    lines.push(`TITLE:${escapeText(contact.title)}`);
  }

  // Organization
  if (company?.name) {
    lines.push(`ORG:${escapeText(company.name)}`);
  }

  // Emails
  if (contact.email_jsonb && contact.email_jsonb.length > 0) {
    contact.email_jsonb.forEach((emailObj) => {
      const type = emailObj.type.toUpperCase();
      lines.push(`EMAIL;TYPE=${type}:${emailObj.email}`);
    });
  }

  // Phone numbers
  if (contact.phone_jsonb && contact.phone_jsonb.length > 0) {
    contact.phone_jsonb.forEach((phoneObj) => {
      const type = phoneObj.type.toUpperCase();
      lines.push(`TEL;TYPE=${type}:${phoneObj.number}`);
    });
  }

  // LinkedIn URL
  if (contact.linkedin_url) {
    lines.push(`URL:${contact.linkedin_url}`);
  }

  // Background/Note
  if (contact.background) {
    lines.push(`NOTE:${escapeText(contact.background)}`);
  }

  // Photo/Avatar - vCard 3.0 format with base64 encoding
  if (photoData) {
    // Extract image type from MIME type (e.g., "image/png" -> "PNG")
    const imageType = photoData.mimeType.split("/")[1]?.toUpperCase() || "PNG";

    // vCard 3.0 format: PHOTO;ENCODING=b;TYPE=PNG:
    const photoLine = `PHOTO;ENCODING=b;TYPE=${imageType}:${photoData.base64}`;
    lines.push(foldLine(photoLine));
  }

  // vCard footer
  lines.push("END:VCARD");

  return lines.join("\r\n");
}
