package com.nanitabeta.backend.domain;

import java.time.LocalDate;
import lombok.Builder;
import lombok.Getter;

/**
 * タイムラインを検索するときの条件（ログイン中の利用者・絞り込み・cursor・件数）です。
 * <p>
 * null の項目は、その条件を使いません（limit は必ず指定します）。
 */
@Getter
@Builder
public class TimelineQuery {

  /** ログイン中の利用者のID（この人の記録をタイムラインに出さないため。ゲストなら null で、全員の記録を出す） */
  private String loginUserId;

  /** 商品の分類ID */
  private Long categoryId;

  /** 店の業態ID */
  private Long shopKindId;

  /** cursor：前のページの最後の記録の食べた日（この記録より後ろを読む） */
  private LocalDate cursorEatenOn;

  /** cursor：前のページの最後の記録のID */
  private Long cursorId;

  /** 読む最大件数 */
  private int limit;
}
