import { expect, type Browser, type Page } from "@playwright/test";

// 記録の詳細・タイムラインの E2E で共通に使う手順

// ログインした状態（テスト用アカウント）で、記録を 1 件作り、記録の ID を返す
// 食べた日は、入力欄の最初の値（今日）のまま。photos に写真のファイルを渡すと、写真付きの記録にする（省略すると写真なし）
export async function createRecord(
  page: Page,
  review: string,
  photos: string[] = [],
): Promise<string> {
  await page.goto("/records/new");
  if (photos.length > 0) {
    await page.locator('input[type="file"]').setInputFiles(photos);
  }
  await page.getByLabel("地方").selectOption("中部");
  await page.getByLabel("都道府県・国").selectOption("長野県");
  await page.getByRole("textbox", { name: "店名" }).fill("スタバ");
  await page.getByRole("button", { name: "スタバ", exact: true }).click();
  await page.getByRole("textbox", { name: "商品名" }).fill("ラテ");
  await page.getByRole("button", { name: "ラテ", exact: true }).click();
  await page.getByRole("button", { name: "3点" }).click();
  await page.getByRole("textbox", { name: "感想" }).fill(review);
  await page.getByRole("button", { name: "記録する" }).click();

  await expect(page).toHaveURL(/\/records\/\d+$/, { timeout: 20_000 });
  const id = page.url().match(/(\d+)$/)?.[1];
  if (!id) {
    throw new Error("作った記録の ID が URL から読めませんでした。");
  }
  return id;
}

// 作った記録を、詳細画面の「削除」で消す（テスト用アカウントでログインした状態。写真も Storage から消える）
export async function deleteRecord(page: Page, recordId: string) {
  await page.goto(`/records/${recordId}`);
  await page.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page).toHaveURL("/");
}

// ログインしていない人（Cookie なし）のページを開く。使い終わったら context.close() で閉じる
export async function openGuestPage(browser: Browser) {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  return { context, page: await context.newPage() };
}
