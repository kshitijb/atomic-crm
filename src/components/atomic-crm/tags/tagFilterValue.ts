import type { Identifier } from "ra-core";

export const getTagIds = (value: unknown): number[] => {
  if (
    typeof value !== "string" ||
    !value.startsWith("{") ||
    !value.endsWith("}")
  ) {
    return [];
  }
  return value
    .slice(1, -1)
    .split(",")
    .filter(Boolean)
    .map(Number)
    .filter(Number.isFinite);
};

export const getTagFilterValue = (ids: Identifier[]) => `{${ids.join(",")}}`;
