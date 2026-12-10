import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { requireEnv } from "./support/env";
import { createRecord, deleteRecord, openGuestPage } from "./support/records";

// タイムライン（全員の記録）を、本物のブラウザ・バックエンド・DB で確かめる
// - ログインしていない人の入口（/ → /timeline、ヘッダー、ログインの入口）
// - ログインした人には自分の記録が出ないこと、ヘッダーの 2 つの入口
// - 無限スクロールと、絞り込んでからの続き（API が返すのと同じ記録が、同じ順で重ならずに並ぶ）
// - 日ごとの開閉（見出しを押すと、その日のカードを閉じる・開く）
// 見出し・失敗・閲覧者の切りかえなどの細かい分かれ道は、Vitest（timeline-list・timeline-home・use-timeline・page）で確かめている

type TimelinePage = {
  records: { id: number }[];
  nextCursor: { eatenOn: string; id: number } | null;
};

// テストで作った記録（最後に消すため）
let createdRecordId: string | null = null;

test.afterEach(async ({ page }) => {
  if (createdRecordId === null) {
    return;
  }
  await deleteRecord(page, createdRecordId);
  createdRecordId = null;
});

// 一覧のカード（記録の詳細へのリンク）
function cardLinks(page: Page) {
  return page.getByRole("main").locator('a[href^="/records/"]');
}

// 画面の切りかえの入口（ヘッダーの下の段）
function navigation(page: Page) {
  return page.getByRole("navigation", { name: "画面の切りかえ" });
}

// ログインしていない人として、タイムラインの API を最後まで読み、記録の ID を並んだ順で返す（画面と比べる正解）
async function fetchAllGuestTimelineIds(
  request: APIRequestContext,
  categoryId: number | null,
): Promise<number[]> {
  const ids: number[] = [];
  let cursor: TimelinePage["nextCursor"] = null;
  do {
    const params = new URLSearchParams();
    if (categoryId !== null) {
      params.set("categoryId", String(categoryId));
    }
    if (cursor) {
      params.set("cursorEatenOn", cursor.eatenOn);
      params.set("cursorId", String(cursor.id));
    }
    const response = await request.get(
      `${requireEnv("API_BASE_URL")}/api/timeline?${params}`,
    );
    expect(response.ok()).toBe(true);
    const page = (await response.json()) as TimelinePage;
    ids.push(...page.records.map((record) => record.id));
    cursor = page.nextCursor;
  } while (cursor !== null);
  return ids;
}

// 下の端までスクロールして続きを読むのを、カードが expectedCount 枚になるまでくり返す
async function scrollUntilLoaded(page: Page, expectedCount: number) {
  await expect(async () => {
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect(cardLinks(page)).toHaveCount(expectedCount, {
      timeout: 2_000,
    });
  }).toPass({ timeout: 30_000 });
}

// 画面に並んだカードの記録の ID（並んだ順）
async function cardIdsOnScreen(page: Page): Promise<number[]> {
  const hrefs = await cardLinks(page).evaluateAll((links) =>
    links.map((link) => link.getAttribute("href") ?? ""),
  );
  return hrefs.map((href) => Number(href.replace("/records/", "")));
}

test("ログインしていない人は / からタイムラインへ移り、ほかの人の記録を見られ、「ログイン・登録」からログイン画面へ行けること", async ({
  browser,
  page,
}) => {
  // テスト用アカウントで今日の記録を作る（タイムラインのいちばん上に来る）
  createdRecordId = await createRecord(page, `E2E タイムライン ${Date.now()}`);

  const guest = await openGuestPage(browser);
  try {
    await guest.page.goto("/");
    await expect(guest.page).toHaveURL("/timeline");
    await expect(
      guest.page.getByRole("heading", { level: 1, name: "タイムライン" }),
    ).toBeVisible();
    // ほかの人（テスト用アカウント）の今日の記録が、「今日」の見出しのまとまりの中に出る
    const todaySection = guest.page.locator("main section", {
      has: guest.page.getByRole("heading", { level: 2, name: "今日" }),
    });
    await expect(
      todaySection.locator(`a[href="/records/${createdRecordId}"]`),
    ).toBeVisible();

    // ヘッダーの入口はタイムラインだけ（今いる画面の印つき）。「記録する」「ログアウト」は出ない
    const links = navigation(guest.page).getByRole("link");
    await expect(links).toHaveText(["タイムライン"]);
    await expect(links.first()).toHaveAttribute("aria-current", "page");
    await expect(
      guest.page.getByRole("link", { name: "＋ 記録する" }),
    ).toHaveCount(0);

    // 「ログイン・登録」でログイン画面へ（/ へのリンクだと、タイムラインに戻されてしまう）
    await guest.page.getByRole("link", { name: "ログイン・登録" }).click();
    await expect(guest.page).toHaveURL("/login");
  } finally {
    await guest.context.close();
  }
});

test("ログインしている人のタイムラインには自分の記録が出ず、ヘッダーの入口で自分の記録と行き来できること", async ({
  page,
}) => {
  createdRecordId = await createRecord(page, `E2E 自分の記録 ${Date.now()}`);

  await page.goto("/timeline");
  await expect(
    page.getByRole("heading", { level: 1, name: "タイムライン" }),
  ).toBeVisible();
  // 作った記録（自分の記録）は、タイムラインに出ない
  await expect(
    page.locator(`main a[href="/records/${createdRecordId}"]`),
  ).toHaveCount(0);
  await expect(
    navigation(page).getByRole("link", { name: "タイムライン" }),
  ).toHaveAttribute("aria-current", "page");

  // 「自分の記録」へ移ると、作った記録が出る
  await navigation(page).getByRole("link", { name: "自分の記録" }).click();
  await expect(page).toHaveURL("/");
  await expect(
    navigation(page).getByRole("link", { name: "自分の記録" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.locator(`main a[href="/records/${createdRecordId}"]`),
  ).toBeVisible();

  // 「タイムライン」へ戻れる
  await navigation(page).getByRole("link", { name: "タイムライン" }).click();
  await expect(page).toHaveURL("/timeline");

  // ログインずみの人がログイン画面を開くと、/ へ移る
  await page.goto("/login");
  await expect(page).toHaveURL("/");
});

test("下までスクロールすると続きを読み、絞り込んでからも続きを読めて、API と同じ記録が同じ順で重ならずに並ぶこと", async ({
  browser,
  request,
}) => {
  // 続きを読むところまで確かめるため、1 回分（20 件）より多い記録が要る
  const allIds = await fetchAllGuestTimelineIds(request, null);
  expect(allIds.length, "開発 DB の記録が 21 件以上要ります").toBeGreaterThan(
    20,
  );

  // 絞り込みは、記録が 21 件以上ある分類を使う（絞り込んでからの続きまで確かめるため）
  const categoriesResponse = await request.get(
    `${requireEnv("API_BASE_URL")}/api/categories`,
  );
  const categories = (await categoriesResponse.json()) as {
    id: number;
    categoryName: string;
  }[];
  let filtered: { name: string; ids: number[] } | null = null;
  for (const category of categories) {
    const ids = await fetchAllGuestTimelineIds(request, category.id);
    if (ids.length > 20) {
      filtered = { name: category.categoryName, ids };
      break;
    }
  }
  if (filtered === null) {
    throw new Error("記録が 21 件以上ある分類が、開発 DB にありません。");
  }

  // ログインしていない人で見る（全員の記録が出るので、件数が多い）
  const guest = await openGuestPage(browser);
  try {
    await guest.page.goto("/timeline");
    // 最初は 1 回分だけ
    await expect(cardLinks(guest.page)).toHaveCount(20);

    await scrollUntilLoaded(guest.page, allIds.length);
    expect(await cardIdsOnScreen(guest.page)).toEqual(allIds);

    // 絞り込むと、最初の 1 回分から読み直し、見出しなしで並ぶ
    await guest.page.evaluate(() => window.scrollTo(0, 0));
    await guest.page
      .getByRole("region", { name: "分類で絞り込む" })
      .getByRole("button", { name: filtered.name })
      .click();
    await expect(cardLinks(guest.page)).toHaveCount(20);
    await expect(
      guest.page.getByRole("main").getByRole("heading", { level: 2 }),
    ).toHaveCount(0);

    await scrollUntilLoaded(guest.page, filtered.ids.length);
    expect(await cardIdsOnScreen(guest.page)).toEqual(filtered.ids);
  } finally {
    await guest.context.close();
  }
});

test("日付の見出しを押すとその日のカードを閉じ、もう一度押すと開くこと（キーボードでも）", async ({
  browser,
}) => {
  // ログインしていない人で見る（全員の記録が出るので、どの日の見出しでも確かめられる）
  // 開発 DB の記録を使い、記録は作らない。記録が 1 件もない DB では成り立たない（README の前提「記録が 21 件以上」で満たす）
  // 確かめるのは基本の開け閉めと Enter だけ。貼りついた見出しを閉じたときの位置・閉じた日があるときの続きの読み込みは Vitest と画面で確かめている
  // ただし「届いたのが閉じた日のカードだけ」のときも続きを読むことは、Vitest（timeline-home.test.tsx）だけで確かめている
  const guest = await openGuestPage(browser);
  try {
    await guest.page.goto("/timeline");
    // いちばん上の日の見出しと、そのまとまり
    const firstHeading = guest.page
      .getByRole("main")
      .getByRole("heading", { level: 2 })
      .first();
    const toggle = firstHeading.getByRole("button");
    const firstDay = guest.page.locator("main section").first();
    const firstDayCards = firstDay.locator('a[href^="/records/"]');

    // 最初は開いている
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(firstDayCards.first()).toBeVisible();

    // 押すと閉じる（見出しは残る）
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(firstDayCards.first()).toBeHidden();
    await expect(firstHeading).toBeVisible();

    // Enter でもう一度開く
    await toggle.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(firstDayCards.first()).toBeVisible();
  } finally {
    await guest.context.close();
  }
});
