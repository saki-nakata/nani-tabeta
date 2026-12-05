"use server";

import { searchTimeline } from "@/lib/api/records";
import { getPhotoUrlsOrNull } from "@/lib/photos/url";
import type {
  RecordCardData,
  RecordListCursor,
  TimelineFilter,
} from "@/types/record";

// タイムラインを読んだ結果
// success：読めた（nextCursor が null なら、続きはない）
//   isGuest：ログインしていない人として読んだか
//   loginUserId：だれとして読んだか（ゲストなら null）。続きを読んだときに、最初とくらべて、閲覧者が変わっていないかを確かめる
// failed：読めなかった（0 件とも、ゲストとも別にして、画面で失敗とやり直しを出す）
export type LoadTimelineResult =
  | {
      status: "success";
      cards: RecordCardData[];
      nextCursor: RecordListCursor | null;
      isGuest: boolean;
      loginUserId: string | null;
    }
  | { status: "failed"; message: string };

// タイムラインを 1 回分読み、代表写真のパスを表示用の URL に変えて返す
// 最初の表示（page.tsx）と、続き・絞り込みの読み直し（画面の部品）の両方から呼ぶ
export async function loadTimeline(
  filter: TimelineFilter,
  cursor: RecordListCursor | null,
): Promise<LoadTimelineResult> {
  try {
    const result = await searchTimeline(filter, cursor);
    const photoUrls = await getPhotoUrlsOrNull(
      result.data.records.map((card) => card.mainPhotoPath),
    );
    const cards = result.data.records.map((card, index) => ({
      ...card,
      mainPhotoUrl: photoUrls[index],
    }));
    return {
      status: "success",
      cards,
      nextCursor: result.data.nextCursor,
      isGuest: result.isGuest,
      loginUserId: result.loginUserId,
    };
  } catch (error) {
    console.error("タイムラインを読めませんでした。", error);
    return {
      status: "failed",
      message: "タイムラインを読み込めませんでした。",
    };
  }
}
