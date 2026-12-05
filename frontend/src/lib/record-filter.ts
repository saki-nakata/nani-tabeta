import type { RecordListFilter, TimelineFilter } from "@/types/record";

// 絞り込みなし（分類・業態・年が、全部「すべて」）
export const ALL_FILTER: RecordListFilter = {
  categoryId: null,
  shopKindId: null,
  year: null,
};

// 分類・業態・年のどれか 1 つでも絞り込んでいるか（0 件のときの文を分けるため）
export function isFiltered(filter: RecordListFilter): boolean {
  return (
    filter.categoryId !== null ||
    filter.shopKindId !== null ||
    filter.year !== null
  );
}

// タイムラインの絞り込みなし（分類・業態が、両方「すべて」。タイムラインに年の絞り込みはない）
export const ALL_TIMELINE_FILTER: TimelineFilter = {
  categoryId: null,
  shopKindId: null,
};

// タイムラインで、分類・業態のどちらか 1 つでも絞り込んでいるか（0 件のときの文を分けるため）
// isFiltered は年も見るので、年を持たないタイムラインの絞り込みには、こちらを使う
export function isTimelineFiltered(filter: TimelineFilter): boolean {
  return filter.categoryId !== null || filter.shopKindId !== null;
}
