import { useEffect, useState } from "react";
import { AlertTriangle, ArrowDown, CircleX, Merge } from "lucide-react";
import {
  Form,
  required,
  useDataProvider,
  useGetList,
  useNotify,
  useRecordContext,
  useRedirect,
  useTranslate,
} from "ra-core";
import type { Identifier } from "ra-core";
import { useMutation } from "@tanstack/react-query";

import { AutocompleteInput } from "@/components/admin/autocomplete-input";
import { ReferenceInput } from "@/components/admin/reference-input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Company } from "../types";

export const CompanyMergeButton = () => {
  const translate = useTranslate();
  const [mergeDialogOpen, setMergeDialogOpen] = useState(false);

  return (
    <>
      <Button
        variant="outline"
        className="h-6 cursor-pointer"
        size="sm"
        onClick={() => setMergeDialogOpen(true)}
      >
        <Merge className="w-4 h-4" />
        {translate("resources.companies.merge.action", {
          _: "Merge with another company",
        })}
      </Button>
      <CompanyMergeDialog
        open={mergeDialogOpen}
        onClose={() => setMergeDialogOpen(false)}
      />
    </>
  );
};

const CompanyMergeDialog = ({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) => {
  const loserCompany = useRecordContext<Company>();
  const notify = useNotify();
  const redirect = useRedirect();
  const translate = useTranslate();
  const dataProvider = useDataProvider();
  const [winnerId, setWinnerId] = useState<Identifier | null>(null);
  const [suggestedWinnerId, setSuggestedWinnerId] = useState<Identifier | null>(
    null,
  );
  const [isMerging, setIsMerging] = useState(false);

  const { mutateAsync } = useMutation({
    mutationKey: [
      "companies",
      "merge",
      { loserId: loserCompany?.id, winnerId },
    ],
    mutationFn: () => dataProvider.mergeCompanies(loserCompany?.id, winnerId),
  });

  const { data: matchingCompanies } = useGetList<Company>(
    "companies",
    {
      filter: {
        name: loserCompany?.name,
        "id@neq": `${loserCompany?.id}`,
      },
      pagination: { page: 1, perPage: 10 },
    },
    { enabled: open && !!loserCompany },
  );

  useEffect(() => {
    const suggestedId = matchingCompanies?.[0]?.id ?? null;
    setSuggestedWinnerId(suggestedId);
    setWinnerId(suggestedId);
  }, [matchingCompanies]);

  const handleMerge = async () => {
    if (!winnerId || !loserCompany) {
      notify("resources.companies.merge.select_target", {
        type: "warning",
        messageArgs: { _: "Please select a company to merge with" },
      });
      return;
    }

    try {
      setIsMerging(true);
      await mutateAsync();
      notify("resources.companies.merge.success", {
        type: "success",
        messageArgs: { _: "Companies merged successfully" },
      });
      redirect(`/companies/${winnerId}/show`);
      onClose();
    } catch (error) {
      notify("resources.companies.merge.error", {
        type: "error",
        messageArgs: { _: "Failed to merge companies" },
      });
      console.error("Company merge failed:", error);
    } finally {
      setIsMerging(false);
    }
  };

  if (!loserCompany) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="md:min-w-lg max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {translate("resources.companies.merge.title", {
              _: "Merge Company",
            })}
          </DialogTitle>
          <DialogDescription>
            {translate("resources.companies.merge.description", {
              _: "Merge this company with another one.",
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="p-4 bg-primary/5 rounded-lg border border-primary/20">
            <p className="font-medium text-sm">
              {translate("resources.companies.merge.current_company", {
                _: "Current Company (will be deleted)",
              })}
            </p>
            <div className="font-medium text-sm mt-4">{loserCompany.name}</div>

            <div className="flex justify-center my-4">
              <ArrowDown className="h-5 w-5 text-muted-foreground" />
            </div>

            <p className="font-medium text-sm mb-2">
              {translate("resources.companies.merge.target_company", {
                _: "Target Company (will be kept)",
              })}
            </p>
            <Form>
              <ReferenceInput
                source="winner_id"
                reference="companies"
                filter={{ "id@neq": loserCompany.id }}
              >
                <AutocompleteInput
                  label=""
                  optionText="name"
                  validate={required()}
                  onChange={setWinnerId}
                  defaultValue={suggestedWinnerId}
                  helperText={false}
                />
              </ReferenceInput>
            </Form>
          </div>

          {winnerId && (
            <>
              <div className="space-y-2">
                <p className="font-medium text-sm">
                  {translate("resources.companies.merge.what_will_be_merged", {
                    _: "What will be merged:",
                  })}
                </p>
                <ul className="text-sm text-muted-foreground space-y-1 ml-4">
                  {(loserCompany.nb_contacts ?? 0) > 0 && (
                    <li>
                      • {loserCompany.nb_contacts} contact
                      {loserCompany.nb_contacts !== 1 ? "s" : ""} will be
                      reassigned
                    </li>
                  )}
                  {(loserCompany.nb_deals ?? 0) > 0 && (
                    <li>
                      • {loserCompany.nb_deals} deal
                      {loserCompany.nb_deals !== 1 ? "s" : ""} will be
                      reassigned
                    </li>
                  )}
                  {loserCompany.context_links?.length ? (
                    <li>
                      • Context links and missing company details will be added
                    </li>
                  ) : null}
                  {!loserCompany.nb_contacts &&
                    !loserCompany.nb_deals &&
                    !loserCompany.context_links?.length && (
                      <li className="text-muted-foreground/60">
                        {translate(
                          "resources.companies.merge.no_additional_data",
                          {
                            _: "No additional data to merge",
                          },
                        )}
                      </li>
                    )}
                </ul>
              </div>
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>
                  {translate("resources.companies.merge.warning_title", {
                    _: "Warning: Destructive Operation",
                  })}
                </AlertTitle>
                <AlertDescription>
                  {translate("resources.companies.merge.warning_description", {
                    _: "All relationships and data will be transferred to the target company. This action cannot be undone.",
                  })}
                </AlertDescription>
              </Alert>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={isMerging}>
            <CircleX />
            {translate("ra.action.cancel")}
          </Button>
          <Button onClick={handleMerge} disabled={!winnerId || isMerging}>
            <Merge />
            {isMerging
              ? translate("resources.companies.merge.merging", {
                  _: "Merging...",
                })
              : translate("resources.companies.merge.confirm", {
                  _: "Merge Companies",
                })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
