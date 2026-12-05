import Link from "next/link";
import type { ReactNode } from "react";
import { LogoutButton } from "@/components/logout-button";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type AppHeaderProps = {
  // ゲストか（ログインしていない、未登録、またはゲストとして読み直した）
  isGuest: boolean;
  // 今いる画面（入口のどちらを目立たせるか）。自分の記録は "records"、タイムラインは "timeline"
  // どちらでもない画面（記録の詳細など）は null。新しい画面で渡し忘れないよう、省略できない形にしている
  activePage: "records" | "timeline" | null;
};

// 画面のいちばん上の帯。プロトタイプのアプリバー
// 上の段：アプリ名と、右側のボタン（登録ずみの人には「記録する」「ログアウト」、ゲストには「ログイン・登録」）
// 下の段：画面の入口（自分の記録・タイムライン）。今いる画面に下線を引く
export function AppHeader({ isGuest, activePage }: AppHeaderProps) {
  return (
    <header className="border-b">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="font-heading text-lg font-bold">
          今日なに食べた？
        </Link>
        <div className="flex items-center gap-2">
          {isGuest ? (
            // ログインしていない人はログイン画面へ。Google ではログインずみで未登録の人は、proxy が / へ、/ が /signup へ移す
            <Button asChild>
              <Link href="/login">ログイン・登録</Link>
            </Button>
          ) : (
            <>
              <Button asChild>
                <Link href="/records/new">＋ 記録する</Link>
              </Button>
              <LogoutButton />
            </>
          )}
        </div>
      </div>
      {/* 画面の切りかえの入口。読み上げでは「画面の切りかえ」というナビゲーションとして、まとめて飛べる・読み飛ばせる */}
      {/* スマホの幅では上の段に入りきらないので、段を分ける。「記録する」は画面の切りかえではないので、ここには入れない */}
      <nav
        aria-label="画面の切りかえ"
        className="mx-auto flex w-full max-w-5xl gap-6 px-4"
      >
        {/* ゲストには自分の記録がないので、タイムラインだけを出す */}
        {!isGuest && (
          <HeaderNavLink url="/" isActive={activePage === "records"}>
            自分の記録
          </HeaderNavLink>
        )}
        <HeaderNavLink url="/timeline" isActive={activePage === "timeline"}>
          タイムライン
        </HeaderNavLink>
      </nav>
    </header>
  );
}

type HeaderNavLinkProps = {
  // 行き先
  url: string;
  // 今いる画面か（下線を引いて、太字にする）
  isActive: boolean;
  // リンクの文字（<HeaderNavLink>〜</HeaderNavLink> のあいだに書いたもの）
  children: ReactNode;
};

// 画面の入口のリンク 1 つ分
function HeaderNavLink({ url, isActive, children }: HeaderNavLinkProps) {
  return (
    <Link
      href={url}
      // 今いる画面のリンクに「現在のページ」の印を付ける（読み上げで伝わる）。ほかは属性ごと付けない
      aria-current={isActive ? "page" : undefined}
      // -mb-px：下へ 1px ずらして、ヘッダーの下の線に今の画面の下線を重ねる
      // ほかの画面の下線は透明にして、場所だけ取る（2 つのリンクの高さをそろえるため）
      className={cn(
        "-mb-px border-b-2 py-2 text-sm",
        isActive
          ? "border-primary font-bold text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}
