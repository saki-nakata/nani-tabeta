import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import type { RecordListCard, TimelineFilter } from "@/types/record";
import { loadTimeline } from "./actions";

// タイムラインを読む関数（searchTimeline）と、写真の URL を作る関数を偽物にする
// searchTimeline は publicApiFetch の結果（data・isGuest・loginUserId）をそのまま返すので、その形で返す
const { searchTimeline, getPhotoUrlsOrNull } = vi.hoisted(() => ({
  searchTimeline: vi.fn(),
  getPhotoUrlsOrNull: vi.fn(),
}));
vi.mock("@/lib/api/records", () => ({ searchTimeline }));
vi.mock("@/lib/photos/url", () => ({ getPhotoUrlsOrNull }));
// 本物の ApiError を読み込む先で、Supabase の窓口（next/headers）を使わないようにする
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const LOGIN_USER_ID = "20b622c8-dd31-46e8-8f1a-64009c7febe5";

const allFilter: TimelineFilter = { categoryId: null, shopKindId: null };

const cardWithoutPhoto: RecordListCard = {
  id: 11,
  eatenOn: "2026-11-26",
  rating: 4,
  itemName: "おにぎり",
  categoryId: 1,
  shopName: "セブンイレブン",
  mainPhotoPath: null,
  photoCount: 0,
  nickname: "あお",
};

const cardWithPhoto: RecordListCard = {
  id: 2,
  eatenOn: "2026-11-20",
  rating: 3,
  itemName: "Latte",
  categoryId: 10,
  shopName: "スタバ",
  mainPhotoPath: "u2/records/a.webp",
  photoCount: 1,
  nickname: "みどり",
};

const photoUrl = "https://example.supabase.co/public/photos/u2/records/a.webp";

beforeEach(() => {
  // 失敗の確認でサーバーのログ（console.error）が出るので、テストの出力には出さない
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("loadTimeline", () => {
  test("ログイン中として読めたら、写真の URL を足したカード・続きの目印と、だれとして読んだかを返すこと", async () => {
    const filter: TimelineFilter = { categoryId: 4, shopKindId: null };
    const cursor = { eatenOn: "2026-11-27", id: 13 };
    searchTimeline.mockResolvedValue({
      data: {
        records: [cardWithoutPhoto, cardWithPhoto],
        nextCursor: { eatenOn: "2026-11-20", id: 2 },
      },
      isGuest: false,
      loginUserId: LOGIN_USER_ID,
    });
    getPhotoUrlsOrNull.mockResolvedValue([null, photoUrl]);

    const actual = await loadTimeline(filter, cursor);

    expect(actual).toEqual({
      status: "success",
      cards: [
        { ...cardWithoutPhoto, mainPhotoUrl: null },
        { ...cardWithPhoto, mainPhotoUrl: photoUrl },
      ],
      nextCursor: { eatenOn: "2026-11-20", id: 2 },
      isGuest: false,
      loginUserId: LOGIN_USER_ID,
    });
    expect(searchTimeline).toHaveBeenCalledWith(filter, cursor);
    // カードの順のまま、代表写真のパスを渡すこと（同じ番号どうしでカードと URL を組み合わせるため）
    expect(getPhotoUrlsOrNull).toHaveBeenCalledWith([
      null,
      "u2/records/a.webp",
    ]);
  });

  test("ゲストとして読んだら（ログインしていない・401 のあと読み直した）、ゲストとして読んだことと、だれでもない（null）を返すこと", async () => {
    searchTimeline.mockResolvedValue({
      data: { records: [cardWithPhoto], nextCursor: null },
      isGuest: true,
      loginUserId: null,
    });
    getPhotoUrlsOrNull.mockResolvedValue([photoUrl]);

    const actual = await loadTimeline(allFilter, null);

    expect(actual).toEqual({
      status: "success",
      cards: [{ ...cardWithPhoto, mainPhotoUrl: photoUrl }],
      nextCursor: null,
      isGuest: true,
      loginUserId: null,
    });
  });

  test("記録が 0 件のときは、空のカードで成功として返すこと", async () => {
    searchTimeline.mockResolvedValue({
      data: { records: [], nextCursor: null },
      isGuest: true,
      loginUserId: null,
    });
    getPhotoUrlsOrNull.mockResolvedValue([]);

    const actual = await loadTimeline(allFilter, null);

    expect(actual).toEqual({
      status: "success",
      cards: [],
      nextCursor: null,
      isGuest: true,
      loginUserId: null,
    });
  });

  test("API の失敗（500 など）のときは、0 件やゲストではなく失敗で返し、ログに残すこと", async () => {
    const error = new ApiError(500, "API の呼び出しに失敗しました（500）");
    searchTimeline.mockRejectedValue(error);

    const actual = await loadTimeline(allFilter, null);

    // 失敗をゲストの 0 件にすると、画面が「記録はまだありません」と出し、ヘッダーもゲストになってしまう
    expect(actual).toEqual({
      status: "failed",
      message: "タイムラインを読み込めませんでした。",
    });
    expect(console.error).toHaveBeenCalledWith(
      "タイムラインを読めませんでした。",
      error,
    );
  });

  test("通信の失敗のときも、失敗で返すこと", async () => {
    searchTimeline.mockRejectedValue(new TypeError("fetch failed"));

    const actual = await loadTimeline(allFilter, null);

    expect(actual).toEqual({
      status: "failed",
      message: "タイムラインを読み込めませんでした。",
    });
  });

  test("写真の URL を作れなかったときも、記録の一覧と同じく失敗で返すこと", async () => {
    searchTimeline.mockResolvedValue({
      data: { records: [cardWithPhoto], nextCursor: null },
      isGuest: false,
      loginUserId: LOGIN_USER_ID,
    });
    getPhotoUrlsOrNull.mockRejectedValue(new Error("Supabase に届かない"));

    const actual = await loadTimeline(allFilter, null);

    expect(actual).toEqual({
      status: "failed",
      message: "タイムラインを読み込めませんでした。",
    });
  });
});
