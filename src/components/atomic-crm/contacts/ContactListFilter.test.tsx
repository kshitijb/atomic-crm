import { getTagFilterValue, getTagIds } from "../tags/tagFilterValue";

it("parses and serializes combined tag filters", () => {
  expect(getTagIds("{12,34,56}")).toEqual([12, 34, 56]);
  expect(getTagFilterValue([12, 34, 56])).toBe("{12,34,56}");
});

it("tolerates an empty or malformed tag filter", () => {
  expect(getTagIds(undefined)).toEqual([]);
  expect(getTagIds("12,34")).toEqual([]);
  expect(getTagIds("{12,not-a-number}")).toEqual([12]);
});
