# 今日なに食べた？（Nani Tabeta）

いろんな味を楽しむための、食べたものの記録アプリ。
「これ前に食べたっけ？」に、その日の感想つきで答えます。

## 開発状況

バックエンドとフロントエンドを、機能ごとに画面まで作っています。
今は、次のところまで動きます。

- Google でのログインとユーザー登録
- 記録の登録（店・商品の候補、写真）と、記録の詳細
- 記録の一覧（分類・業態・年での絞り込み、今日の記録、無限スクロール）
- 記録の編集・削除（写真の追加・削除・ドラッグでの並べ替え、一覧のカードからも編集・削除）
- 店名・商品名の候補を、ひらがなの読みでも探せる
- 記録の詳細は、ログインしていない人も見られる（記録した人のニックネームを表示。編集・削除は本人だけ）

- [x] 要件定義
- [x] ER図・テーブル設計
- [x] 技術選定
- [x] 環境構築（Spring Boot / MySQL / Next.js）
- [x] DB設計・マイグレーション
- [ ] バックエンド実装（実装中）
- [ ] フロントエンド実装（実装中）
- [ ] デプロイ

## 技術構成

### 構築済み

| 領域 | 技術 |
|---|---|
| フロントエンド | Next.js 16.5.1 (App Router) / React 19.3.1 / TypeScript 5.9 / Tailwind CSS v4 |
| UIコンポーネント | shadcn/ui（横スクロールの Carousel は Embla Carousel）/ next-themes（ライト・ダーク）/ dnd-kit（写真の並べ替え） |
| バックエンド | Java 25 / Spring Boot 4.1.3 / MyBatis / Flyway |
| データベース | MySQL 8.4（Docker Compose）|
| 認証 | Supabase Auth（Google OAuth）。サーバー側は Spring Security で JWT を検証 |
| ファイル保存 | Supabase Storage（記録の写真） |
| 読みの取得 | Sudachi 0.8.2＋SudachiDict core（ひらがなで漢字の店名・商品名を探す） |
| 絵文字 | Twemoji v17.0.3（分類・業態の絵文字を、どの端末でも同じ絵で出す。画像は同梱）/ `@twemoji/api` 17.0.3 |
| テスト | Vitest・Testing Library（フロントエンド）/ JUnit・Spring Boot Test（バックエンド）/ Playwright（E2E） |
| 整形 | Prettier（フロントエンド）/ Spotless（バックエンド） |

### 今後実装

| 領域 | 技術 |
|---|---|
| 外部API | Google Places API（店名の入力補助）|
| デプロイ | Vercel（フロントエンド）/ Railway（バックエンド＋MySQL）|

## 必要な環境

| ソフトウェア | 要件 | 動作確認したバージョン |
|---|---|---|
| JDK | 25 | Oracle JDK 25.0.5.0.2 |
| Docker Desktop | - | 28.2.2 |
| Node.js | 22.22.2 以上の 22 系 / 24.15 以上の 24 系 / 26 以上 | 24.22.1 |
| pnpm | 11 以上 | 11.29.1 |

Gradle は Wrapper が同梱されているため、個別のインストールは不要です。

## セットアップ

PowerShell（Windows）での手順です。

### 1. リポジトリを取得する

```powershell
git clone https://github.com/saki-nakata/nani-tabeta.git
cd nani-tabeta
```

### 2. 環境変数を用意する

```powershell
Copy-Item .env.sample .env
```

`.env` を開き、次の値を設定します。

```
MYSQL_ROOT_PASSWORD=（任意の値）
MYSQL_PASSWORD=（root とは別の値）
SUPABASE_URL=https://<project-ref>.supabase.co
```

`SUPABASE_URL` は、Supabase のダッシュボードの **Project Settings → API** にある **Project URL** です。
バックエンドはこの URL から、JWT の発行者（`/auth/v1`）と、署名を確かめる公開鍵（`/auth/v1/.well-known/jwks.json`）の場所を決めます。

- **末尾に `/` を付けないでください。** 付けると `…supabase.co//auth/v1` になり、すべての JWT が検証に失敗します
- `/rest/v1/` など、後ろのパスも付けません

フロントエンド用に、`frontend/.env.local` も用意します。

```powershell
Copy-Item frontend/.env.sample frontend/.env.local
```

`frontend/.env.local` を開き、次の値を設定します。

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=（publishable key）
API_BASE_URL=http://localhost:8080
```

| 項目 | 内容 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 上の `SUPABASE_URL` と同じ Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase のダッシュボードの **Project Settings → API Keys** にある publishable key（ブラウザに渡してよいキー） |
| `API_BASE_URL` | Spring Boot の API の場所。Next.js のサーバーだけが使い、ブラウザには渡しません |
| `E2E_USER_EMAIL`・`E2E_USER_PASSWORD` | E2E テスト（Playwright）でログインするテスト用アカウント。Supabase Auth に**メールアドレスとパスワードで**作ったユーザー（Google ログインのユーザーは使えません）。E2E テストを動かさないなら空のままでよい |

`.env` と `frontend/.env.local` は Git 管理外です。コミットしないでください。

#### Supabase の準備

このアプリは、Supabase のプロジェクトで次の設定が済んでいることを前提にしています。
新しいプロジェクトを使う場合は、ダッシュボードで用意してください。

| 項目 | 前提にしている設定 | コードの場所 |
|---|---|---|
| Google ログイン | **Authentication → Sign In / Providers** で Google を有効にする（Google Cloud の OAuth クライアントが必要） | `frontend/src/components/login-button.tsx` |
| ログイン後の戻り先 | **Authentication → URL Configuration** の Redirect URLs に `http://localhost:3000/auth/callback` を入れる | `frontend/src/app/auth/callback/route.ts` |
| 写真のバケット | **Storage** に `photos` という名前の**公開（Public）**バケットを作る（表示は公開 URL で行う）。1 枚の上限は 1MB、許可する形式は `image/webp` だけ（写真はブラウザで WebP に変換してから置く） | `frontend/src/lib/photos/` |
| 写真を置ける場所 | ログインした人が、自分のフォルダ（パスの先頭が自分のユーザー ID：`<ユーザー ID>/records/…`）にだけ置けるよう、Storage のポリシー（`INSERT`）を設定する | `frontend/src/lib/photos/upload.ts` の `uploadPhoto` |
| 写真の後片付け | 写真を置いている途中や、記録の登録に失敗したときに、置いた写真を消す。そのため、自分のフォルダの写真を削除できるよう、ポリシー（`DELETE`）も設定する | `frontend/src/lib/photos/upload.ts` の `deletePhotos` |
| 写真の参照 | 今のプロジェクトには、自分のフォルダの写真を参照できるポリシー（`SELECT`）もある。`deletePhotos` は、削除の結果として返ってくる一覧で、消せたかを確かめている | `frontend/src/lib/photos/upload.ts` の `deletePhotos` |

ポリシーは 3 つとも、対象を `authenticated`（ログインした人）にし、条件を「`photos` バケットで、パスの先頭のフォルダが自分のユーザー ID」にしています。

ポリシーの考え方は、[技術選定](docs/技術選定.md) の「なぜ Supabase Storage か」にあります。
アップロードに要るポリシーは、Supabase の公式ドキュメント [Storage Access Control](https://supabase.com/docs/guides/storage/security/access-control) の「Access policies」に書かれています（アップロードは `storage.objects` への `INSERT` だけ。上書き（upsert）するときは `SELECT` と `UPDATE` も要る）。

### 3. MySQL を起動する

```powershell
docker compose up -d
docker compose ps
```

`STATUS` が `Up (healthy)` になるまで30秒ほどかかります。

初めて起動したときは、開発用の `nani_tabeta` に加えて、テスト用の `nani_tabeta_test` も自動で作られます。
以前からこのリポジトリで MySQL を使っていた場合は、[テスト用データベース](#テスト用データベース) の手順で追加してください。

### 4. バックエンドを起動する

```powershell
cd backend
.\gradlew test        # テスト用DB（nani_tabeta_test）で実行する
.\gradlew bootRun     # http://localhost:8080
```

**初めての `test`・`bootRun` では、読みの辞書（約 77MB）をダウンロードします。**
店名・商品名の読みを作る Sudachi の辞書です。Git には入れず、`backend/build/sudachi/` に置かれます。
2 回目からはダウンロードしません（詳しくは [技術選定](docs/技術選定.md) の「読みの取得（Sudachi）」）。

**テーブルの作成は不要です。** 起動時に Flyway が
`backend/src/main/resources/db/migration/` の SQL を自動で適用し、
テーブルとマスタデータ（地域・エリア・分類・業態）を作ります。

API は Swagger UI（http://localhost:8080/swagger-ui/index.html）で確認できます。
Swagger UI 以外の API は Supabase Auth の JWT が必要です。右上の **Authorize** に JWT（`access_token`）を入力すると、
Swagger UI から送るリクエストに `Authorization: Bearer …` が付きます。
JWT の `sub` のユーザーがまだ登録されていない場合は、`POST /api/users` 以外は 403 になります。

### 5. フロントエンドを起動する

```powershell
cd frontend
pnpm install
pnpm dev              # http://localhost:3000
```

## よく使うコマンド

| 目的 | コマンド | 実行場所 |
|---|---|---|
| MySQL の起動 | `docker compose up -d` | ルート |
| MySQL の停止 | `docker compose down` | ルート |
| MySQL に接続 | `docker compose exec db mysql --default-character-set=utf8mb4 -u nani_tabeta -p nani_tabeta` | ルート |
| テスト用DBに接続 | `docker compose exec db mysql --default-character-set=utf8mb4 -u nani_tabeta -p nani_tabeta_test` | ルート |
| バックエンドのテスト | `.\gradlew test` | `backend` |
| バックエンドの起動 | `.\gradlew bootRun` | `backend` |
| バックエンドの整形 | `.\gradlew spotlessApply` | `backend` |
| バックエンドの整形の確認 | `.\gradlew spotlessCheck` | `backend` |
| フロントエンドの起動 | `pnpm dev` | `frontend` |
| フロントエンドのテスト | `pnpm test` | `frontend` |
| E2E テスト（Playwright） | `pnpm test:e2e` | `frontend` |
| 静的検査 | `pnpm lint` | `frontend` |
| フロントエンドの整形 | `pnpm format` | `frontend` |
| フロントエンドの整形の確認 | `pnpm format:check` | `frontend` |
| 本番ビルドの確認 | `pnpm build` | `frontend` |

バックエンドの整形のしくみ（Spotless・エディタの保存時の整形）は、[backend/config/README.md](backend/config/README.md) にまとめています。

### E2E テスト（Playwright）

画面で入力 → 保存 → 結果が出る、という操作の流れを、本物のブラウザ・バックエンド・DB・Storage で確かめます（`frontend/e2e/`）。
入力の細かい組み合わせやエラーの処理は、Vitest・JUnit のテストで確かめています。

**動かす前に**

1. テスト用のブラウザを入れる（初めてのときだけ）：`pnpm exec playwright install chromium`（`frontend`）
2. `frontend/.env.local` に `E2E_USER_EMAIL`・`E2E_USER_PASSWORD` を書く（上の「環境変数を用意する」を参照）。タイムラインのテストは、正解を作るためにバックエンドの API を直接読むので、`API_BASE_URL` も使います
3. テスト用アカウントで、**アプリの利用登録（ニックネームの登録）を済ませておく**。Supabase にユーザーがあるだけで、アプリの `users` に登録されていないと、記録の画面を開けません
4. 開発 DB に、**長野県の「スタバ」と、その店の「ラテ」（記録が 1 件以上ある商品）がある**ようにしておく。記録の編集のテストは、この店と商品を候補から選んで記録を作ります
5. 開発 DB に、**記録が全部で 21 件以上あり、そのうち 21 件以上ある分類が 1 つ以上ある**ようにしておく。タイムラインのテストは、1 回分（20 件）より先の続きを読むところまで、絞り込みなし・絞り込みありの両方で確かめます（件数と分類は、テストが API から読んで決めます）
6. MySQL とバックエンドを起動しておく（`docker compose up -d`・`.\gradlew bootRun`）。フロントエンドは、起動していなければ Playwright が `pnpm dev` で起動します

**動かす**

```powershell
cd frontend
pnpm test:e2e
pnpm exec playwright show-report   # 結果をブラウザで見る
```

- 最初に `e2e/auth.setup.ts` がテスト用アカウントで Supabase にログインし、その状態を `playwright/.auth/user.json` に保存します（Git 管理外）。ほかのテストはその状態を使います
- テストで作った記録は、記録の ID を取れていれば、テストの最後（`afterEach`）に詳細画面の「削除」で消すことを試みます。テストが途中で失敗しても試みますが、記録を作ったあと、記録の ID を取るまでの間に失敗したとき（「記録する」は成功していても、詳細画面の URL を確かめる前に止まった など）や、削除そのものが失敗したときは、記録が残ることがあります（感想が「E2E 編集前／編集後／公開／公開しない画面／タイムライン／自分の記録 …」の記録）。テスト用アカウントの既存の記録には触りません

### MySQL に接続するときの注意（Windows）

**`--default-character-set=utf8mb4` を付ける。** 付けないと接続の文字コードが `latin1` になり、
`COLLATION 'utf8mb4_0900_ai_ci' is not valid for CHARACTER SET 'latin1'` というエラーになります。

**引用符を入れ子にしない。** `sh -c '...'` の中に `-e "..."` を書くと、PowerShell から渡す
途中で内側の `"` が失われ、SQL が空白で分割されて構文エラーになります。

```powershell
# NG: sh -c の中に -e "..." を入れ子にすると壊れる
docker compose exec db sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" nani_tabeta -e "INSERT INTO ...;"'

# OK: docker に直接渡す（SQL は1つの引数として届く）
docker compose exec db mysql --default-character-set=utf8mb4 -u nani_tabeta -p nani_tabeta -e "SELECT * FROM shops;"

# OK: mysql に入ってから SQL を実行する（複数の SQL を続けて書くときはこちら）
docker compose exec db mysql --default-character-set=utf8mb4 -u nani_tabeta -p nani_tabeta
```

SQL の中の文字列はシングルクォート（`'パン工房'`）で囲みます。

**日本語を貼り付ける場合は、先に `chcp 65001` を実行する。** コンソールの文字コードが
UTF-8 でないと、日本語が `?` や空文字になったまま登録されます。

## データベース

スキーマの変更は **Flyway** で管理します。SQL はこの場所に置きます。

```
backend/src/main/resources/db/migration/
├── V1__init.sql                                テーブル定義（12テーブル）
├── V2__master_data.sql                         マスタの初期データ
├── V3__use_japanese_collation_for_names.sql    店名・商品名の照合順序
├── V4__ignore_letter_case_in_item_names.sql    商品名の英字の大文字小文字を区別しない
└── V5__distinguish_kana_in_shop_names.sql      店名のひらがなとカタカナを区別する
```

| 決まりごと | 内容 |
|---|---|
| ファイル名 | `V<番号>__<説明>.sql`（**アンダースコアは2つ**）|
| 適用 | アプリの起動時に、未適用のものが番号順に実行される |
| 記録 | `flyway_schema_history` テーブルに適用状況が残る |

### 既存ファイルを編集してよい条件

Flyway は適用済みファイルの内容を照合値で検証するため、変更するとアプリが起動しなくなります。

```
Migration checksum mismatch for migration version 1
```

そのため、**既存ファイルの編集は次の条件を両方満たす場合に限ります。**

- `main` にマージしていない
- 適用済みの開発用DBを `docker compose down -v` で破棄できる

この条件を満たす間は、`V1` を直接編集して作り直すほうが、履歴が読みやすくなります。

```powershell
docker compose down -v   # データと適用履歴をまとめて削除する
docker compose up -d
cd backend
.\gradlew bootRun        # V1 から再適用される
```

**`main` にマージした後は、既存ファイルを変更せず、`V6__xxx.sql` のように次の番号で追加します。**
他の環境（本番を含む）に適用済みのファイルは、もう書き換えられないためです。

### テスト用データベース

テストは開発用の `nani_tabeta` ではなく、**テスト専用の `nani_tabeta_test`** に接続します。
開発中に登録したデータでテストの結果が変わったり、テストが開発用のデータを書き換えたりしないようにするためです。

| 項目 | 内容 |
|---|---|
| 接続先の切り替え | `backend/src/test/resources/application-test.yaml` で接続先の URL だけを上書きする |
| 切り替えの有効化 | `backend/build.gradle` の `test` タスクで `spring.profiles.active=test` を指定する（テストクラスごとの指定は不要）|
| テーブルとマスタデータ | テストの実行時に Flyway が、開発用と同じマイグレーション（`V1` から順に全部）を適用する（テスト専用の `schema.sql` や `data.sql` は置かない）|
| DB の作成 | `docker/mysql/init/01_create_test_database.sql` |

#### 新しく clone した場合

追加の作業はありません。`docker compose up -d` を初めて実行したときに、
`docker/mysql/init/` の SQL が自動で実行され、`nani_tabeta_test` の作成と権限の付与が行われます。

#### すでに MySQL のボリュームがある場合

`docker/mysql/init/` の SQL は、**データの保存先（ボリューム）が空のときの初回起動時にしか実行されません。**
以前から MySQL を使っていた環境では自動で作られないため、次のコマンドで一度だけ作成します。

```powershell
docker compose up -d
Get-Content docker/mysql/init/01_create_test_database.sql | docker compose exec -T db sh -c 'mysql --default-character-set=utf8mb4 -uroot -p"$MYSQL_ROOT_PASSWORD"'
```

`Using a password on the command line interface can be insecure.` という警告だけが表示されれば成功です。
SQL は `IF NOT EXISTS` 付きなので、何度実行しても問題ありません。

> `docker compose down -v` でボリュームを作り直す方法でも作られますが、開発用のデータもすべて消えます。

## 注意

**`docker compose down -v` はデータベースの中身をすべて削除します。**
`-v` は named volume（データの保管庫）を消すオプションです。
`-v` を付けない `down` であればデータは残ります。

ポート 3306 / 8080 / 3000 を使用します。
ローカルに MySQL をインストールしている場合は、先にサービスを停止してください。

```powershell
Stop-Service MySQL80
```

## 使っている素材

- 絵文字：[Twemoji](https://github.com/jdecked/twemoji)（画像は [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。v17.0.3 の SVG を `frontend/public/twemoji/17.0.3/` に同梱しています（取得元・版を上げる手順は、そのフォルダの `README.md`）

## ドキュメント

- [要件定義](docs/要件定義.md)
- [ER図・テーブル設計](docs/テーブル設計.md)
- [技術選定の理由](docs/技術選定.md)
