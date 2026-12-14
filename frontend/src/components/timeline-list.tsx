"use client";

import { ChevronDownIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { RecordGrid } from "@/components/record-grid";
import { Button } from "@/components/ui/button";
import { groupByDay } from "@/lib/day-groups";
import { cn } from "@/lib/utils";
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
  // 閉じている日（食べた日 "2026-12-02" の集まり。入っていない日は開いている）
  // 絞り込みを変えたら全部開くため、開閉の状態は絞り込みを持つ親（TimelineHome）が持つ
  closedDays: Set<string>;
  // 日付の見出しを押したとき（その日を開く・閉じる）
  onToggleDay: (eatenOn: string) => void;
  // 下の端の目印が画面に近づいたとき（続きを読む）
  onLoadMore: () => void;
  // 「もう一度読む」を押したとき
  onRetry: () => void;
};

// タイムラインの一覧。食べた日が変わる所に見出し（今日・昨日・11月20日(金)…）を入れ、下まで来たら続きを読む
// 見出しを押すと、その日のカードを閉じる・開く（見終わった日を閉じて、次の日へ進みやすくするため）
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
  closedDays,
  onToggleDay,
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

  // 見出しを押したとき。その日を開く・閉じるのを親に頼む
  // 見出しが上に貼りついた状態で閉じるときは、先にその日の先頭（見出し）まで戻してから閉じる
  // 閉じるとカードが消えて見出しだけになるので、閉じた見出しが画面のいちばん上、すぐ下に次の日が来る
  // （何もしないと、閉じた見出しが画面の上で切れたり、ブラウザが位置を合わせ直して前の日まで戻ったりする）
  function handleToggleDay(
    eatenOn: string,
    isOpen: boolean,
    button: HTMLButtonElement,
  ) {
    const section = button.closest("section");
    // 閉じる前に、その日のまとまりの先頭まで戻すか
    // 今から閉じる日の見出しが、上に貼りついているとき（その日のまとまりの上の端が、画面より上にある）だけ戻す
    const shouldScrollToDaySection =
      isOpen && section !== null && section.getBoundingClientRect().top < 0;
    if (shouldScrollToDaySection) {
      section.scrollIntoView({ block: "start" });
    }
    onToggleDay(eatenOn);
  }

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
        : dayGroups.map((group) => {
            // 開いているか（閉じている日に入っていなければ開いている。最初はどの日も開いている）
            // 食べた日で覚えるので、閉じた日に続きのカードが届いても閉じたまま
            const isOpen = !closedDays.has(group.eatenOn);
            // 見出しのボタンと、開け閉めするカードの並びを結ぶ ID
            const dayCardsId = `timeline-day-${group.eatenOn}`;
            return (
              <section key={group.eatenOn} className="flex flex-col gap-2">
                {/* 見出し（h2）は残し、中をボタンにする（見出しで飛ぶ読み上げの使い方を残すため） */}
                {/* aria-expanded で開いているかを、aria-controls でどこを開け閉めするかを読み上げに伝える */}
                {/* sticky：スクロールしても、その日のカードが画面にあるあいだは見出しが上に残る（次の日の見出しが来たら入れ替わる） */}
                {/* 下のカードが透けないように背景をぬり、写真より前に出す */}
                <h2 className="sticky top-0 z-10 bg-background">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={dayCardsId}
                    onClick={(event) =>
                      handleToggleDay(
                        group.eatenOn,
                        isOpen,
                        event.currentTarget,
                      )
                    }
                    className="flex w-full items-center gap-1 rounded-sm py-2 text-left text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {/* 開いているときは下向き、閉じているときは右向きの矢印（読み上げには aria-expanded で伝えるので隠す） */}
                    <ChevronDownIcon
                      aria-hidden="true"
                      className={cn(
                        "size-4 transition-transform motion-reduce:transition-none",
                        !isOpen && "-rotate-90",
                      )}
                    />
                    {group.label}
                  </button>
                </h2>
                {/* 閉じている日は hidden で隠す（画面にも読み上げにも出ず、Tab でカードへ移らない） */}
                {/* 消さずに隠すので、aria-controls の行き先がいつもあり、開け閉めで画像の要素を作り直さない（画像の通信を止める仕組みではない） */}
                {/* scroll-mt-12：キーボードで上のカードへ戻ったとき、ブラウザがカードを上に貼りついた見出しの下に隠さないよう、見出しの高さより少し多く空けて止める */}
                <div
                  id={dayCardsId}
                  hidden={!isOpen}
                  className="[&_a]:scroll-mt-12"
                >
                  <RecordGrid
                    cards={group.cards}
                    categories={categories}
                    today={today}
                  />
                </div>
              </section>
            );
          })}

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
