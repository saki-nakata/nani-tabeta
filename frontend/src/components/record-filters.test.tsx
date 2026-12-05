import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Category, ShopKind } from "@/types/master";
import type { RecordListFilter, TimelineFilter } from "@/types/record";
import { CategoryShopKindFilters, RecordFilters } from "./record-filters";

const categories: Category[] = [
  { id: 1, categoryName: "ごはん", categoryEmoji: "🍚" },
  { id: 3, categoryName: "麺類", categoryEmoji: "🍝" },
];

const shopKinds: ShopKind[] = [
  { id: 2, shopKindName: "コンビニ", shopKindEmoji: "🏪" },
  { id: 5, shopKindName: "カフェ", shopKindEmoji: "☕" },
];

// 分類・業態・年の行は、横にスクロールできる 1 行（名前の付いたまとまり）として出ている
function row(name: string) {
  return screen.getByRole("region", { name });
}

// 横に動く行（Embla Carousel）が使う、ブラウザの機能の偽物
// テスト用のブラウザ（jsdom）にはないので、何もしない形で用意する（動き方ではなく、ボタンと知らせを確かめるため）
class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
  vi.stubGlobal("ResizeObserver", NoopObserver);
  vi.stubGlobal("IntersectionObserver", NoopObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CategoryShopKindFilters（タイムラインの絞り込み）", () => {
  test("分類・業態の 2 行だけを出し、年の行は出さないこと", () => {
    render(
      <CategoryShopKindFilters
        filter={{ categoryId: null, shopKindId: null }}
        categories={categories}
        shopKinds={shopKinds}
        onChange={vi.fn()}
      />,
    );

    expect(row("分類で絞り込む")).toBeDefined();
    expect(row("業態で絞り込む")).toBeDefined();
    expect(screen.queryByRole("region", { name: "年で絞り込む" })).toBeNull();
  });

  test("選んでいる分類・業態のボタンを、押された状態にすること", () => {
    render(
      <CategoryShopKindFilters
        filter={{ categoryId: 3, shopKindId: null }}
        categories={categories}
        shopKinds={shopKinds}
        onChange={vi.fn()}
      />,
    );

    const categoryRow = within(row("分類で絞り込む"));
    expect(categoryRow.getByRole("button", { name: "麺類" }).ariaPressed).toBe(
      "true",
    );
    expect(
      categoryRow.getByRole("button", { name: "すべて" }).ariaPressed,
    ).toBe("false");
    // 業態は「すべて」
    expect(
      within(row("業態で絞り込む")).getByRole("button", { name: "すべて" })
        .ariaPressed,
    ).toBe("true");
  });

  test("業態を押したら、分類はそのままで、新しい業態を知らせること", async () => {
    const onChange = vi.fn();
    render(
      <CategoryShopKindFilters
        filter={{ categoryId: 3, shopKindId: null }}
        categories={categories}
        shopKinds={shopKinds}
        onChange={onChange}
      />,
    );

    await userEvent.click(
      within(row("業態で絞り込む")).getByRole("button", { name: "コンビニ" }),
    );

    const expected: TimelineFilter = { categoryId: 3, shopKindId: 2 };
    expect(onChange).toHaveBeenCalledWith(expected);
  });

  test("選んでいる分類をもう一度押したら、「すべて」に戻すこと", async () => {
    const onChange = vi.fn();
    render(
      <CategoryShopKindFilters
        filter={{ categoryId: 3, shopKindId: 2 }}
        categories={categories}
        shopKinds={shopKinds}
        onChange={onChange}
      />,
    );

    await userEvent.click(
      within(row("分類で絞り込む")).getByRole("button", { name: "麺類" }),
    );

    const expected: TimelineFilter = { categoryId: null, shopKindId: 2 };
    expect(onChange).toHaveBeenCalledWith(expected);
  });
});

describe("RecordFilters（記録の一覧の絞り込み）", () => {
  // 麺類・すべての業態・2025年 を選んでいる
  const filter: RecordListFilter = {
    categoryId: 3,
    shopKindId: null,
    year: 2025,
  };

  test("分類・業態・年の 3 行を出すこと", () => {
    render(
      <RecordFilters
        filter={filter}
        categories={categories}
        shopKinds={shopKinds}
        years={[2026, 2025]}
        onChange={vi.fn()}
      />,
    );

    expect(row("分類で絞り込む")).toBeDefined();
    expect(row("業態で絞り込む")).toBeDefined();
    expect(
      within(row("年で絞り込む")).getByRole("button", { name: "2025年" })
        .ariaPressed,
    ).toBe("true");
  });

  test("業態を押しても、選んでいる年は残すこと", async () => {
    const onChange = vi.fn();
    render(
      <RecordFilters
        filter={filter}
        categories={categories}
        shopKinds={shopKinds}
        years={[2026, 2025]}
        onChange={onChange}
      />,
    );

    await userEvent.click(
      within(row("業態で絞り込む")).getByRole("button", { name: "コンビニ" }),
    );

    const expected: RecordListFilter = {
      categoryId: 3,
      shopKindId: 2,
      year: 2025,
    };
    expect(onChange).toHaveBeenCalledWith(expected);
  });

  test("分類の「すべて」を押しても、選んでいる年は残すこと", async () => {
    const onChange = vi.fn();
    render(
      <RecordFilters
        filter={filter}
        categories={categories}
        shopKinds={shopKinds}
        years={[2026, 2025]}
        onChange={onChange}
      />,
    );

    await userEvent.click(
      within(row("分類で絞り込む")).getByRole("button", { name: "すべて" }),
    );

    const expected: RecordListFilter = {
      categoryId: null,
      shopKindId: null,
      year: 2025,
    };
    expect(onChange).toHaveBeenCalledWith(expected);
  });

  test("年を押したら、分類・業態はそのままで、新しい年を知らせること", async () => {
    const onChange = vi.fn();
    render(
      <RecordFilters
        filter={filter}
        categories={categories}
        shopKinds={shopKinds}
        years={[2026, 2025]}
        onChange={onChange}
      />,
    );

    await userEvent.click(
      within(row("年で絞り込む")).getByRole("button", { name: "2026年" }),
    );

    const expected: RecordListFilter = {
      categoryId: 3,
      shopKindId: null,
      year: 2026,
    };
    expect(onChange).toHaveBeenCalledWith(expected);
  });
});
