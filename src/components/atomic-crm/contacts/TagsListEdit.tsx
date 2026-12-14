import { Plus, X } from "lucide-react";
import {
  useGetMany,
  useRecordContext,
  useTranslate,
  useUpdate,
  type Identifier,
} from "ra-core";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import { TagChip } from "../tags/TagChip";
import { TagCreateModal } from "../tags/TagCreateModal";
import { getTagStyle } from "../tags/getTagStyle";
import { TagPicker } from "../tags/TagPicker";
import type { Contact, Tag } from "../types";

export const TagsListEdit = () => {
  const record = useRecordContext<Contact>();
  const [open, setOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedTags, setSelectedTags] = useState<Tag[]>([]);
  const translate = useTranslate();

  const { data: tags } = useGetMany<Tag>(
    "tags",
    { ids: record?.tags },
    { enabled: record && record.tags && record.tags.length > 0 },
  );
  const [update] = useUpdate<Contact>();

  const toggleTag = (tag: Tag) => {
    setSelectedTags((previous) =>
      previous.some((selected) => selected.id === tag.id)
        ? previous.filter((selected) => selected.id !== tag.id)
        : [...previous, tag],
    );
  };

  const applySelectedTags = async () => {
    if (!record || !selectedTags.length) return;
    await update(
      "contacts",
      {
        id: record.id,
        data: {
          tags: [
            ...new Set([
              ...(record.tags ?? []),
              ...selectedTags.map((tag) => tag.id),
            ]),
          ],
        },
        previousData: record,
      },
      {
        onSuccess: () => {
          setSelectedTags([]);
          setPickerOpen(false);
        },
      },
    );
  };

  const handleTagDelete = async (id: Identifier) => {
    if (!record) {
      throw new Error("No contact record found");
    }
    const tags = record.tags.filter((tagId) => tagId !== id);
    await update("contacts", {
      id: record.id,
      data: { tags },
      previousData: record,
    });
  };

  const openTagCreateDialog = () => {
    setPickerOpen(false);
    setOpen(true);
  };

  const handleTagCreateClose = () => {
    setOpen(false);
  };

  const handleTagCreated = useCallback(
    async (tag: Tag) => {
      if (!record) {
        throw new Error("No contact record found");
      }

      setSelectedTags((previous) =>
        previous.some((selected) => selected.id === tag.id)
          ? previous
          : [...previous, tag],
      );
      setOpen(false);
      setPickerOpen(true);
    },
    [record],
  );

  if (!record) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {tags?.map((tag) => (
        <div key={tag.id}>
          <TagChip tag={tag} onUnlink={() => handleTagDelete(tag.id)} />
        </div>
      ))}

      <div>
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger
            render={
              <Button
                variant="outline"
                size="sm"
                className="h-9 md:h-6 cursor-pointer"
              />
            }
          >
            <Plus className="w-4 h-4 md:w-3 md:h-3 mr-1" />
            {translate("resources.tags.action.add")}
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-80 max-w-[calc(100vw-2rem)] p-0"
          >
            {pickerOpen && (
              <TagPicker
                excludedIds={record.tags}
                selectedTagIds={selectedTags.map((tag) => tag.id)}
                onSelect={toggleTag}
                onCreate={openTagCreateDialog}
              />
            )}
            {selectedTags.length > 0 && (
              <div className="border-t p-2">
                <div className="flex flex-wrap gap-1 mb-2">
                  {selectedTags.map((tag) => (
                    <Badge
                      key={tag.id}
                      className="text-black font-normal gap-1"
                      style={getTagStyle(tag.color)}
                    >
                      {tag.name}
                      <button
                        type="button"
                        aria-label={translate(
                          "resources.contacts.bulk_tag.remove",
                          { name: tag.name },
                        )}
                        onClick={() => toggleTag(tag)}
                      >
                        <X className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  onClick={() => void applySelectedTags()}
                >
                  {translate("resources.contacts.bulk_tag.apply", {
                    count: selectedTags.length,
                  })}
                </Button>
              </div>
            )}
          </PopoverContent>
        </Popover>
      </div>

      <TagCreateModal
        open={open}
        onClose={handleTagCreateClose}
        onSuccess={handleTagCreated}
      />
    </div>
  );
};
