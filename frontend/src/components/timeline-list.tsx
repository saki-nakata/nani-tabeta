"use client";

import { useEffect, useRef } from "react";
import { RecordGrid } from "@/components/record-grid";
import { Button } from "@/components/ui/button";
import { groupByDay } from "@/lib/day-groups";
import type { Category } from "@/types/master";
import type { RecordCardData } from "@/types/record";

type TimelineListProps = {
  // タイムラインの記録（読んだ分ぜんぶ。食べた日の新しい順）
  cards: RecordCardData[];
  // 日本時間の今日（"2026-12-02" の形。ページで 1 回だけ決めたもの）
  // 「今日」「昨日」の見出しと、カードの日付に年を付けるか（今年以外だけ付ける）に使う
  today: string;
  // 続きがあるか
  hasMore: boolean;
  isLoading: boolean;
  // 読めなかったときの文（読めていれば null）
  errorMessage: string | null;
  // 何か絞り込んでいるか（絞り込み中は日付の見出しを出さない。0 件のときの文も分ける）
  isFiltered: boolean;
  // 分類の一覧（写真がない記録に、分類の絵文字を出すため）
  categories: Category[];
  // 下の端の目印が画面に近づいたとき（続きを読む）
  onLoadMore: () => void;
  // 「もう一度読む」を押したとき
  onRetry: () => void;
};

// タイムラインの一覧。食べた日が変わる所に見出し（今日・昨日・11月20日(金)…）を入れ、下まで来たら続きを読む
// 絞り込み中は見出しを入れず、カードを続けて並べる（見出しが多すぎて 1 枚ずつ区切られ、見づらくなるため）
// 記録の一覧の「これまでの記録」（RecordList）と同じ作りで、見出しが日ごとなのと、編集・削除を出さない所がちがう
export function TimelineList({
  cards,
  today,
  hasMore,
  isLoading,
  errorMessage,
  isFiltered,
  categories,
  onLoadMore,
  onRetry,
}: TimelineListProps) {
  // 一覧の下の端に置く、見えない目印。これが画面に入ったら続きを読む
  const scrollMarkerRef = useRef<HTMLDivElement>(null);

  // 目印が画面に近づいたら、続きを読む（続きがない・失敗しているときは見張らない）
  useEffect(() => {
    const scrollMarker = scrollMarkerRef.current;
    if (scrollMarker === null || !hasMore || errorMessage !== null) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: "0px 0px 300px 0px" },
    );
    observer.observe(scrollMarker);
    return () => observer.disconnect();
  }, [onLoadMore, hasMore, errorMessage]);

  // 読んだ分ぜんぶのカードから区切るので、ページの境目で同じ日が続いても、見出しは 1 回だけになる
  const dayGroups = groupByDay(cards, today);
  // 読み終わって 1 件もない（読み込み中・失敗は、0 件とは別に出す）
  // 絞り込み中は見出しのまとまりを使わないので、カードの数で決める
  const isEmpty =
    cards.length === 0 && !hasMore && !isLoading && errorMessage === null;

  return (
    <div className="flex flex-col gap-6">
      {isEmpty && (
        <p className="py-12 text-center text-sm text-muted-foreground">
          {isFiltered ? "この条件の記録はありません" : "記録はまだありません"}
        </p>
      )}

      {/* 絞り込み中：見出しなしで、読んだ分ぜんぶを 1 つに並べる（今年以外の記録は、カードの日付に年が付く） */}
      {/* 絞り込んでいない：食べた日ごとに見出しを入れる。key は食べた日（見出しの文字とちがい、日ごとに必ずちがう） */}
      {/* どちらも onDeleted を渡さないので、ほかの人の記録に「編集」「削除」は出ない */}
      {isFiltered
        ? cards.length > 0 && (
            <RecordGrid cards={cards} categories={categories} today={today} />
          )
        : dayGroups.map((group) => (
            <section key={group.eatenOn} className="flex flex-col gap-2">
              <h2 className="text-sm font-bold text-muted-foreground">
                {group.label}
              </h2>
              <RecordGrid
                cards={group.cards}
                categories={categories}
                today={today}
              />
            </section>
          ))}

      <div ref={scrollMarkerRef} />

      {/* 読み込み中を読み上げで知らせる場所。中身が変わる前からある必要があるので、いつも置いて文字だけ出し入れする */}
      {/* 空のときは画面から消す（空の行の分の余白ができないように。読み上げには残す） */}
      <p
        role="status"
        className="text-center text-sm text-muted-foreground empty:sr-only"
      >
        {isLoading && "読み込み中…"}
      </p>
      {errorMessage !== null && (
        <div className="flex flex-col items-center gap-2 py-4 text-sm">
          {/* 失敗は出たらすぐ読み上げる（ボタンまで読まないよう、文だけに付ける） */}
          <p role="alert" className="text-destructive">
            {errorMessage}
          </p>
          <Button variant="outline" onClick={onRetry}>
            もう一度読む
          </Button>
        </div>
      )}
    </div>
  );
}
