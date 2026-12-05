import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ApiError, apiFetch, publicApiFetch } from "./client";

// Supabase のサーバー用の窓口を、JWT を返す・JWT を確かめるだけの偽物に差し替える
const { getSession, getClaims } = vi.hoisted(() => ({
  getSession: vi.fn(),
  getClaims: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getSession, getClaims } }),
}));

// テストで使う、ログイン中の人の ID（確かめた JWT の持ち主＝sub）
const LOGIN_USER_ID = "20b622c8-dd31-46e8-8f1a-64009c7febe5";
// Cookie に入っている、確かめていない user の ID
// 名札に使っていないことを確かめるため、わざと sub とちがう値にする
const UNVERIFIED_USER_ID = "99999999-9999-9999-9999-999999999999";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubEnv("API_BASE_URL", "http://backend.test");
  vi.stubGlobal("fetch", fetchMock);
  getSession.mockResolvedValue({
    data: {
      session: { access_token: "test-token", user: { id: UNVERIFIED_USER_ID } },
    },
  });
  // ふだんは、JWT を確かめられた（期限内・本物）
  getClaims.mockResolvedValue({
    data: { claims: { sub: LOGIN_USER_ID } },
    error: null,
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("apiFetch", () => {
  test("JWT を Bearer で付け、結果を保存しない指定で Spring Boot を呼ぶこと", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: "u1" }));

    const actual = await apiFetch("/api/users", {
      method: "POST",
      body: { nickname: "Saki" },
    });

    expect(actual).toEqual({ id: "u1" });
    expect(fetchMock).toHaveBeenCalledWith("http://backend.test/api/users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-token",
      },
      body: '{"nickname":"Saki"}',
      cache: "no-store",
    });
  });

  test("ログインしていない場合は Spring Boot を呼ばずに 401 の ApiError を投げること", async () => {
    getSession.mockResolvedValue({ data: { session: null } });

    const actual = apiFetch("/api/users/me");

    await expect(actual).rejects.toEqual(
      new ApiError(401, "ログインしていません。"),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("エラーの場合はバックエンドのメッセージとステータスを持つ ApiError を投げること", async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { statusValue: 400, message: "ニックネームを入力してください。" },
        { status: 400 },
      ),
    );

    const actual = apiFetch("/api/users", { method: "POST", body: {} });

    await expect(actual).rejects.toMatchObject({
      status: 400,
      message: "ニックネームを入力してください。",
    });
  });

  test("エラーの本文が空の場合はステータスを含む決まった文の ApiError を投げること", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }));

    const actual = apiFetch("/api/users/me");

    await expect(actual).rejects.toMatchObject({
      status: 403,
      message: "API の呼び出しに失敗しました（403）",
    });
  });
});

describe("publicApiFetch", () => {
  // JWT を付けずに呼んだときの、fetch に渡す指定
  const withoutToken = { method: "GET", headers: {}, cache: "no-store" };
  // JWT を付けて呼んだときの、fetch に渡す指定
  const withToken = {
    method: "GET",
    headers: { Authorization: "Bearer test-token" },
    cache: "no-store",
  };
  const RECORD_URL = "http://backend.test/api/records/1";

  test("ログインしていない場合は、JWT を付けずに 1 回だけ呼び、ログインしていない人として読んだと返すこと", async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    fetchMock.mockResolvedValue(Response.json({ id: 1 }));

    const actual = await publicApiFetch("/api/records/1");

    // ゲストとして読んだので、だれとして読んだかは null
    expect(actual).toEqual({
      data: { id: 1 },
      isGuest: true,
      loginUserId: null,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(RECORD_URL, withoutToken);
    // 確かめる JWT がないので、確かめもしない
    expect(getClaims).not.toHaveBeenCalled();
  });

  test("ログインしている場合は、送る JWT を確かめてから付けて 1 回だけ呼び、確かめた持ち主（sub）として読んだと返すこと", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 1 }));

    const actual = await publicApiFetch("/api/records/1");

    // 名札は、確かめた JWT の sub。Cookie の user（確かめていない値）ではない
    expect(actual).toEqual({
      data: { id: 1 },
      isGuest: false,
      loginUserId: LOGIN_USER_ID,
    });
    // 確かめたのは、送るのと同じ JWT
    expect(getClaims).toHaveBeenCalledWith("test-token");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(RECORD_URL, withToken);
  });

  test("JWT を確かめられなかった（期限切れ・偽物）場合は、JWT を付けずに 1 回だけ呼び、ログインしていない人として読んだと返すこと", async () => {
    getClaims.mockResolvedValue({
      data: null,
      error: new Error("JWT has expired"),
    });
    fetchMock.mockResolvedValue(Response.json({ id: 1 }));

    const actual = await publicApiFetch("/api/records/1");

    expect(actual).toEqual({
      data: { id: 1 },
      isGuest: true,
      loginUserId: null,
    });
    // 確かめられない JWT は送らない（401 をもらってから読み直す 2 回目は要らない）
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(RECORD_URL, withoutToken);
  });

  test("JWT を確かめる処理そのものが、認証のエラー以外の例外で止まった場合は、ゲストとして読み直さず、そのまま失敗にすること", async () => {
    // getClaims は、認証のエラー（期限切れ・署名ちがいなど）だけを { data: null } にして返し、それ以外の例外は投げ直す
    // そのときは「ゲストとして見せてよい」とは言えないので、握りつぶさない（タイムラインなら「もう一度読む」が出る）
    getClaims.mockRejectedValue(new Error("unexpected"));

    await expect(publicApiFetch("/api/records/1")).rejects.toThrow(
      "unexpected",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("JWT を確かめられたのに 401 が返った場合（時刻のずれなど）は、JWT を外して 1 回だけ読み直し、ログインしていない人として読んだと返すこと", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ id: 1 }));

    const actual = await publicApiFetch("/api/records/1");

    // ゲストとして読んだので、だれとして読んだかは null
    expect(actual).toEqual({
      data: { id: 1 },
      isGuest: true,
      loginUserId: null,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(1, RECORD_URL, withToken);
    expect(fetchMock).toHaveBeenNthCalledWith(2, RECORD_URL, withoutToken);
  });

  test("読み直しも失敗した場合は、そのエラーで終わり、それ以上は読み直さないこと", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        Response.json(
          { message: "記録が見つかりません。id=1" },
          { status: 404 },
        ),
      );

    const actual = publicApiFetch("/api/records/1");

    await expect(actual).rejects.toEqual(
      new ApiError(404, "記録が見つかりません。id=1"),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("ログインしていない人として読んでも 401 が返った場合は、読み直さずに 401 のエラーで終わること", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }));

    const actual = publicApiFetch("/api/records/1");

    await expect(actual).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(2); // JWT あり 1 回 ＋ JWT なし 1 回
  });

  test.each([403, 404, 500])(
    "JWT を付けて %i が返った場合は、読み直さずにエラーにすること",
    async (status) => {
      fetchMock.mockResolvedValue(new Response(null, { status }));

      const actual = publicApiFetch("/api/records/1");

      await expect(actual).rejects.toMatchObject({ status });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  test("通信に失敗した場合は、読み直さずにそのエラーにすること", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    const actual = publicApiFetch("/api/records/1");

    await expect(actual).rejects.toThrow("fetch failed");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test.each([
    "/api/timeline",
    "/api/timeline?categoryId=4&cursorEatenOn=2026-11-20&cursorId=3",
  ])("タイムライン（%s）も、条件付きの形も呼べること", async (path) => {
    fetchMock.mockResolvedValue(
      Response.json({ records: [], nextCursor: null }),
    );

    const actual = await publicApiFetch(path);

    expect(actual.isGuest).toBe(false);
    expect(fetchMock).toHaveBeenCalledWith(
      `http://backend.test${path}`,
      withToken,
    );
  });

  test.each(["/api/areas", "/api/categories", "/api/shop-kinds"])(
    "マスタの API（%s）も呼べること",
    async (path) => {
      fetchMock.mockResolvedValue(Response.json([]));

      const actual = await publicApiFetch(path);

      expect(actual).toEqual({
        data: [],
        isGuest: false,
        loginUserId: LOGIN_USER_ID,
      });
    },
  );

  test.each([
    "/api/records",
    "/api/records/years",
    "/api/records/abc",
    "/api/records/1/photos",
    "/api/users/me",
    "/api/shops/suggestions",
    "/api/timelines",
    "/api/timeline/1",
  ])(
    "ログインしていなくても呼べる API でないパス（%s）は、API を呼ばずにエラーにすること",
    async (path) => {
      const actual = publicApiFetch(path);

      await expect(actual).rejects.toThrow(
        "ログインしていなくても呼べる API ではありません",
      );
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});
