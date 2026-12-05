package com.nanitabeta.backend.controller;

import static com.nanitabeta.backend.controller.TestUsers.USER_ID;
import static com.nanitabeta.backend.controller.TestUsers.registeredUser;
import static com.nanitabeta.backend.controller.TestUsers.unregisteredUser;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nanitabeta.backend.config.ClockConfig;
import com.nanitabeta.backend.config.SecurityConfig;
import com.nanitabeta.backend.config.UserAuthenticationConverter;
import com.nanitabeta.backend.data.FoodRecord;
import com.nanitabeta.backend.data.Item;
import com.nanitabeta.backend.data.Shop;
import com.nanitabeta.backend.domain.RecordDetail;
import com.nanitabeta.backend.domain.RecordListCard;
import com.nanitabeta.backend.domain.RecordListCursor;
import com.nanitabeta.backend.domain.RecordListPage;
import com.nanitabeta.backend.domain.RecordUpdateResult;
import com.nanitabeta.backend.exception.ForbiddenException;
import com.nanitabeta.backend.exception.InvalidPhotoPathException;
import com.nanitabeta.backend.exception.InvalidSearchConditionException;
import com.nanitabeta.backend.exception.InvalidShopException;
import com.nanitabeta.backend.exception.RecordVersionConflictException;
import com.nanitabeta.backend.exception.ResourceNotFoundException;
import com.nanitabeta.backend.service.RecordService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(RecordController.class)
@Import({SecurityConfig.class, ClockConfig.class})
class RecordControllerTest {

  private static final String PHOTO =
      USER_ID + "/records/0b3c9f2a-1234-4abc-9def-0123456789ab.webp";
  private static final String OLD_PHOTO =
      USER_ID + "/records/3a4b5c6d-9012-4cde-8f01-23456789abcd.webp";

  @Autowired
  private MockMvc mockMvc;

  @MockitoBean
  private RecordService service;

  @MockitoBean
  private UserAuthenticationConverter userAuthenticationConverter; // jwt() では使われない

  /**
   * 日本時間 2020-01-01 07:00（＝ UTC 2019-12-31 22:00）で止めた時計。
   * <p>
   * 本物の今日と離れた日付にして、入力チェックが本物の時計を使っていたら結果が変わるようにしている。
   */
  @TestBean
  private Clock clock;

  static Clock clock() {
    return Clock.fixed(Instant.parse("2019-12-31T22:00:00Z"), ClockConfig.ZONE);
  }

  /** 食べた日だけを変えた、登録の本文 */
  private static String requestBody(String eatenOn) {
    return """
        {"shopId": 2, "itemName": "からあげ棒", "categoryId": 4, "isSeasonal": false,
         "eatenOn": %s, "rating": 4, "review": "衣がサクサク", "customNote": null, "price": 220,
         "photoPaths": ["%s"]}
        """.formatted(eatenOn, PHOTO);
  }

  /** 編集のリクエスト（登録と同じ内容に、編集画面が読んだときの版 version を足したもの） */
  private static String updateRequestBody(String eatenOn) {
    return requestBody(eatenOn).replace("\"photoPaths\"", "\"version\": 3, \"photoPaths\"");
  }

  private static RecordDetail recordDetail(LocalDate eatenOn) {
    return new RecordDetail(new FoodRecord(1L, USER_ID, 6L, eatenOn, null, "衣がサクサク", 4, 220, 0),
        new Item(6L, 2L, "からあげ棒", 4L, false), new Shop(2L, "セブンイレブン", 20L, 1L, false),
        List.of(PHOTO), "Saki");
  }

  @Test
  void 記録の取得_記録の詳細がJSONで返ること() throws Exception {
    when(service.searchRecordDetail(1L)).thenReturn(recordDetail(LocalDate.of(2020, 1, 1)));

    mockMvc.perform(get("/api/records/1").with(registeredUser())).andExpect(status().isOk())
        .andExpect(content().json("""
            {"record": {"id": 1, "userId": "%s", "itemId": 6, "eatenOn": "2020-01-01",
                        "customNote": null, "review": "衣がサクサク", "rating": 4, "price": 220,
                        "version": 0},
             "item": {"id": 6, "shopId": 2, "itemName": "からあげ棒", "categoryId": 4,
                      "isSeasonal": false},
             "shop": {"id": 2, "shopName": "セブンイレブン", "areaId": 20, "shopKindId": 1,
                      "isClosed": false},
             "photoPaths": ["%s"], "nickname": "Saki"}
            """.formatted(USER_ID, PHOTO)));
  }

  @Test
  void 記録の取得_見つからない場合は404が返ること() throws Exception {
    when(service.searchRecordDetail(999L))
        .thenThrow(new ResourceNotFoundException("記録が見つかりません。id=999"));

    mockMvc.perform(get("/api/records/999").with(registeredUser())).andExpect(status().isNotFound())
        .andExpect(content().json("""
            {"statusValue": 404, "statusName": "NOT_FOUND", "message": "記録が見つかりません。id=999"}
            """));
  }

  @Test
  void 記録の取得_JWTが付いていなくても記録の詳細が返り途中で保存されないこと() throws Exception {
    // 記録の詳細は、ログインしていない人も見られる
    when(service.searchRecordDetail(1L)).thenReturn(recordDetail(LocalDate.of(2020, 1, 1)));

    mockMvc.perform(get("/api/records/1")).andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", containsString("no-store")))
        .andExpect(content().json("""
            {"record": {"id": 1, "userId": "%s"}, "item": {"itemName": "からあげ棒"},
             "shop": {"shopName": "セブンイレブン"}, "photoPaths": ["%s"], "nickname": "Saki"}
            """.formatted(USER_ID, PHOTO)));
  }

  @Test
  void 記録の取得_ユーザーとして登録されていなくても記録の詳細が返ること() throws Exception {
    when(service.searchRecordDetail(1L)).thenReturn(recordDetail(LocalDate.of(2020, 1, 1)));

    mockMvc.perform(get("/api/records/1").with(unregisteredUser())).andExpect(status().isOk());

    verify(service).searchRecordDetail(1L);
  }

  @Test
  void 記録の取得_JWTが付いていなくても見つからない場合は404が返ること() throws Exception {
    when(service.searchRecordDetail(999L))
        .thenThrow(new ResourceNotFoundException("記録が見つかりません。id=999"));

    mockMvc.perform(get("/api/records/999")).andExpect(status().isNotFound());
  }

  @Test
  void 記録の取得_IDが数字でないパスはログインなしで呼べる対象に入らず401が返ること() throws Exception {
    // 「/api/records/{数字}」だけをログインなしで呼べるようにしているので、ほかの文字は対象外
    mockMvc.perform(get("/api/records/abc")).andExpect(status().isUnauthorized());
  }

  @Test
  void 記録の登録_JWTのsubを記録者として登録し201が返ること() throws Exception {
    LocalDate eatenOn = LocalDate.of(2020, 1, 1);
    when(service.registerRecord(any(), any(), any())).thenReturn(recordDetail(eatenOn));
    FoodRecord expectedRecord =
        new FoodRecord(null, USER_ID, null, eatenOn, null, "衣がサクサク", 4, 220, null);
    Item expectedItem = new Item(null, 2L, "からあげ棒", 4L, false);

    mockMvc
        .perform(post("/api/records").with(registeredUser()).contentType(MediaType.APPLICATION_JSON)
            .content(requestBody("\"2020-01-01\"")))
        .andExpect(status().isCreated()).andExpect(content().json("""
            {"record": {"id": 1, "userId": "%s", "eatenOn": "2020-01-01"}, "nickname": "Saki"}
            """.formatted(USER_ID)));

    verify(service).registerRecord(expectedRecord, expectedItem, List.of(PHOTO));
  }

  @Test
  void 記録の登録_日本時間の今日なら登録できること() throws Exception {
    // 時計は日本時間 1/1 07:00。UTC ではまだ 12/31 なので、UTC で判定すると 1/1 は「未来」になる
    when(service.registerRecord(any(), any(), any()))
        .thenReturn(recordDetail(LocalDate.of(2020, 1, 1)));

    mockMvc.perform(post("/api/records").with(registeredUser())
        .contentType(MediaType.APPLICATION_JSON).content(requestBody("\"2020-01-01\"")))
        .andExpect(status().isCreated());
  }

  @Test
  void 記録の登録_昨日の日付なら登録できること() throws Exception {
    when(service.registerRecord(any(), any(), any()))
        .thenReturn(recordDetail(LocalDate.of(2019, 12, 31)));

    mockMvc.perform(post("/api/records").with(registeredUser())
        .contentType(MediaType.APPLICATION_JSON).content(requestBody("\"2019-12-31\"")))
        .andExpect(status().isCreated());
  }

  @Test
  void 記録の登録_明日の日付の場合は400が返ること() throws Exception {
    mockMvc
        .perform(post("/api/records").with(registeredUser()).contentType(MediaType.APPLICATION_JSON)
            .content(requestBody("\"2020-01-02\"")))
        .andExpect(status().isBadRequest()).andExpect(content().json("""
            {"statusValue": 400, "statusName": "BAD_REQUEST",
             "message": "食べた日に未来の日付は指定できません。"}
            """));

    verify(service, never()).registerRecord(any(), any(), any());
  }

  @Test
  void 記録の登録_食べた日が未入力の場合は400が返ること() throws Exception {
    mockMvc
        .perform(post("/api/records").with(registeredUser()).contentType(MediaType.APPLICATION_JSON)
            .content(requestBody("null")))
        .andExpect(status().isBadRequest()).andExpect(content().json("""
            {"statusValue": 400, "statusName": "BAD_REQUEST", "message": "食べた日を入力してください。"}
            """));

    verify(service, never()).registerRecord(any(), any(), any());
  }

  @Test
  void 記録の登録_評価が5を超える場合は400が返ること() throws Exception {
    String body = requestBody("\"2020-01-01\"").replace("\"rating\": 4", "\"rating\": 6");

    mockMvc.perform(post("/api/records").with(registeredUser())
        .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest())
        .andExpect(content().json("""
            {"statusValue": 400, "statusName": "BAD_REQUEST", "message": "評価は1〜5で選択してください。"}
            """));

    verify(service, never()).registerRecord(any(), any(), any());
  }

  @Test
  void 記録の登録_写真が6枚以上の場合は400が返ること() throws Exception {
    String sixPhotos = String.join("\", \"", List.of(PHOTO, PHOTO, PHOTO, PHOTO, PHOTO, PHOTO));
    String body = requestBody("\"2020-01-01\"").replace(PHOTO, sixPhotos);

    mockMvc.perform(post("/api/records").with(registeredUser())
        .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest())
        .andExpect(content().json("""
            {"statusValue": 400, "statusName": "BAD_REQUEST", "message": "写真は5枚まで登録できます。"}
            """));

    verify(service, never()).registerRecord(any(), any(), any());
  }

  @Test
  void 記録の登録_店が存在しない場合は400が返ること() throws Exception {
    when(service.registerRecord(any(), any(), any()))
        .thenThrow(new InvalidShopException("指定された店が存在しません。shopId=2"));

    mockMvc
        .perform(post("/api/records").with(registeredUser()).contentType(MediaType.APPLICATION_JSON)
            .content(requestBody("\"2020-01-01\"")))
        .andExpect(status().isBadRequest()).andExpect(content().json("""
            {"statusValue": 400, "statusName": "BAD_REQUEST",
             "message": "指定された店が存在しません。shopId=2"}
            """));
  }

  @Test
  void 記録の登録_写真のパスが正しくない場合は400が返ること() throws Exception {
    when(service.registerRecord(any(), any(), any()))
        .thenThrow(new InvalidPhotoPathException("同じ写真が重複しています。"));

    mockMvc
        .perform(post("/api/records").with(registeredUser()).contentType(MediaType.APPLICATION_JSON)
            .content(requestBody("\"2020-01-01\"")))
        .andExpect(status().isBadRequest()).andExpect(content().json("""
            {"statusValue": 400, "statusName": "BAD_REQUEST", "message": "同じ写真が重複しています。"}
            """));
  }

  @Test
  void 記録の編集_JWTのsubを操作する人として編集し200が返ること() throws Exception {
    LocalDate eatenOn = LocalDate.of(2020, 1, 1);
    when(service.updateRecord(any(), any(), any(), any()))
        .thenReturn(new RecordUpdateResult(recordDetail(eatenOn), List.of(OLD_PHOTO)));
    // 本文の version（3）が、編集する記録の版として Service に渡ること
    FoodRecord expectedRecord =
        new FoodRecord(null, USER_ID, null, eatenOn, null, "衣がサクサク", 4, 220, 3);
    Item expectedItem = new Item(null, 2L, "からあげ棒", 4L, false);

    mockMvc
        .perform(put("/api/records/1").with(registeredUser())
            .contentType(MediaType.APPLICATION_JSON).content(updateRequestBody("\"2020-01-01\"")))
        .andExpect(status().isOk()).andExpect(content().json("""
            {"recordDetail": {"record": {"id": 1, "userId": "%s", "eatenOn": "2020-01-01",
                                         "version": 0},
                              "nickname": "Saki"},
             "removedPhotoPaths": ["%s"]}
            """.formatted(USER_ID, OLD_PHOTO)));

    verify(service).updateRecord(1L, expectedRecord, expectedItem, List.of(PHOTO));
  }

  @Test
  void 記録の編集_明日の日付の場合は400が返ること() throws Exception {
    // 登録と同じリクエストを使うので、編集でも未来の日付は断られる
    mockMvc
        .perform(put("/api/records/1").with(registeredUser())
            .contentType(MediaType.APPLICATION_JSON).content(updateRequestBody("\"2020-01-02\"")))
        .andExpect(status().isBadRequest()).andExpect(content().json("""
            {"statusValue": 400, "statusName": "BAD_REQUEST",
             "message": "食べた日に未来の日付は指定できません。"}
            """));

    verify(service, never()).updateRecord(any(), any(), any(), any());
  }

  @Test
  void 記録の編集_他人の記録の場合は403が返ること() throws Exception {
    when(service.updateRecord(any(), any(), any(), any()))
        .thenThrow(new ForbiddenException("この記録を変更する権限がありません。id=3"));

    mockMvc
        .perform(put("/api/records/3").with(registeredUser())
            .contentType(MediaType.APPLICATION_JSON).content(updateRequestBody("\"2020-01-01\"")))
        .andExpect(status().isForbidden()).andExpect(content().json("""
            {"statusValue": 403, "statusName": "FORBIDDEN",
             "message": "この記録を変更する権限がありません。id=3"}
            """));
  }

  @Test
  void 記録の編集_記録が見つからない場合は404が返ること() throws Exception {
    when(service.updateRecord(any(), any(), any(), any()))
        .thenThrow(new ResourceNotFoundException("記録が見つかりません。id=999"));

    mockMvc
        .perform(put("/api/records/999").with(registeredUser())
            .contentType(MediaType.APPLICATION_JSON).content(updateRequestBody("\"2020-01-01\"")))
        .andExpect(status().isNotFound());
  }

  @Test
  void 記録の編集_版を送らない場合は400が返ること() throws Exception {
    // 登録と同じ本文（version なし）を編集に送ると、断られる
    mockMvc
        .perform(put("/api/records/1").with(registeredUser())
            .contentType(MediaType.APPLICATION_JSON).content(requestBody("\"2020-01-01\"")))
        .andExpect(status().isBadRequest()).andExpect(content().json("""
            {"statusValue": 400, "statusName": "BAD_REQUEST", "message": "記録の版を指定してください。"}
            """));

    verify(service, never()).updateRecord(any(), any(), any(), any());
  }

  @Test
  void 記録の編集_ほかの画面で先に保存されていた場合は409が返ること() throws Exception {
    when(service.updateRecord(any(), any(), any(), any())).thenThrow(
        new RecordVersionConflictException("ほかの画面で先に保存されています。\n詳細画面を開き直してから、もう一度編集してください。"));

    mockMvc
        .perform(put("/api/records/1").with(registeredUser())
            .contentType(MediaType.APPLICATION_JSON).content(updateRequestBody("\"2020-01-01\"")))
        .andExpect(status().isConflict()).andExpect(content().json("""
            {"statusValue": 409, "statusName": "CONFLICT",
             "message": "ほかの画面で先に保存されています。\\n詳細画面を開き直してから、もう一度編集してください。"}
            """));
  }

  @Test
  void 記録の削除_削除した写真のパスが返ること() throws Exception {
    when(service.deleteRecord(1L, USER_ID)).thenReturn(List.of(PHOTO));

    mockMvc.perform(delete("/api/records/1").with(registeredUser())).andExpect(status().isOk())
        .andExpect(content().json("""
            {"deletedPhotoPaths": ["%s"]}
            """.formatted(PHOTO)));

    verify(service).deleteRecord(1L, USER_ID); // JWT の sub で削除すること
  }

  @Test
  void 記録の削除_他人の記録の場合は403が返ること() throws Exception {
    when(service.deleteRecord(3L, USER_ID))
        .thenThrow(new ForbiddenException("この記録を変更する権限がありません。id=3"));

    mockMvc.perform(delete("/api/records/3").with(registeredUser()))
        .andExpect(status().isForbidden()).andExpect(content().json("""
            {"statusValue": 403, "statusName": "FORBIDDEN",
             "message": "この記録を変更する権限がありません。id=3"}
            """));
  }

  @Test
  void 記録の削除_記録が見つからない場合は404が返ること() throws Exception {
    when(service.deleteRecord(999L, USER_ID))
        .thenThrow(new ResourceNotFoundException("記録が見つかりません。id=999"));

    mockMvc.perform(delete("/api/records/999").with(registeredUser()))
        .andExpect(status().isNotFound());
  }

  @Test
  void 記録の一覧_省略した条件はnullで件数は20としてJWTのsubで検索しJSONが返ること() throws Exception {
    RecordListCard card = new RecordListCard(12L, LocalDate.of(2026, 10, 24), 4, "からあげ棒", 4L,
        "セブンイレブン", PHOTO, 2, null);
    when(service.searchRecordList(USER_ID, null, null, null, null, null, null, null, 20))
        .thenReturn(new RecordListPage(List.of(card),
            new RecordListCursor(LocalDate.of(2026, 10, 24), 12L)));

    mockMvc.perform(get("/api/records").with(registeredUser())).andExpect(status().isOk())
        .andExpect(content().json("""
            {"records": [{"id": 12, "eatenOn": "2026-10-24", "rating": 4, "itemName": "からあげ棒",
                          "categoryId": 4, "shopName": "セブンイレブン", "mainPhotoPath": "%s",
                          "photoCount": 2}],
             "nextCursor": {"eatenOn": "2026-10-24", "id": 12}}
            """.formatted(PHOTO)));
  }

  @Test
  void タイムライン_JWTが付いていなくても取得でき記録した人のニックネームが入りゲストとして検索すること() throws Exception {
    RecordListCard card = new RecordListCard(12L, LocalDate.of(2026, 10, 24), 4, "からあげ棒", 4L,
        "セブンイレブン", PHOTO, 2, "みどり");
    when(service.searchTimeline(null, null, null, null, null, 20)).thenReturn(
        new RecordListPage(List.of(card), new RecordListCursor(LocalDate.of(2026, 10, 24), 12L)));

    mockMvc.perform(get("/api/timeline")).andExpect(status().isOk())
        .andExpect(header().string("Cache-Control", containsString("no-store")))
        .andExpect(content().json("""
            {"records": [{"id": 12, "eatenOn": "2026-10-24", "itemName": "からあげ棒",
                          "shopName": "セブンイレブン", "nickname": "みどり"}],
             "nextCursor": {"eatenOn": "2026-10-24", "id": 12}}
            """));

    // ログインしていないので、外す人はいない（null）
    verify(service).searchTimeline(null, null, null, null, null, 20);
  }

  @Test
  void タイムライン_ログイン中はJWTのsubを外す人として渡すこと() throws Exception {
    when(service.searchTimeline(USER_ID, null, null, null, null, 20))
        .thenReturn(new RecordListPage(List.of(), null));

    mockMvc.perform(get("/api/timeline").with(registeredUser())).andExpect(status().isOk());

    verify(service).searchTimeline(USER_ID, null, null, null, null, 20);
  }

  @Test
  void タイムライン_ユーザーとして登録されていなくても取得できること() throws Exception {
    when(service.searchTimeline(any(), any(), any(), any(), any(), anyInt()))
        .thenReturn(new RecordListPage(List.of(), null));

    mockMvc.perform(get("/api/timeline").with(unregisteredUser())).andExpect(status().isOk());
  }

  @Test
  void タイムライン_絞り込みとcursorと件数をパラメータから受け取ること() throws Exception {
    when(service.searchTimeline(null, 2L, 1L, LocalDate.of(2026, 10, 20), 9L, 10))
        .thenReturn(new RecordListPage(List.of(), null));

    mockMvc
        .perform(get("/api/timeline").param("categoryId", "2").param("shopKindId", "1")
            .param("cursorEatenOn", "2026-10-20").param("cursorId", "9").param("limit", "10"))
        .andExpect(status().isOk()).andExpect(content().json("""
            {"records": [], "nextCursor": null}
            """));
  }

  @Test
  void タイムライン_条件の値が正しくない場合は400とServiceのメッセージが返ること() throws Exception {
    when(service.searchTimeline(any(), any(), any(), any(), any(), anyInt()))
        .thenThrow(new InvalidSearchConditionException("件数は1〜100で指定してください。"));

    mockMvc.perform(get("/api/timeline").param("limit", "101")).andExpect(status().isBadRequest())
        .andExpect(content().json("""
            {"statusValue": 400, "message": "件数は1〜100で指定してください。"}
            """));
  }

  @Test
  void タイムライン_POSTはJWTが付いていなければ401が返ること() throws Exception {
    // ログインなしで呼べるのは GET だけ
    mockMvc.perform(post("/api/timeline")).andExpect(status().isUnauthorized());
  }

  @Test
  void 記録の一覧_絞り込みとcursorと件数をパラメータから受け取ること() throws Exception {
    when(service.searchRecordList(USER_ID, 2L, 1L, 2026, null, null, LocalDate.of(2026, 10, 20), 9L,
        10)).thenReturn(new RecordListPage(List.of(), null));

    mockMvc
        .perform(get("/api/records").param("categoryId", "2").param("shopKindId", "1")
            .param("year", "2026").param("cursorEatenOn", "2026-10-20").param("cursorId", "9")
            .param("limit", "10").with(registeredUser()))
        .andExpect(status().isOk()).andExpect(content().json("""
            {"records": [], "nextCursor": null}
            """));
  }

  @Test
  void 記録の一覧_空の件数は20として検索すること() throws Exception {
    when(service.searchRecordList(USER_ID, null, null, null, null, null, null, null, 20))
        .thenReturn(new RecordListPage(List.of(), null));

    mockMvc.perform(get("/api/records").param("limit", "").with(registeredUser()))
        .andExpect(status().isOk());

    verify(service).searchRecordList(USER_ID, null, null, null, null, null, null, null, 20);
  }

  @Test
  void 記録の一覧_空の絞り込みとcursorは指定なしとして渡すこと() throws Exception {
    when(service.searchRecordList(USER_ID, null, null, null, null, null, null, null, 20))
        .thenReturn(new RecordListPage(List.of(), null));

    mockMvc
        .perform(
            get("/api/records").param("categoryId", "").param("shopKindId", "").param("year", "")
                .param("cursorEatenOn", "").param("cursorId", "").with(registeredUser()))
        .andExpect(status().isOk());

    verify(service).searchRecordList(USER_ID, null, null, null, null, null, null, null, 20); // 最初のページとして検索する
  }

  @Test
  void 記録の一覧_cursorの記録IDだけが空の場合は食べた日だけを渡すこと() throws Exception {
    // Service が「cursor の片方だけ」として 400 にする（Service のテストで確かめている）
    when(service.searchRecordList(USER_ID, null, null, null, null, null, LocalDate.of(2026, 10, 20),
        null, 20)).thenThrow(
            new InvalidSearchConditionException("cursorEatenOn と cursorId は、両方指定するか、両方省略してください。"));

    mockMvc.perform(get("/api/records").param("cursorEatenOn", "2026-10-20").param("cursorId", "")
        .with(registeredUser())).andExpect(status().isBadRequest());
  }

  @Test
  void 記録の一覧_分類IDが数値でない場合は400が返ること() throws Exception {
    mockMvc.perform(get("/api/records").param("categoryId", "abc").with(registeredUser()))
        .andExpect(status().isBadRequest()).andExpect(content().json("""
            {"statusValue": 400, "statusName": "BAD_REQUEST",
             "message": "リクエストのパラメータが正しくありません。"}
            """));

    verify(service, never()).searchRecordList(any(), any(), any(), any(), any(), any(), any(),
        any(), anyInt());
  }

  @Test
  void 記録の一覧_cursorの食べた日が存在しない日付の場合は400が返ること() throws Exception {
    mockMvc.perform(get("/api/records").param("cursorEatenOn", "2026-13-01").param("cursorId", "9")
        .with(registeredUser())).andExpect(status().isBadRequest());

    verify(service, never()).searchRecordList(any(), any(), any(), any(), any(), any(), any(),
        any(), anyInt());
  }

  @Test
  void 記録の一覧_cursorの食べた日が年月日のハイフン区切りでない場合は400が返ること() throws Exception {
    mockMvc.perform(get("/api/records").param("cursorEatenOn", "2026/10/20").param("cursorId", "9")
        .with(registeredUser())).andExpect(status().isBadRequest());

    verify(service, never()).searchRecordList(any(), any(), any(), any(), any(), any(), any(),
        any(), anyInt());
  }

  @Test
  void 記録の一覧_条件の値が範囲の外の場合は400とServiceのメッセージが返ること() throws Exception {
    when(service.searchRecordList(USER_ID, null, null, null, null, null, null, null, 101))
        .thenThrow(new InvalidSearchConditionException("件数は1〜100で指定してください。"));

    mockMvc.perform(get("/api/records").param("limit", "101").with(registeredUser()))
        .andExpect(status().isBadRequest()).andExpect(content().json("""
            {"statusValue": 400, "statusName": "BAD_REQUEST", "message": "件数は1〜100で指定してください。"}
            """));
  }

  @Test
  void 記録の一覧_JWTが付いていない場合は401が返ること() throws Exception {
    mockMvc.perform(get("/api/records")).andExpect(status().isUnauthorized());
  }

  // ここから、記録の詳細をログインなしで見られるようにしたあとも、ほかの API は今までどおり守られていることの確認

  @Test
  void 記録の登録_JWTが付いていない場合は401が返ること() throws Exception {
    mockMvc.perform(post("/api/records").contentType(MediaType.APPLICATION_JSON)
        .content(requestBody("\"2020-01-01\""))).andExpect(status().isUnauthorized());

    verify(service, never()).registerRecord(any(), any(), any());
  }

  @Test
  void 記録の編集_JWTが付いていない場合は401が返ること() throws Exception {
    // 詳細と同じ /api/records/{数字} でも、GET 以外はログインなしで呼べる対象に入らない
    mockMvc.perform(put("/api/records/1").contentType(MediaType.APPLICATION_JSON)
        .content(updateRequestBody("\"2020-01-01\""))).andExpect(status().isUnauthorized());

    verify(service, never()).updateRecord(any(), any(), any(), any());
  }

  @Test
  void 記録の削除_JWTが付いていない場合は401が返ること() throws Exception {
    mockMvc.perform(delete("/api/records/1")).andExpect(status().isUnauthorized());

    verify(service, never()).deleteRecord(any(), any());
  }

  @Test
  void 記録の編集_ユーザーとして登録されていない場合は403が返ること() throws Exception {
    mockMvc
        .perform(put("/api/records/1").with(unregisteredUser())
            .contentType(MediaType.APPLICATION_JSON).content(updateRequestBody("\"2020-01-01\"")))
        .andExpect(status().isForbidden());

    verify(service, never()).updateRecord(any(), any(), any(), any());
  }

  @Test
  void 記録の一覧_ユーザーとして登録されていない場合は403が返ること() throws Exception {
    mockMvc.perform(get("/api/records").with(unregisteredUser())).andExpect(status().isForbidden());
  }

  @Test
  void 記録がある年_ユーザーとして登録されていない場合は403が返ること() throws Exception {
    mockMvc.perform(get("/api/records/years").with(unregisteredUser()))
        .andExpect(status().isForbidden());
  }

  @Test
  void 記録がある年_JWTのsubの利用者の年が返ること() throws Exception {
    when(service.searchRecordYears(USER_ID)).thenReturn(List.of(2026, 2025));

    // /api/records/{id} ではなく、こちらに来ること（{id} に来ると数値でないため 400 になる）
    mockMvc.perform(get("/api/records/years").with(registeredUser())).andExpect(status().isOk())
        .andExpect(content().json("[2026, 2025]"));
  }

  @Test
  void 記録がある年_JWTが付いていない場合は401が返ること() throws Exception {
    mockMvc.perform(get("/api/records/years")).andExpect(status().isUnauthorized());
  }

  @Test
  void 記録の一覧_食べた日の範囲をパラメータから受け取ること() throws Exception {
    when(service.searchRecordList(USER_ID, null, null, null, LocalDate.of(2026, 11, 2),
        LocalDate.of(2026, 11, 2), null, null, 20)).thenReturn(new RecordListPage(List.of(), null));

    mockMvc.perform(get("/api/records").param("eatenFrom", "2026-11-02")
        .param("eatenTo", "2026-11-02").with(registeredUser())).andExpect(status().isOk());

    verify(service).searchRecordList(USER_ID, null, null, null, LocalDate.of(2026, 11, 2),
        LocalDate.of(2026, 11, 2), null, null, 20);
  }

  @Test
  void 記録の一覧_範囲の片側だけと空の範囲は指定なしとして渡すこと() throws Exception {
    when(service.searchRecordList(USER_ID, null, null, null, null, LocalDate.of(2026, 11, 1), null,
        null, 20)).thenReturn(new RecordListPage(List.of(), null));

    mockMvc.perform(get("/api/records").param("eatenFrom", "").param("eatenTo", "2026-11-01")
        .with(registeredUser())).andExpect(status().isOk());

    verify(service).searchRecordList(USER_ID, null, null, null, null, LocalDate.of(2026, 11, 1),
        null, null, 20);
  }

  @Test
  void 記録の一覧_範囲の日付が存在しない日の場合は400が返ること() throws Exception {
    mockMvc.perform(get("/api/records").param("eatenTo", "2026-02-29").with(registeredUser()))
        .andExpect(status().isBadRequest());

    verify(service, never()).searchRecordList(any(), any(), any(), any(), any(), any(), any(),
        any(), anyInt());
  }

  @Test
  void 記録の一覧_範囲の日付が年月日のハイフン区切りでない場合は400が返ること() throws Exception {
    mockMvc.perform(get("/api/records").param("eatenFrom", "2026/11/02").with(registeredUser()))
        .andExpect(status().isBadRequest());

    verify(service, never()).searchRecordList(any(), any(), any(), any(), any(), any(), any(),
        any(), anyInt());
  }

  @Test
  void 記録の一覧_範囲が逆の場合は400とServiceのメッセージが返ること() throws Exception {
    when(service.searchRecordList(USER_ID, null, null, null, LocalDate.of(2026, 11, 3),
        LocalDate.of(2026, 11, 2), null, null, 20)).thenThrow(
            new InvalidSearchConditionException("eatenFrom は、eatenTo と同じ日か、それより前の日を指定してください。"));

    mockMvc.perform(get("/api/records").param("eatenFrom", "2026-11-03")
        .param("eatenTo", "2026-11-02").with(registeredUser())).andExpect(status().isBadRequest())
        .andExpect(content().json("""
            {"statusValue": 400, "statusName": "BAD_REQUEST",
             "message": "eatenFrom は、eatenTo と同じ日か、それより前の日を指定してください。"}
            """));
  }
}
