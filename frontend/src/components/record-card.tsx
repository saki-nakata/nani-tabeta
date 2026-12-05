"use client";

import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { RecordCardData } from "@/types/record";
import { TwemojiImage } from "@/components/twemoji-image";
import { UserRoundIcon } from "lucide-react";

type RecordCardProps = {
  card: RecordCardData;
  // 写真がない・読めないときに出す、分類の絵文字
  categoryEmoji: string;
  // 日本時間の今日（"2026-12-02" の形。page.tsx で 1 回だけ決めたもの）。食べた日が今年かを見分けるのに使う
  today: string;
};

// 記録の 1 マス。写真の上に店名・商品名・評価・食べた日を重ね、押すと記録の詳細へ移る
// 記録の一覧のほか、タイムライン・いいねした記録・検索の結果でも使う
export function RecordCard({ card, categoryEmoji, today }: RecordCardProps) {
  // 写真を読めなかった（消えた・通信の失敗など）ときは、写真がないときと同じく絵文字にする
  const [isPhotoError, setIsPhotoError] = useState(false);
  const photoUrl = isPhotoError ? null : card.mainPhotoUrl;
  // 食べた日を、今年なら "10/26"、去年より前なら "2025/10/26" にする（文字を分けて組み立てる。日付の計算はしない）
  // 年がないと、絞り込みで去年の記録が続いたときに、9/25 の次に 11/15 が来て順番がおかしく見えるため
  const [year, month, day] = card.eatenOn.split("-");
  // 今年か（"2026-12-02" の先頭 4 文字 "2026" と、食べた日の年を、文字のまま比べる）
  const isThisYear = year === today.slice(0, 4);

  return (
    <Link
      href={`/records/${card.id}`}
      className={cn(
        "relative block aspect-3/4 overflow-hidden rounded-lg",
        photoUrl ? "bg-muted" : "bg-secondary",
      )}
    >
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- 写真は置くときに WebP・長辺 1200px に縮めてあるので、Next.js の Image は使わない
        <img
          src={photoUrl}
          alt={`${card.itemName}の写真`}
          onError={() => setIsPhotoError(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="absolute inset-0 grid place-items-center text-4xl"
        >
          <TwemojiImage emoji={categoryEmoji} />
        </span>
      )}

      {/* 写真の上は、下の方を暗くして白い文字にする。写真がないマスは、薄い藍の地にふつうの文字 */}
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 px-2 pt-6 pb-2",
          photoUrl
            ? "bg-linear-to-t from-black/85 via-black/55 to-transparent text-white"
            : "text-foreground",
        )}
      >
        {/* 写真の枚数（2 枚以上のとき）。店名の 1 行上の右に出す（右上は、一覧の「編集」「削除」を重ねる場所なので空けておく） */}
        {card.photoCount >= 2 && (
          <p className="mb-1 flex justify-end">
            <span className="rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold text-white">
              <span aria-hidden="true">⧉ </span>
              {card.photoCount}
              <span className="sr-only">枚の写真</span>
            </span>
          </p>
        )}
        {/* 記録した人（タイムラインのときだけ。自分の記録の一覧はニックネームが null なので出さない） */}
        {card.nickname !== null && (
          <p
            className={cn(
              "flex items-center gap-1 truncate text-xs",
              photoUrl ? "text-white/80" : "text-muted-foreground",
            )}
          >
            <UserRoundIcon aria-hidden="true" className="size-3 shrink-0" />
            <span className="sr-only">記録した人：</span>
            <span className="truncate">{card.nickname}</span>
          </p>
        )}
        <p
          className={cn(
            "truncate text-xs",
            photoUrl ? "text-white/80" : "text-muted-foreground",
          )}
        >
          {card.shopName}
        </p>
        <p className="line-clamp-2 text-sm font-bold">{card.itemName}</p>
        <div
          className={cn(
            "mt-0.5 flex items-center justify-between text-xs",
            photoUrl ? "text-white/80" : "text-muted-foreground",
          )}
        >
          <span>
            <span aria-hidden="true">
              <span className="text-rating">{"★".repeat(card.rating)}</span>
              <span
                className={photoUrl ? "text-white/30" : "text-foreground/20"}
              >
                {"★".repeat(5 - card.rating)}
              </span>
            </span>
            <span className="sr-only">評価 {card.rating}（5段階）</span>
          </span>
          {/* dateTime には、表示の形に関係なく、いつも年月日まで入った日付を入れる（読み上げ・機械が読む用） */}
          <time dateTime={card.eatenOn}>
            {isThisYear
              ? `${Number(month)}/${Number(day)}`
              : `${year}/${Number(month)}/${Number(day)}`}
          </time>
        </div>
      </div>
    </Link>
  );
}
