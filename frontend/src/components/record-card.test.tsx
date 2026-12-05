import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import type { RecordCardData } from "@/types/record";
import { RecordCard } from "./record-card";

const card: RecordCardData = {
  id: 12,
  eatenOn: "2026-11-20",
  rating: 4,
  itemName: "からあげ棒",
  categoryId: 4,
  shopName: "セブンイレブン",
  mainPhotoPath: null,
  photoCount: 0,
  nickname: null,
  mainPhotoUrl: null,
};

// 今日は 2026-12-02
const TODAY = "2026-12-02";

afterEach(() => {
  cleanup();
});

describe("RecordCard", () => {
  test("ニックネームがある（タイムライン）ときは、記録した人として出すこと", () => {
    render(
      <RecordCard
        card={{ ...card, nickname: "みどり" }}
        categoryEmoji="🥩"
        today={TODAY}
      />,
    );

    // 画面には「みどり」、読み上げでは「記録した人：みどり」
    expect(screen.getByText("みどり")).toBeDefined();
    expect(screen.getByText("記録した人：").className).toContain("sr-only");
  });

  test("ニックネームが null（自分の記録の一覧）のときは、記録した人の行を出さないこと", () => {
    render(<RecordCard card={card} categoryEmoji="🥩" today={TODAY} />);

    expect(screen.queryByText("記録した人：")).toBeNull();
    // 店名・商品名は今までどおり出る
    expect(screen.getByText("セブンイレブン")).toBeDefined();
    expect(screen.getByText("からあげ棒")).toBeDefined();
  });

  test("押すと、記録の詳細へ移るリンクであること", () => {
    render(<RecordCard card={card} categoryEmoji="🥩" today={TODAY} />);

    expect(screen.getByRole("link").getAttribute("href")).toBe("/records/12");
  });

  describe("食べた日", () => {
    test.each([
      ["今年の記録は、月/日だけ", "2026-11-20", TODAY, "11/20"],
      ["月日の前の 0 は付けない", "2026-01-03", TODAY, "1/3"],
      ["去年より前の記録は、年/月/日", "2025-11-15", TODAY, "2025/11/15"],
      ["何年も前も、年を付ける", "2020-02-29", TODAY, "2020/2/29"],
      [
        "年が明けた日は、前の日（去年の 12/31）にも年を付ける",
        "2025-12-31",
        "2026-01-01",
        "2025/12/31",
      ],
    ])("%s（%s → %s 時点で %s）", (_, eatenOn, today, expected) => {
      render(
        <RecordCard
          card={{ ...card, eatenOn }}
          categoryEmoji="🥩"
          today={today}
        />,
      );

      const actual = screen.getByText(expected);

      expect(actual.tagName).toBe("TIME");
      // 機械が読む日付は、表示の形に関係なく、いつも年月日まで入れる
      expect(actual.getAttribute("datetime")).toBe(eatenOn);
    });
  });
});
