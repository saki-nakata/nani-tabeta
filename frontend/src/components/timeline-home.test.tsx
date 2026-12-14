import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { LoadTimelineResult } from "@/app/timeline/actions";
import type { Category, ShopKind } from "@/types/master";
import type { RecordCardData, RecordListCursor } from "@/types/record";
import { TimelineHome } from "./timeline-home";

// タイムラインを読む Server Action を偽物にする（どの絞り込み・目印で頼まれたかを確かめる）
const { loadTimeline } = vi.hoisted(() => ({ loadTimeline: vi.fn() }));
vi.mock("@/app/timeline/actions", () => ({ loadTimeline }));
// カードの「編集」「削除」の部品が読み込むもの（タイムラインでは出さないが、読み込みで止まらないように偽物にする）
vi.mock("@/app/records/[id]/actions", () => ({ removeRecord: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

// 一覧の見張り番（IntersectionObserver）の偽物。「目印が画面に入った」をテストから起こせるようにする
// 絞り込みの横に動く行（Embla Carousel）も見張り番を作るので、一覧の見張り番（下の端の 300px 手前から見張る）だけを覚える
let observerCallbacks: IntersectionObserverCallback[] = [];
class FakeIntersectionObserver {
  constructor(
    callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    if (options?.rootMargin === "0px 0px 300px 0px") {
      observerCallbacks.push(callback);
    }
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

// 一覧のいちばん新しい見張り番に、目印が画面に入ったと知らせる
async function scrollToBottom() {
  const callback = observerCallbacks.at(-1)!;
  await act(async () => {
    callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
  });
}

// 絞り込みの横に動く行（Embla Carousel）が使う、ブラウザの機能の偽物（jsdom にはない）
class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const SAKI_ID = "9249f1a6-0000-0000-0000-000000000000";
const TODAY = "2026-12-02";

const categories: Category[] = [
  { id: 1, categoryName: "ごはん", categoryEmoji: "🍚" },
  { id: 3, categoryName: "麺類", categoryEmoji: "🍝" },
];

const shopKinds: ShopKind[] = [
  { id: 2, shopKindName: "コンビニ", shopKindEmoji: "🏪" },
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

function cursor(id: number): RecordListCursor {
  return { eatenOn: "2026-11-20", id };
}

function success(
  cards: RecordCardData[],
  nextCursor: RecordListCursor | null,
): LoadTimelineResult {
  return {
    status: "success",
    cards,
    nextCursor,
    isGuest: false,
    loginUserId: SAKI_ID,
  };
}

function renderHome(initialResult: LoadTimelineResult) {
  return render(
    <TimelineHome
      initialResult={initialResult}
      initialLoginUserId={SAKI_ID}
      today={TODAY}
      categories={categories}
      shopKinds={shopKinds}
    />,
  );
}

function categoryButton(name: string) {
  return within(
    screen.getByRole("region", { name: "分類で絞り込む" }),
  ).getByRole("button", { name });
}

// その日の見出しの、開け閉めのボタン
function dayButton(label: string) {
  return within(
    screen.getByRole("heading", { level: 2, name: label }),
  ).getByRole("button", { name: label });
}

// その日の見出しの下に出ているカードの数（閉じている日は 0）
function visibleCardCount(label: string) {
  return within(
    screen.getByRole("heading", { level: 2, name: label }).closest("section")!,
  ).queryAllByRole("listitem").length;
}

beforeEach(() => {
  observerCallbacks = [];
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  vi.stubGlobal("ResizeObserver", NoopObserver);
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
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("TimelineHome", () => {
  test("サーバーで読んだ最初の 1 回分を、絞り込み「すべて」で日付の見出しと一緒に出すこと（ここでは読み直さない）", () => {
    renderHome(
      success(
        [card(9, "2026-12-02", "抹茶ラテ"), card(8, "2026-12-01", "牛丼")],
        null,
      ),
    );

    expect(screen.getByRole("heading", { name: "今日" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "昨日" })).toBeDefined();
    expect(screen.getByText("抹茶ラテ")).toBeDefined();
    expect(categoryButton("すべて").ariaPressed).toBe("true");
    expect(loadTimeline).not.toHaveBeenCalled();
  });

  test("分類を押したら、ボタンを押された状態にし、新しい絞り込みで最初から読み直して、カードを入れ替えること", async () => {
    loadTimeline.mockResolvedValue(
      success([card(20, "2026-11-30", "ざるそば")], null),
    );
    renderHome(success([card(9, "2026-12-02", "抹茶ラテ")], cursor(9)));

    await userEvent.click(categoryButton("麺類"));

    expect(loadTimeline).toHaveBeenCalledWith(
      { categoryId: 3, shopKindId: null },
      null,
    );
    expect(categoryButton("麺類").ariaPressed).toBe("true");
    expect(screen.getByText("ざるそば")).toBeDefined();
    expect(screen.queryByText("抹茶ラテ")).toBeNull();
  });

  test("絞り込んだら日付の見出しを消してカードを続けて並べ、「すべて」に戻したら見出しを戻すこと", async () => {
    loadTimeline
      .mockResolvedValueOnce(
        success(
          [
            card(20, "2026-11-30", "ざるそば"),
            card(19, "2026-11-29", "ラーメン"),
          ],
          null,
        ),
      )
      .mockResolvedValueOnce(
        success(
          [card(9, "2026-12-02", "抹茶ラテ"), card(8, "2026-12-01", "牛丼")],
          null,
        ),
      );
    renderHome(
      success(
        [card(9, "2026-12-02", "抹茶ラテ"), card(8, "2026-12-01", "牛丼")],
        null,
      ),
    );

    await userEvent.click(categoryButton("麺類"));

    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
    expect(screen.getByText("ざるそば")).toBeDefined();
    expect(screen.getByText("ラーメン")).toBeDefined();

    await userEvent.click(categoryButton("すべて"));

    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(["今日", "昨日"]);
  });

  test("下まで来たら、今の絞り込みと続きの目印で、続きを読んでうしろに足すこと", async () => {
    // 1 回目：絞り込みの変更（麺類）。2 回目：続き
    loadTimeline
      .mockResolvedValueOnce(
        success([card(20, "2026-11-30", "ざるそば")], cursor(20)),
      )
      .mockResolvedValueOnce(
        success([card(19, "2026-11-29", "ラーメン")], null),
      );
    renderHome(success([card(9, "2026-12-02", "抹茶ラテ")], cursor(9)));

    await userEvent.click(categoryButton("麺類"));
    await scrollToBottom();

    // 絞り込みを変えたあとの続きは、変えたあとの絞り込み（麺類）と、そのときの目印で読む
    expect(loadTimeline).toHaveBeenLastCalledWith(
      { categoryId: 3, shopKindId: null },
      cursor(20),
    );
    expect(screen.getByText("ざるそば")).toBeDefined();
    expect(screen.getByText("ラーメン")).toBeDefined();
  });

  test("最初の読みこみが失敗なら、失敗と「もう一度読む」を出し、押すと今の絞り込みで最初から読むこと", async () => {
    loadTimeline.mockResolvedValue(
      success([card(9, "2026-12-02", "抹茶ラテ")], null),
    );
    renderHome({
      status: "failed",
      message: "タイムラインを読み込めませんでした。",
    });

    expect(screen.getByRole("alert").textContent).toBe(
      "タイムラインを読み込めませんでした。",
    );

    await userEvent.click(screen.getByRole("button", { name: "もう一度読む" }));

    expect(loadTimeline).toHaveBeenCalledWith(
      { categoryId: null, shopKindId: null },
      null,
    );
    expect(screen.getByText("抹茶ラテ")).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  describe("日ごとの開閉", () => {
    test("見出しを押すとその日だけ閉じ、もう一度押すと開くこと", async () => {
      renderHome(
        success(
          [card(9, "2026-12-02", "抹茶ラテ"), card(8, "2026-12-01", "牛丼")],
          null,
        ),
      );

      await userEvent.click(dayButton("今日"));

      expect(dayButton("今日").getAttribute("aria-expanded")).toBe("false");
      expect(visibleCardCount("今日")).toBe(0);
      expect(visibleCardCount("昨日")).toBe(1);

      await userEvent.click(dayButton("今日"));

      expect(dayButton("今日").getAttribute("aria-expanded")).toBe("true");
      expect(visibleCardCount("今日")).toBe(1);
    });

    test("閉じた日に、続きの読みこみで同じ日のカードが届いても、閉じたままにすること", async () => {
      loadTimeline.mockResolvedValue(
        success([card(7, "2026-12-02", "おにぎり")], null),
      );
      renderHome(success([card(9, "2026-12-02", "抹茶ラテ")], cursor(9)));

      await userEvent.click(dayButton("今日"));
      await scrollToBottom();

      expect(loadTimeline).toHaveBeenCalledTimes(1);
      expect(dayButton("今日").getAttribute("aria-expanded")).toBe("false");
      expect(visibleCardCount("今日")).toBe(0);
      // 開くと、届いたカードも一緒に出る
      await userEvent.click(dayButton("今日"));
      expect(visibleCardCount("今日")).toBe(2);
    });

    test("閉じた日のカードだけの続きが届いて、まだ続きがあれば、見張りを作り直して次も読むこと", async () => {
      // 1 回目の続き：閉じている今日のカードだけ（画面の高さは変わらない）、まだ続きがある
      // 2 回目の続き：昨日のカード、続きはない
      loadTimeline
        .mockResolvedValueOnce(
          success([card(7, "2026-12-02", "おにぎり")], {
            eatenOn: "2026-12-02",
            id: 7,
          }),
        )
        .mockResolvedValueOnce(success([card(6, "2026-12-01", "牛丼")], null));
      renderHome(success([card(9, "2026-12-02", "抹茶ラテ")], cursor(9)));

      await userEvent.click(dayButton("今日"));
      await scrollToBottom();
      const observerCountAfterFirst = observerCallbacks.length;

      // 続きの目印が変わったので、一覧の見張りが作り直されている
      expect(observerCountAfterFirst).toBeGreaterThan(1);
      // ブラウザの見張りは、作られたときに「今、画面に入っているか」を 1 回知らせる（それをまねする）
      await scrollToBottom();

      expect(loadTimeline).toHaveBeenCalledTimes(2);
      expect(loadTimeline).toHaveBeenLastCalledWith(
        { categoryId: null, shopKindId: null },
        { eatenOn: "2026-12-02", id: 7 },
      );
      // 今日は閉じたまま、新しく届いた昨日は開いて出る
      expect(dayButton("今日").getAttribute("aria-expanded")).toBe("false");
      expect(visibleCardCount("今日")).toBe(0);
      expect(dayButton("昨日").getAttribute("aria-expanded")).toBe("true");
      expect(visibleCardCount("昨日")).toBe(1);
    });

    test("日を閉じてから絞り込み、「すべて」に戻したら、全部開いていること", async () => {
      const allCards = [
        card(9, "2026-12-02", "抹茶ラテ"),
        card(8, "2026-12-01", "牛丼"),
      ];
      loadTimeline
        .mockResolvedValueOnce(
          success([card(20, "2026-11-30", "ざるそば")], null),
        )
        .mockResolvedValueOnce(success(allCards, null));
      renderHome(success(allCards, null));

      await userEvent.click(dayButton("今日"));
      await userEvent.click(dayButton("昨日"));
      await userEvent.click(categoryButton("麺類"));
      await userEvent.click(categoryButton("すべて"));

      expect(dayButton("今日").getAttribute("aria-expanded")).toBe("true");
      expect(dayButton("昨日").getAttribute("aria-expanded")).toBe("true");
      expect(visibleCardCount("今日")).toBe(1);
      expect(visibleCardCount("昨日")).toBe(1);
    });
  });

  test("絞り込んで 0 件なら「この条件の記録はありません」、絞り込んでいなければ「記録はまだありません」と出すこと", async () => {
    loadTimeline.mockResolvedValue(success([], null));
    renderHome(success([], null));

    expect(screen.getByText("記録はまだありません")).toBeDefined();

    await userEvent.click(categoryButton("麺類"));

    expect(screen.getByText("この条件の記録はありません")).toBeDefined();
  });
});
