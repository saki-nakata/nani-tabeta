import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { AppHeader } from "./app-header";

// ログアウトのボタンは Supabase とページの移動を使うので、ここでは「出ているか」だけがわかる偽物にする
vi.mock("@/components/logout-button", () => ({
  LogoutButton: () => <button type="button">ログアウト</button>,
}));

afterEach(() => {
  cleanup();
});

// 画面の切りかえの入口（ナビゲーション）
function navigation() {
  return within(screen.getByRole("navigation", { name: "画面の切りかえ" }));
}

describe("AppHeader", () => {
  test("アプリ名は、だれにでもトップ（/）へのリンクで出すこと", () => {
    render(<AppHeader isGuest={true} activePage="timeline" />);

    expect(
      screen
        .getByRole("link", { name: "今日なに食べた？" })
        .getAttribute("href"),
    ).toBe("/");
  });

  test("登録ずみの人には「＋ 記録する」と「ログアウト」を出し、「ログイン・登録」は出さないこと", () => {
    render(<AppHeader isGuest={false} activePage="records" />);

    expect(
      screen.getByRole("link", { name: "＋ 記録する" }).getAttribute("href"),
    ).toBe("/records/new");
    expect(screen.getByRole("button", { name: "ログアウト" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "ログイン・登録" })).toBeNull();
  });

  test("ゲストには「ログイン・登録」をログイン画面（/login）へのリンクで出し、「＋ 記録する」と「ログアウト」は出さないこと", () => {
    // / へのリンクだと、ログインしていない人は proxy で /timeline に戻されてしまう
    render(<AppHeader isGuest={true} activePage="timeline" />);

    expect(
      screen.getByRole("link", { name: "ログイン・登録" }).getAttribute("href"),
    ).toBe("/login");
    expect(screen.queryByRole("link", { name: "＋ 記録する" })).toBeNull();
    expect(screen.queryByRole("button", { name: "ログアウト" })).toBeNull();
  });

  describe("画面の切りかえの入口", () => {
    test("登録ずみの人には「自分の記録」（/）と「タイムライン」（/timeline）をこの順で出すこと", () => {
      render(<AppHeader isGuest={false} activePage="records" />);

      const links = navigation().getAllByRole("link");
      expect(
        links.map((link) => [link.textContent, link.getAttribute("href")]),
      ).toEqual([
        ["自分の記録", "/"],
        ["タイムライン", "/timeline"],
      ]);
    });

    test("ゲストには「タイムライン」だけを出すこと（自分の記録はないため）", () => {
      render(<AppHeader isGuest={true} activePage="timeline" />);

      const links = navigation().getAllByRole("link");
      expect(links.map((link) => link.textContent)).toEqual(["タイムライン"]);
    });

    test.each([
      { activePage: "records", expected: "自分の記録" },
      { activePage: "timeline", expected: "タイムライン" },
    ] as const)(
      "今いる画面が $activePage なら、「$expected」だけに現在のページの印（aria-current）を付けること",
      ({ activePage, expected }) => {
        render(<AppHeader isGuest={false} activePage={activePage} />);

        const currentLinks = navigation()
          .getAllByRole("link")
          .filter((link) => link.getAttribute("aria-current") === "page");
        expect(currentLinks.map((link) => link.textContent)).toEqual([
          expected,
        ]);
      },
    );

    test("どちらでもない画面（記録の詳細など）では、どちらにも印を付けないこと", () => {
      render(<AppHeader isGuest={false} activePage={null} />);

      for (const link of navigation().getAllByRole("link")) {
        expect(link.hasAttribute("aria-current")).toBe(false);
      }
    });

    test("「＋ 記録する」は、画面の切りかえの入口には入れないこと", () => {
      render(<AppHeader isGuest={false} activePage="records" />);

      expect(
        navigation().queryByRole("link", { name: "＋ 記録する" }),
      ).toBeNull();
    });
  });
});
