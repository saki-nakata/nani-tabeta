import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Category } from "@/types/master";
import type { RecordCardData } from "@/types/record";
import { TimelineList } from "./timeline-list";

// カードの「編集」「削除」の部品が読み込むもの（このテストでは出さないが、読み込みで止まらないように偽物にする）
vi.mock("@/app/records/[id]/actions", () => ({ removeRecord: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

// 見張り番（IntersectionObserver）の偽物
// テスト用のブラウザ（jsdom）にはないので、作られた見張り番を覚えておき、「画面に入った」をテストから起こせるようにする
type FakeObserver = {
  callback: IntersectionObserverCallback;
  options: IntersectionObserverInit | undefined;
  observe: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
};
let observers: FakeObserver[] = [];

class FakeIntersectionObserver {
  constructor(
    callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    const observer: FakeObserver = {
      callback,
      options,
      observe: vi.fn(),
      disconnect: vi.fn(),
    };
    observers.push(observer);
    return observer as unknown as FakeIntersectionObserver;
  }
}

// いちばん新しい見張り番に、目印が画面に入った（出た）と知らせる
function scrollMarkerIntersects(isIntersecting: boolean) {
  const observer = observers.at(-1)!;
  observer.callback(
    [{ isIntersecting } as IntersectionObserverEntry],
    observer as unknown as IntersectionObserver,
  );
}

const categories: Category[] = [
  { id: 1, categoryName: "ドリンク", categoryEmoji: "🍹" },
];

function card(id: number, eatenOn: string, itemName: string): RecordCardData {
  return {
    id,
    eatenOn,
    rating: 4,
    itemName,
    categoryId: 1,
    shopName: "スタバ",
    mainPhotoPath: null,
    photoCount: 0,
    nickname: "あお",
    mainPhotoUrl: null,
  };
}

// 今日は 2026-12-02（水）
const TODAY = "2026-12-02";

const cards = [
  card(9, "2026-12-02", "抹茶ラテ"),
  card(8, "2026-12-02", "牛丼"),
  card(7, "2026-12-01", "おにぎり"),
  card(6, "2026-11-28", "からあげ棒"),
];

// 何も指定しなければ、読めて続きがある状態
function renderList(props: Partial<Parameters<typeof TimelineList>[0]> = {}) {
  const onLoadMore = props.onLoadMore ?? vi.fn();
  const onRetry = props.onRetry ?? vi.fn();
  const view = render(
    <TimelineList
      cards={cards}
      today={TODAY}
      hasMore={true}
      isLoading={false}
      errorMessage={null}
      isFiltered={false}
      categories={categories}
      {...props}
      onLoadMore={onLoadMore}
      onRetry={onRetry}
    />,
  );
  return { ...view, onLoadMore, onRetry };
}

beforeEach(() => {
  observers = [];
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("TimelineList", () => {
  test("食べた日が変わる所に見出しを入れ、見出しの下にその日の記録を並べること", () => {
    renderList();

    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "今日",
      "昨日",
      "11月28日(土)",
    ]);
    // 見出しのまとまりの中に、その日の記録だけがある
    const todaySection = within(headings[0].closest("section")!);
    expect(todaySection.getByText("抹茶ラテ")).toBeDefined();
    expect(todaySection.getByText("牛丼")).toBeDefined();
    expect(todaySection.queryByText("おにぎり")).toBeNull();
  });

  test("カードに記録した人を出し、「編集」「削除」は出さないこと", () => {
    renderList();

    expect(screen.getAllByText("記録した人：")).toHaveLength(4);
    expect(screen.queryByRole("link", { name: "編集" })).toBeNull();
    expect(screen.queryByRole("button", { name: "削除" })).toBeNull();
  });

  describe("絞り込み中", () => {
    test("日付の見出しを出さず、読んだ分ぜんぶのカードを、食べた日の新しい順のまま 1 つの並びに続けて並べること", () => {
      renderList({ isFiltered: true });

      expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
      // 日ごとに分かれず、並びは 1 つだけ
      expect(screen.getAllByRole("list")).toHaveLength(1);
      const items = screen.getAllByRole("listitem");
      expect(items).toHaveLength(4);
      ["抹茶ラテ", "牛丼", "おにぎり", "からあげ棒"].forEach(
        (itemName, index) => {
          expect(within(items[index]).getByText(itemName)).toBeDefined();
        },
      );
    });

    test("見出しがなくても、今年以外の記録はカードの日付に年が付くこと（去年の次に今年が来ても読めるように）", () => {
      renderList({
        isFiltered: true,
        cards: [card(9, "2026-11-15", "親子丼"), card(3, "2025-09-25", "天丼")],
      });

      const [thisYear, lastYear] = screen.getAllByRole("listitem");
      expect(within(thisYear).getByText("11/15")).toBeDefined();
      expect(within(lastYear).getByText("2025/9/25")).toBeDefined();
    });

    test("0 件なら、空の並びは出さず「この条件の記録はありません」だけを出すこと", () => {
      renderList({ cards: [], hasMore: false, isFiltered: true });

      expect(screen.queryByRole("list")).toBeNull();
      expect(screen.getByText("この条件の記録はありません")).toBeDefined();
    });
  });

  describe("0 件のとき", () => {
    test("絞り込んでいなければ「記録はまだありません」と出すこと", () => {
      renderList({ cards: [], hasMore: false });

      expect(screen.getByText("記録はまだありません")).toBeDefined();
    });

    test("絞り込んでいれば「この条件の記録はありません」と出すこと", () => {
      renderList({ cards: [], hasMore: false, isFiltered: true });

      expect(screen.getByText("この条件の記録はありません")).toBeDefined();
    });

    test("読み込み中は、0 件の文を出さず、読み込み中と知らせること", () => {
      renderList({ cards: [], hasMore: false, isLoading: true });

      expect(screen.queryByText("記録はまだありません")).toBeNull();
      expect(screen.getByRole("status").textContent).toBe("読み込み中…");
    });
  });

  describe("失敗したとき", () => {
    test("失敗の文と「もう一度読む」を出し、押すとやり直しを知らせること（0 件の文は出さない）", async () => {
      const { onRetry } = renderList({
        cards: [],
        errorMessage: "タイムラインを読み込めませんでした。",
      });

      expect(screen.getByRole("alert").textContent).toBe(
        "タイムラインを読み込めませんでした。",
      );
      expect(screen.queryByText("記録はまだありません")).toBeNull();

      await userEvent.click(
        screen.getByRole("button", { name: "もう一度読む" }),
      );

      expect(onRetry).toHaveBeenCalledTimes(1);
    });

    test("失敗しているあいだは、目印を見張らないこと（同じ失敗を何度もくり返さないため）", () => {
      renderList({ errorMessage: "タイムラインを読み込めませんでした。" });

      expect(observers).toHaveLength(0);
    });
  });

  describe("無限スクロール", () => {
    test("続きがあれば、目印を画面の 300px 手前から見張り、画面に入ったら続きを読むこと", () => {
      const { onLoadMore } = renderList();

      expect(observers).toHaveLength(1);
      expect(observers[0].observe).toHaveBeenCalledTimes(1);
      expect(observers[0].options).toEqual({
        rootMargin: "0px 0px 300px 0px",
      });

      // 画面から出たと知らされても読まない
      scrollMarkerIntersects(false);
      expect(onLoadMore).not.toHaveBeenCalled();

      scrollMarkerIntersects(true);
      expect(onLoadMore).toHaveBeenCalledTimes(1);
    });

    test("続きがなければ（最後のページ）、目印を見張らないこと", () => {
      renderList({ hasMore: false });

      expect(observers).toHaveLength(0);
    });

    test("最後のページまで読んだら、前の見張りをやめること", () => {
      const { rerender, onLoadMore, onRetry } = renderList();
      const firstObserver = observers[0];

      rerender(
        <TimelineList
          cards={cards}
          today={TODAY}
          hasMore={false}
          isLoading={false}
          errorMessage={null}
          isFiltered={false}
          categories={categories}
          onLoadMore={onLoadMore}
          onRetry={onRetry}
        />,
      );

      expect(firstObserver.disconnect).toHaveBeenCalledTimes(1);
      // 新しい見張りは始めない
      expect(observers).toHaveLength(1);
    });
  });
});
