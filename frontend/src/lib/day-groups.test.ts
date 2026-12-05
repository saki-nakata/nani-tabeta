import { describe, expect, test } from "vitest";
import type { RecordCardData } from "@/types/record";
import { formatDayLabel, groupByDay } from "./day-groups";

// 食べた日だけを変えた、テスト用のカード
function card(id: number, eatenOn: string): RecordCardData {
  return {
    id,
    eatenOn,
    rating: 4,
    itemName: "からあげ棒",
    categoryId: 4,
    shopName: "セブンイレブン",
    mainPhotoPath: null,
    photoCount: 0,
    nickname: "saki",
    mainPhotoUrl: null,
  };
}

describe("formatDayLabel", () => {
  // 今日は 2026-11-29（日曜日）
  test.each([
    ["今日", "2026-11-29", "今日"],
    ["昨日", "2026-11-28", "昨日"],
    ["今年の日は、月日と曜日", "2026-11-20", "11月20日(金)"],
    ["月日は 0 を付けない", "2026-01-03", "1月3日(土)"],
    ["去年より前は、年も付ける", "2025-12-31", "2025年12月31日(水)"],
    ["何年も前も、年を付ける", "2020-02-29", "2020年2月29日(土)"],
  ])("%s（%s → %s）", (_, eatenOn, expected) => {
    const actual = formatDayLabel(eatenOn, "2026-11-29");

    expect(actual).toBe(expected);
  });

  test("年の初めの日は、前の年の 12 月 31 日を「昨日」にすること", () => {
    expect(formatDayLabel("2025-12-31", "2026-01-01")).toBe("昨日");
    // 12 月 30 日は去年なので、年を付ける
    expect(formatDayLabel("2025-12-30", "2026-01-01")).toBe(
      "2025年12月30日(火)",
    );
  });

  test("月の初めの日は、前の月の最後の日を「昨日」にすること（うるう年の 2 月 29 日）", () => {
    expect(formatDayLabel("2028-02-29", "2028-03-01")).toBe("昨日");
  });
});

describe("groupByDay", () => {
  test("カードがなければ、空の一覧を返すこと", () => {
    expect(groupByDay([], "2026-11-29")).toEqual([]);
  });

  test("食べた日が変わる所で区切り、まとまりごとに見出しの文字を付けること", () => {
    const cards = [
      card(6, "2026-11-29"),
      card(5, "2026-11-29"),
      card(4, "2026-11-28"),
      card(3, "2026-11-25"),
      card(2, "2026-11-25"),
      card(1, "2025-12-31"),
    ];

    const actual = groupByDay(cards, "2026-11-29");

    expect(
      actual.map((group) => ({
        eatenOn: group.eatenOn,
        label: group.label,
        ids: group.cards.map((card) => card.id),
      })),
    ).toEqual([
      { eatenOn: "2026-11-29", label: "今日", ids: [6, 5] },
      { eatenOn: "2026-11-28", label: "昨日", ids: [4] },
      { eatenOn: "2026-11-25", label: "11月25日(水)", ids: [3, 2] },
      { eatenOn: "2025-12-31", label: "2025年12月31日(水)", ids: [1] },
    ]);
  });

  test("ページの境目で同じ日が続いても、つなげた全部のカードで区切るので、見出しは 1 回だけになること", () => {
    const firstPage = [card(9, "2026-11-26"), card(8, "2026-11-25")];
    const secondPage = [card(7, "2026-11-25"), card(6, "2026-11-24")];

    const actual = groupByDay([...firstPage, ...secondPage], "2026-11-29");

    expect(actual.map((group) => group.label)).toEqual([
      "11月26日(木)",
      "11月25日(水)",
      "11月24日(火)",
    ]);
    expect(actual[1].cards.map((card) => card.id)).toEqual([8, 7]);
  });
});
