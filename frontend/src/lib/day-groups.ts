import { dayBefore } from "@/lib/dates";
import type { RecordCardData } from "@/types/record";

// 同じ日に食べた記録のまとまり（日付の見出しの下に並べる）
export type DayGroup = {
  // 食べた日（"2026-11-20" の形。React の key にも使う）
  eatenOn: string;
  // 見出しの文字（今日・昨日・11月20日(木)・2025年12月31日(水)）
  label: string;
  cards: RecordCardData[];
};

// 曜日の文字（日曜日が 0）
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

// 食べた日を、見出しの文字にする。today は日本時間の今日（"2026-11-29" の形）
// 今日・昨日はそのまま、今年は「11月20日(木)」、去年より前は「2025年12月31日(水)」
export function formatDayLabel(eatenOn: string, today: string): string {
  if (eatenOn === today) {
    return "今日";
  }
  if (eatenOn === dayBefore(today)) {
    return "昨日";
  }
  const [year, month, day] = eatenOn.split("-").map(Number);
  // 曜日は、世界共通の時刻（UTC）の日付として求める（動かしているサーバーのタイムゾーンで、曜日がずれないように）
  const weekday =
    WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  const monthDay = `${month}月${day}日(${weekday})`;
  return eatenOn.slice(0, 4) === today.slice(0, 4)
    ? monthDay
    : `${year}年${monthDay}`;
}

// 記録を、食べた日が変わる所で区切る
// 読みこんだページの区切りとは関係なく、いつも全部の記録を先頭から見て分ける（同じ日の見出しが 2 回出ないように）
export function groupByDay(cards: RecordCardData[], today: string): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const card of cards) {
    const lastGroup = groups.at(-1);
    if (lastGroup && lastGroup.eatenOn === card.eatenOn) {
      lastGroup.cards.push(card);
    } else {
      groups.push({
        eatenOn: card.eatenOn,
        label: formatDayLabel(card.eatenOn, today),
        cards: [card],
      });
    }
  }
  return groups;
}
