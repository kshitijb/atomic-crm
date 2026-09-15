import { Building2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  Form,
  useGetMany,
  useListContext,
  useNotify,
  useRefresh,
  useTranslate,
  useUpdate,
  type Identifier,
} from "ra-core";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ReferenceInput } from "@/components/admin/reference-input";

import { AutocompleteCompanyInput } from "../companies/AutocompleteCompanyInput";
import type { Contact } from "../types";
import { addCompanyAffiliation } from "./contactModel";

export function BulkCompanyButton() {
  const translate = useTranslate();
  const notify = useNotify();
  const refresh = useRefresh();
  const [update] = useUpdate<Contact>("contacts", undefined, {
    returnPromise: true,
  });
  const { onUnselectItems, selectedIds = [] } = useListContext<Contact>();
  const [open, setOpen] = useState(false);
  const [companyId, setCompanyId] = useState<Identifier | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  const { data: selectedContacts = [], isPending: isPendingContacts } =
    useGetMany<Contact>(
      "contacts",
      { ids: selectedIds },
      { enabled: open && selectedIds.length > 0 },
    );

  const closeDialog = useCallback(() => {
    setOpen(false);
    setCompanyId(null);
  }, []);

  useEffect(() => {
    if (!selectedIds.length && open) {
      closeDialog();
    }
  }, [closeDialog, open, selectedIds.length]);

  const applyCompanyToSelection = useCallback(async () => {
    if (companyId == null || isApplying) return;

    const contactsToUpdate = selectedContacts
      .map((contact) => {
        const updatedContact = addCompanyAffiliation(contact, companyId);
        return updatedContact ? { contact, updatedContact } : null;
      })
      .filter(
        (value): value is { contact: Contact; updatedContact: Contact } =>
          value !== null,
      );

    setIsApplying(true);

    try {
      await Promise.all(
        contactsToUpdate.map(({ contact, updatedContact }) =>
          update("contacts", {
            id: contact.id,
            data: {
              company_id: updatedContact.company_id,
              company_affiliations: updatedContact.company_affiliations,
            },
            previousData: contact,
          }),
        ),
      );

      notify(
        contactsToUpdate.length > 0
          ? "resources.contacts.bulk_company.success"
          : "resources.contacts.bulk_company.noop",
        {
          messageArgs: { smart_count: contactsToUpdate.length },
          type: "success",
        },
      );
      closeDialog();
      onUnselectItems();
      refresh();
    } catch (error) {
      notify("resources.contacts.bulk_company.error", {
        type: "error",
      });
      console.error("Bulk company assignment failed:", error);
    } finally {
      setIsApplying(false);
    }
  }, [
    closeDialog,
    companyId,
    isApplying,
    notify,
    onUnselectItems,
    refresh,
    selectedContacts,
    update,
  ]);

  if (!selectedIds.length) {
    return null;
  }

  const isBusy = isApplying || isPendingContacts;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9"
        onClick={() => setOpen(true)}
      >
        <Building2 />
        {translate("resources.contacts.bulk_company.action")}
      </Button>

      <Dialog
        open={open}
        onOpenChange={(isOpen) => {
          if (!isOpen && !isApplying) {
            closeDialog();
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {translate("resources.contacts.bulk_company.title")}
            </DialogTitle>
            <DialogDescription>
              {translate("resources.contacts.bulk_company.description")}
            </DialogDescription>
          </DialogHeader>

          <Form>
            <ReferenceInput
              source="company_id"
              reference="companies"
              perPage={10}
            >
              <AutocompleteCompanyInput
                label="resources.contacts.bulk_company.company"
                modal
                onChange={(value) => setCompanyId(value ?? null)}
              />
            </ReferenceInput>
          </Form>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isApplying}
              onClick={closeDialog}
            >
              {translate("ra.action.cancel")}
            </Button>
            <Button
              type="button"
              disabled={isBusy || companyId == null}
              onClick={applyCompanyToSelection}
            >
              {translate("resources.contacts.bulk_company.apply")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
