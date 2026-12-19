import { connection } from "next/server";
import { AppHeader } from "@/components/app-header";
import { TimelineHome } from "@/components/timeline-home";
import { searchCategories, searchShopKinds } from "@/lib/api/masters";
import { searchMe } from "@/lib/api/users";
import { ALL_TIMELINE_FILTER } from "@/lib/record-filter";
import { loadTimeline } from "./actions";

// タイムライン（/timeline）。ログインしていない人・未登録の人も見られる
// ログインしている人には自分以外の記録、ゲストには全員の記録を出す（どちらを出すかはバックエンドが JWT で決める）
export default async function TimelinePage() {
  // 人が見にきてから画面を作る（ビルドのときに先に作ろうとすると、読み込みの失敗としてログに出てしまう）
  await connection();

  // 今日の日付（日本時間、"2026-12-05" の形）。日付の見出しの「今日」「昨日」に使う
  // サーバーで 1 回だけ決めて渡す（部品の中で決めると、サーバーとブラウザで日付がずれることがある）
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
  }).format(new Date());

  // 見ている自分・最初の 1 回分・分類と業態の一覧を、同時に読む
  // me：登録ずみでログインしている自分。ログインしていない・未登録なら null
  // initialResult：絞り込み「すべて」の先頭から 1 回分。読めなくても画面全体はエラーにせず、一覧の所に失敗を出す
  const [me, initialResult, categories, shopKinds] = await Promise.all([
    searchMe({ allowGuest: true }),
    loadTimeline(ALL_TIMELINE_FILTER, null),
    searchCategories(),
    searchShopKinds(),
  ]);

  // ヘッダーをゲスト向け（ログイン・登録）にするか
  // 一覧が読めたら、一覧と同じ人にそろえる（ゲストとして読んだ一覧には自分の記録も入るので、ヘッダーもゲストにする）
  // 一覧が読めなかったら、me だけで決める（失敗をゲスト扱いにすると、ログイン中の人に「ログイン・登録」が出てしまう）
  const isGuest =
    initialResult.status === "success"
      ? me === null || initialResult.isGuest
      : me === null;
  // 画面がだれとして描かれたか（ゲストは null）。useTimeline が、続きを読んだ人と比べるのに使う
  // ヘッダーと同じく、一覧が読めたら一覧を読んだ人、読めなかったら me にそろえる
  const initialLoginUserId =
    initialResult.status === "success"
      ? initialResult.loginUserId
      : (me?.id ?? null);

  return (
    <>
      <AppHeader isGuest={isGuest} activePage="timeline" />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-2xl font-bold">タイムライン</h1>
          <p className="text-xs text-muted-foreground">食べた日が新しい順</p>
        </div>
        <TimelineHome
          initialResult={initialResult}
          initialLoginUserId={initialLoginUserId}
          today={today}
          categories={categories}
          shopKinds={shopKinds}
        />
      </main>
    </>
  );
}
