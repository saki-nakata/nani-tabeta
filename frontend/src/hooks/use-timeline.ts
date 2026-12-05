import { useCallback, useRef, useState } from "react";
import { loadTimeline, type LoadTimelineResult } from "@/app/timeline/actions";
import type {
  RecordCardData,
  RecordListCursor,
  TimelineFilter,
} from "@/types/record";

// タイムラインの、読みこみの状態と読み方をまとめたフック
// 記録の一覧の useRecordList と同じ作りに、「読んだ人が変わったら、ページを読み込み直す」を足したもの
// initialResult：サーバーで読んだ最初の 1 回分（失敗なら、失敗を出すところから始める）
// initialLoginUserId：画面（ヘッダーと一覧）が、だれとして描かれたか（ゲストは null）
//   最初の読みこみが成功なら、その結果の loginUserId。失敗なら、ヘッダーを決めた me の ID（me がなければ null）
export function useTimeline(
  initialResult: LoadTimelineResult,
  initialLoginUserId: string | null,
) {
  const [cards, setCards] = useState<RecordCardData[]>(
    initialResult.status === "success" ? initialResult.cards : [],
  );
  const [nextCursor, setNextCursor] = useState<RecordListCursor | null>(
    initialResult.status === "success" ? initialResult.nextCursor : null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialResult.status === "failed" ? initialResult.message : null,
  );
  // 読みこみ中かどうか（同じ続きを 2 回読まないための印。画面には使わないので ref にする）
  const isLoadingRef = useRef(false);
  // 何回目の読みこみか。読みはじめるたびに 1 増やし、番号がちがう（古い）返事は捨てる
  const requestIdRef = useRef(0);

  // タイムラインを 1 回分読む。cursor が null なら最初から読み直し、あれば今のカードのうしろに足す
  const load = useCallback(
    async (filter: TimelineFilter, cursor: RecordListCursor | null) => {
      requestIdRef.current += 1;
      const requestId = requestIdRef.current;
      isLoadingRef.current = true;
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const result = await loadTimeline(filter, cursor);
        // 読んでいる間に、新しい読みこみ（絞り込みの変更）が始まっていたら、この返事は捨てる
        if (requestId !== requestIdRef.current) {
          return;
        }
        if (result.status === "success") {
          // 読んだ人が、画面を描いたときの人とちがう（ログアウト・期限切れ・別のアカウントでログイン など）
          // ちがう人の結果は足さずに捨て、続きも止めて、ページ全体を読み込み直す
          // （ヘッダーと「自分の記録を外すか」を、読み込み直した新しい人にそろえるため）
          if (result.loginUserId !== initialLoginUserId) {
            setNextCursor(null);
            window.location.reload();
            return;
          }
          setCards((loadedCards) =>
            cursor === null ? result.cards : [...loadedCards, ...result.cards],
          );
          setNextCursor(result.nextCursor);
        } else {
          // しおりは進めない（「もう一度読む」で、同じ所から読み直せるように）
          setErrorMessage(result.message);
        }
      } catch (error) {
        // サーバーに届かなかった（電波が切れた など）。古い読みこみの失敗は捨てる
        if (requestId !== requestIdRef.current) {
          return;
        }
        console.error("タイムラインを読めませんでした。", error);
        setErrorMessage("タイムラインを読み込めませんでした。");
      } finally {
        // 読み込み中を戻すのは、いちばん新しい読みこみだけ
        // （古い読みこみが戻すと、新しい読みこみの途中なのに、続きをもう 1 回読めてしまう）
        if (requestId === requestIdRef.current) {
          isLoadingRef.current = false;
          setIsLoading(false);
        }
      }
    },
    [initialLoginUserId],
  );

  // 絞り込みを変えたときに、カードとしおりを空にして、最初から読み直す
  const reload = useCallback(
    (filter: TimelineFilter) => {
      setCards([]);
      setNextCursor(null);
      load(filter, null);
    },
    [load],
  );

  // 続きを読む（続きがない・読みこみ中なら何もしない）
  const loadMore = useCallback(
    (filter: TimelineFilter) => {
      if (nextCursor === null || isLoadingRef.current) {
        return;
      }
      load(filter, nextCursor);
    },
    [load, nextCursor],
  );

  // 失敗した所から、もう一度読む（しおりは進めていないので、同じ所から読める）
  const retry = useCallback(
    (filter: TimelineFilter) => {
      load(filter, nextCursor);
    },
    [load, nextCursor],
  );

  return {
    cards,
    nextCursor,
    isLoading,
    errorMessage,
    reload,
    loadMore,
    retry,
  };
}
