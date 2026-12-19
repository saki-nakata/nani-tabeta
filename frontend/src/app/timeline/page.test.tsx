import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { LoadTimelineResult } from "@/app/timeline/actions";
import type { User } from "@/types/user";
import TimelinePage from "./page";

// タイムラインの画面（サーバーで作る部品）を、ログインの状態と一覧の読めかたごとに作って、
// ヘッダーと、中身に渡す initialLoginUserId を確かめる
const { connection, searchMe, loadTimeline } = vi.hoisted(() => ({
  connection: vi.fn(),
  searchMe: vi.fn(),
  loadTimeline: vi.fn(),
}));
// connection は、人が見にきたときにだけ使える（テストの中で本物を呼ぶとエラーになる）ので、偽物にする
vi.mock("next/server", () => ({ connection }));
vi.mock("@/lib/api/users", () => ({ searchMe }));
vi.mock("./actions", () => ({ loadTimeline }));
vi.mock("@/lib/api/masters", () => ({
  searchCategories: async () => [
    { id: 4, categoryName: "肉・揚げ物", categoryEmoji: "🥩" },
  ],
  searchShopKinds: async () => [
    { id: 2, shopKindName: "コンビニ", shopKindEmoji: "🏪" },
  ],
}));
vi.mock("@/components/logout-button", () => ({
  LogoutButton: () => <button type="button">ログアウト</button>,
}));
// 中身（TimelineHome）は別のテストで確かめているので、ここでは受け取ったものを文字で出す偽物にする
vi.mock("@/components/timeline-home", () => ({
  TimelineHome: (props: {
    initialLoginUserId: string | null;
    today: string;
    initialResult: LoadTimelineResult;
  }) => (
    <dl>
      <dt>initialLoginUserId</dt>
      <dd data-testid="initialLoginUserId">
        {props.initialLoginUserId ?? "null"}
      </dd>
      <dt>today</dt>
      <dd data-testid="today">{props.today}</dd>
      <dt>status</dt>
      <dd data-testid="status">{props.initialResult.status}</dd>
    </dl>
  ),
}));

const SAKI_ID = "20b622c8-dd31-46e8-8f1a-64009c7febe5";
const UNREGISTERED_ID = "11111111-2222-3333-4444-555555555555";

const saki: User = {
  id: SAKI_ID,
  nickname: "saki",
  bio: null,
  profilePhotoUrl: null,
  role: "user",
};

// 一覧が読めた（loginUserId は、一覧を読んだ人。ゲストとして読んだら null）
function success(loginUserId: string | null): LoadTimelineResult {
  return {
    status: "success",
    cards: [],
    nextCursor: null,
    isGuest: loginUserId === null,
    loginUserId,
  };
}

const failed: LoadTimelineResult = {
  status: "failed",
  message: "タイムラインを読み込めませんでした。",
};

// 画面を作って表示する（/timeline を開いたのと同じ）
async function renderPage() {
  render(await TimelinePage());
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.useRealTimers();
});

describe("TimelinePage", () => {
  // ビルドのときに読み始めると、Next.js の「先に作れない」の合図を loadTimeline が失敗として受け取り、
  // 「タイムラインを読めませんでした。」がビルドのログに出る
  test("人が見にくるまで（connection が終わるまで）、読み始めないこと", async () => {
    let startRequest = () => {};
    connection.mockReturnValue(
      new Promise<void>((resolve) => {
        startRequest = resolve;
      }),
    );
    searchMe.mockResolvedValue(saki);
    loadTimeline.mockResolvedValue(success(SAKI_ID));

    const page = TimelinePage();

    expect(connection).toHaveBeenCalledOnce();
    expect(searchMe).not.toHaveBeenCalled();
    expect(loadTimeline).not.toHaveBeenCalled();

    startRequest();
    await page;

    expect(loadTimeline).toHaveBeenCalledOnce();
  });

  test("見ている自分と、絞り込み「すべて」の先頭からの 1 回分を読むこと（ゲストも読めるように searchMe は allowGuest）", async () => {
    searchMe.mockResolvedValue(saki);
    loadTimeline.mockResolvedValue(success(SAKI_ID));

    await renderPage();

    expect(searchMe).toHaveBeenCalledWith({ allowGuest: true });
    expect(loadTimeline).toHaveBeenCalledWith(
      { categoryId: null, shopKindId: null },
      null,
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "タイムライン",
    );
  });

  test("ヘッダーの入口は「タイムライン」に現在のページの印を付けること", async () => {
    searchMe.mockResolvedValue(saki);
    loadTimeline.mockResolvedValue(success(SAKI_ID));

    await renderPage();

    expect(
      screen
        .getByRole("link", { name: "タイムライン" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen
        .getByRole("link", { name: "自分の記録" })
        .hasAttribute("aria-current"),
    ).toBe(false);
  });

  test("今日は日本時間の日付で渡すこと（世界標準時ではまだ前の日でも）", async () => {
    // 世界標準時 2026-12-04 16:30 ＝ 日本時間 2026-12-05 01:30
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-04T16:30:00Z"));
    searchMe.mockResolvedValue(saki);
    loadTimeline.mockResolvedValue(success(SAKI_ID));

    await renderPage();

    expect(screen.getByTestId("today").textContent).toBe("2026-12-05");
  });

  test.each([
    {
      name: "登録ずみの人が、ログインした人として読めた",
      me: saki,
      result: success(SAKI_ID),
      header: "member",
      expected: SAKI_ID,
    },
    {
      name: "ログインしていない人",
      me: null,
      result: success(null),
      header: "guest",
      expected: "null",
    },
    {
      name: "登録ずみだが、一覧はゲストとして読み直した（JWT の期限切れ）",
      me: saki,
      result: success(null),
      header: "guest",
      expected: "null",
    },
    {
      name: "未登録の人（me はないが、一覧は JWT を付けて読めた）",
      me: null,
      result: success(UNREGISTERED_ID),
      header: "guest",
      expected: UNREGISTERED_ID,
    },
    {
      name: "登録ずみの人で、一覧が読めなかった（ゲスト扱いにしない）",
      me: saki,
      result: failed,
      header: "member",
      expected: SAKI_ID,
    },
    {
      name: "ログインしていない人で、一覧が読めなかった",
      me: null,
      result: failed,
      header: "guest",
      expected: "null",
    },
  ])(
    "$name：ヘッダーは $header 向け、initialLoginUserId は $expected",
    async ({ me, result, header, expected }) => {
      searchMe.mockResolvedValue(me);
      loadTimeline.mockResolvedValue(result);

      await renderPage();

      if (header === "member") {
        expect(screen.getByRole("link", { name: "＋ 記録する" })).toBeDefined();
        expect(
          screen.queryByRole("link", { name: "ログイン・登録" }),
        ).toBeNull();
      } else {
        expect(
          screen.getByRole("link", { name: "ログイン・登録" }),
        ).toBeDefined();
        expect(screen.queryByRole("link", { name: "＋ 記録する" })).toBeNull();
      }
      expect(screen.getByTestId("initialLoginUserId").textContent).toBe(
        expected,
      );
      // 一覧の結果（成功・失敗）は、そのまま中身に渡す
      expect(screen.getByTestId("status").textContent).toBe(result.status);
    },
  );
});
