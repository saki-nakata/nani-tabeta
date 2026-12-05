import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { LoadTimelineResult } from "@/app/timeline/actions";
import type {
  RecordCardData,
  RecordListCursor,
  TimelineFilter,
} from "@/types/record";
import { useTimeline } from "./use-timeline";

// タイムラインを読む Server Action を偽物にする（返事の中身と、返すタイミングをテストで決める）
const { loadTimeline } = vi.hoisted(() => ({ loadTimeline: vi.fn() }));
vi.mock("@/app/timeline/actions", () => ({ loadTimeline }));

const SAKI_ID = "9249f1a6-0000-0000-0000-000000000000";
const TEST1_ID = "20b622c8-dd31-46e8-8f1a-64009c7febe5";

const allFilter: TimelineFilter = { categoryId: null, shopKindId: null };

function card(id: number): RecordCardData {
  return {
    id,
    eatenOn: "2026-11-20",
    rating: 4,
    itemName: `商品${id}`,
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

// 読めたときの返事（loginUserId は、その返事を読んだ人）
function success(
  cards: RecordCardData[],
  nextCursor: RecordListCursor | null,
  loginUserId: string | null,
): LoadTimelineResult {
  return {
    status: "success",
    cards,
    nextCursor,
    isGuest: loginUserId === null,
    loginUserId,
  };
}

// 返すタイミングをテストで決められる返事（古い返事があとから届く、を作るため）
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// ページの読み込み直し（window.location.reload）を偽物にして、呼ばれたかだけを見る
const reloadPage = vi.fn();

beforeEach(() => {
  vi.stubGlobal("location", { ...window.location, reload: reloadPage });
  // 通信の失敗の確認でログ（console.error）が出るので、テストの出力には出さない
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("useTimeline", () => {
  test("最初の 1 回分（成功）のカードと続きの目印から始めること", () => {
    const { result } = renderHook(() =>
      useTimeline(success([card(9), card(8)], cursor(8), SAKI_ID), SAKI_ID),
    );

    expect(result.current.cards).toEqual([card(9), card(8)]);
    expect(result.current.nextCursor).toEqual(cursor(8));
    expect(result.current.errorMessage).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  test("最初の 1 回分が失敗なら、カードは空・続きなしで、失敗の文から始めること", () => {
    const { result } = renderHook(() =>
      useTimeline(
        { status: "failed", message: "タイムラインを読み込めませんでした。" },
        SAKI_ID,
      ),
    );

    expect(result.current.cards).toEqual([]);
    expect(result.current.nextCursor).toBeNull();
    expect(result.current.errorMessage).toBe(
      "タイムラインを読み込めませんでした。",
    );
  });

  describe("読んだ人の確かめ", () => {
    test.each([
      ["ログイン中の人どうし", SAKI_ID],
      ["ゲストどうし（null と null）", null],
    ])(
      "読んだ人が画面を描いたときと同じ（%s）なら、続きをうしろに足し、目印を進めること",
      async (_, loginUserId) => {
        loadTimeline.mockResolvedValue(
          success([card(7), card(6)], cursor(6), loginUserId),
        );
        const { result } = renderHook(() =>
          useTimeline(
            success([card(9), card(8)], cursor(8), loginUserId),
            loginUserId,
          ),
        );

        await act(async () => {
          result.current.loadMore(allFilter);
        });

        expect(loadTimeline).toHaveBeenCalledWith(allFilter, cursor(8));
        expect(result.current.cards.map((card) => card.id)).toEqual([
          9, 8, 7, 6,
        ]);
        expect(result.current.nextCursor).toEqual(cursor(6));
        expect(reloadPage).not.toHaveBeenCalled();
      },
    );

    test.each([
      ["ログイン中 → ゲスト（ログアウト・期限切れ）", SAKI_ID, null],
      ["ログイン中 → 別の人（別のタブでログインし直した）", SAKI_ID, TEST1_ID],
      ["ゲスト → ログイン中（別のタブでログインした）", null, SAKI_ID],
    ])(
      "読んだ人が変わった（%s）ら、結果を足さず、続きを止めて、ページを読み込み直すこと",
      async (_, initialLoginUserId, loginUserId) => {
        loadTimeline.mockResolvedValue(
          success([card(7), card(6)], cursor(6), loginUserId),
        );
        const { result } = renderHook(() =>
          useTimeline(
            success([card(9), card(8)], cursor(8), initialLoginUserId),
            initialLoginUserId,
          ),
        );

        await act(async () => {
          result.current.loadMore(allFilter);
        });

        // ちがう人の結果（7・6）は混ぜない。描いたときの人のカードはそのまま
        expect(result.current.cards.map((card) => card.id)).toEqual([9, 8]);
        expect(result.current.nextCursor).toBeNull();
        expect(reloadPage).toHaveBeenCalledTimes(1);
      },
    );

    test("絞り込みを変えて最初から読んだときも、読んだ人が変わっていたらページを読み込み直すこと", async () => {
      loadTimeline.mockResolvedValue(success([card(5)], null, null));
      const { result } = renderHook(() =>
        useTimeline(success([card(9)], cursor(9), SAKI_ID), SAKI_ID),
      );

      await act(async () => {
        result.current.reload({ categoryId: 4, shopKindId: null });
      });

      expect(result.current.cards).toEqual([]);
      expect(reloadPage).toHaveBeenCalledTimes(1);
    });

    test("最初の読みこみが失敗し、やり直しで読めた人が画面の人と同じなら、カードを出すこと", async () => {
      loadTimeline.mockResolvedValue(success([card(9)], null, SAKI_ID));
      const { result } = renderHook(() =>
        useTimeline({ status: "failed", message: "失敗" }, SAKI_ID),
      );

      await act(async () => {
        result.current.retry(allFilter);
      });

      // 目印は進んでいない（null）ので、最初から読む
      expect(loadTimeline).toHaveBeenCalledWith(allFilter, null);
      expect(result.current.cards).toEqual([card(9)]);
      expect(result.current.errorMessage).toBeNull();
      expect(reloadPage).not.toHaveBeenCalled();
    });

    test("最初の読みこみが失敗し、やり直しで読めた人が画面の人とちがえば、ページを読み込み直すこと", async () => {
      // ヘッダーは me（ゲスト）で描いたが、やり直しでは JWT 付きで読めた（例：未登録の人）
      loadTimeline.mockResolvedValue(success([card(9)], null, SAKI_ID));
      const { result } = renderHook(() =>
        useTimeline({ status: "failed", message: "失敗" }, null),
      );

      await act(async () => {
        result.current.retry(allFilter);
      });

      expect(result.current.cards).toEqual([]);
      expect(reloadPage).toHaveBeenCalledTimes(1);
    });
  });

  test("絞り込みを変えたら、前の絞り込みの返事があとから届いても捨て、新しい絞り込みの結果だけを出すこと", async () => {
    const oldResponse = deferred<LoadTimelineResult>();
    const newResponse = deferred<LoadTimelineResult>();
    loadTimeline
      .mockReturnValueOnce(oldResponse.promise)
      .mockReturnValueOnce(newResponse.promise);
    const { result } = renderHook(() =>
      useTimeline(success([card(9)], cursor(9), SAKI_ID), SAKI_ID),
    );

    act(() => {
      result.current.reload({ categoryId: 1, shopKindId: null });
    });
    act(() => {
      result.current.reload({ categoryId: 2, shopKindId: null });
    });
    // 新しい絞り込みの返事が先に届き、前の絞り込みの返事があとから届く
    await act(async () => {
      newResponse.resolve(success([card(20)], null, SAKI_ID));
    });
    await act(async () => {
      oldResponse.resolve(success([card(10)], cursor(10), SAKI_ID));
    });

    expect(result.current.cards).toEqual([card(20)]);
    expect(result.current.nextCursor).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  test("続きの読みこみに失敗したら、目印を進めず、もう一度読むと同じ目印から読むこと", async () => {
    loadTimeline.mockResolvedValueOnce({
      status: "failed",
      message: "タイムラインを読み込めませんでした。",
    });
    const { result } = renderHook(() =>
      useTimeline(success([card(9)], cursor(9), SAKI_ID), SAKI_ID),
    );

    await act(async () => {
      result.current.loadMore(allFilter);
    });

    expect(result.current.errorMessage).toBe(
      "タイムラインを読み込めませんでした。",
    );
    expect(result.current.nextCursor).toEqual(cursor(9));
    expect(result.current.cards).toEqual([card(9)]);

    loadTimeline.mockResolvedValueOnce(success([card(8)], null, SAKI_ID));
    await act(async () => {
      result.current.retry(allFilter);
    });

    expect(loadTimeline).toHaveBeenLastCalledWith(allFilter, cursor(9));
    expect(result.current.cards.map((card) => card.id)).toEqual([9, 8]);
    expect(result.current.errorMessage).toBeNull();
  });

  test("サーバーに届かなかった（Server Action が投げた）ときも、失敗の文を出し、目印を進めないこと", async () => {
    loadTimeline.mockRejectedValue(new TypeError("Failed to fetch"));
    const { result } = renderHook(() =>
      useTimeline(success([card(9)], cursor(9), SAKI_ID), SAKI_ID),
    );

    await act(async () => {
      result.current.loadMore(allFilter);
    });

    expect(result.current.errorMessage).toBe(
      "タイムラインを読み込めませんでした。",
    );
    expect(result.current.nextCursor).toEqual(cursor(9));
    expect(result.current.isLoading).toBe(false);
  });

  test("最後のページ（続きの目印が null）では、続きを読まないこと", async () => {
    const { result } = renderHook(() =>
      useTimeline(success([card(9)], null, SAKI_ID), SAKI_ID),
    );

    await act(async () => {
      result.current.loadMore(allFilter);
    });

    expect(loadTimeline).not.toHaveBeenCalled();
  });

  test("続きを読みこんでいる間は、同じ続きをもう一度読まないこと", async () => {
    const response = deferred<LoadTimelineResult>();
    loadTimeline.mockReturnValue(response.promise);
    const { result } = renderHook(() =>
      useTimeline(success([card(9)], cursor(9), SAKI_ID), SAKI_ID),
    );

    act(() => {
      result.current.loadMore(allFilter);
    });
    act(() => {
      result.current.loadMore(allFilter);
    });
    await act(async () => {
      response.resolve(success([card(8)], null, SAKI_ID));
    });

    expect(loadTimeline).toHaveBeenCalledTimes(1);
    expect(result.current.cards.map((card) => card.id)).toEqual([9, 8]);
  });
});
