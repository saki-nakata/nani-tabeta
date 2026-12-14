"use client";

import { useCallback, useState } from "react";
import type { LoadTimelineResult } from "@/app/timeline/actions";
import { CategoryShopKindFilters } from "@/components/record-filters";
import { TimelineList } from "@/components/timeline-list";
import { useTimeline } from "@/hooks/use-timeline";
import { ALL_TIMELINE_FILTER, isTimelineFiltered } from "@/lib/record-filter";
import type { Category, ShopKind } from "@/types/master";
import type { TimelineFilter } from "@/types/record";

type TimelineHomeProps = {
  // サーバーで読んだ、最初の 1 回分（失敗なら、一覧に失敗を出すところから始める）
  initialResult: LoadTimelineResult;
  // 画面（ヘッダーと一覧）が、だれとして描かれたか（ゲストは null）。読んだ人が変わったかを確かめるのに使う
  initialLoginUserId: string | null;
  // 日本時間の今日（"2026-12-02" の形。page.tsx で 1 回だけ決めたもの）
  today: string;
  // 分類・業態の一覧（絞り込みのボタンと、写真がない記録の絵文字に使う）
  categories: Category[];
  shopKinds: ShopKind[];
};

// タイムラインの画面（/timeline）の中身。絞り込みと、日ごとの開閉を持ち、上の絞り込みと下の一覧をつなぐ
// 読みこみは useTimeline に任せ、ここでは「いつ読むか」（絞り込みの変更・続き・やり直し）だけを決める

export function TimelineHome({
  initialResult,
  initialLoginUserId,
  today,
  categories,
  shopKinds,
}: TimelineHomeProps) {
  // 今選んでいる絞り込み（上の絞り込みのボタンと、下の一覧の続き・やり直しの両方で使うので、親のここで持つ）
  const [filter, setFilter] = useState(ALL_TIMELINE_FILTER);
  // 閉じている日（食べた日の集まり）。最初は空＝全部開いている
  // 保存はしないので、画面を読み直すと全部開いた状態に戻る
  const [closedDays, setClosedDays] = useState<Set<string>>(new Set());
  const timeline = useTimeline(initialResult, initialLoginUserId);
  // 続きを読む関数だけを取り出す（timeline は毎回新しい入れ物なので、下の useCallback の依存に入れると毎回作り直しになる）
  const loadMoreTimelinePages = timeline.loadMore;

  // 絞り込みを変えたら、新しい絞り込みで最初から読み直す（前の絞り込みの返事は、useTimeline が捨てる）
  // filter はまだ押す前の値なので、読み直しには newFilter を渡す
  // 閉じた日も空にして、全部開いた状態に戻す（絞り込み中から「すべて」に戻したときも、全部開いて見出しが出る）
  function changeFilter(newFilter: TimelineFilter) {
    setFilter(newFilter);
    setClosedDays(new Set());
    timeline.reload(newFilter);
  }

  // 日付の見出しを押したとき。閉じている日なら開き、開いている日なら閉じる
  // 中身を書きかえた Set を渡しても React は変わったと気づかないので、写しを作ってから入れ替える
  function toggleDay(eatenOn: string) {
    setClosedDays((oldClosedDays) => {
      const newClosedDays = new Set(oldClosedDays);
      if (newClosedDays.has(eatenOn)) {
        newClosedDays.delete(eatenOn);
      } else {
        newClosedDays.add(eatenOn);
      }
      return newClosedDays;
    });
  }

  // 一覧の無限スクロール用。一覧は絞り込みを知らないので、今の絞り込みを付けて頼む
  // 絞り込みか続きの目印が変わったときだけ作り直す（TimelineList は、これが変わるたびに見張りを作り直すため）
  const loadMore = useCallback(() => {
    loadMoreTimelinePages(filter);
  }, [loadMoreTimelinePages, filter]);

  return (
    <div className="flex flex-col gap-6">
      <CategoryShopKindFilters
        filter={filter}
        categories={categories}
        shopKinds={shopKinds}
        onChange={changeFilter}
      />
      <TimelineList
        cards={timeline.cards}
        today={today}
        hasMore={timeline.nextCursor !== null}
        isLoading={timeline.isLoading}
        errorMessage={timeline.errorMessage}
        isFiltered={isTimelineFiltered(filter)}
        categories={categories}
        closedDays={closedDays}
        onToggleDay={toggleDay}
        onLoadMore={loadMore}
        onRetry={() => timeline.retry(filter)}
      />
    </div>
  );
}
