import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let cacheHeaders: Record<string, string> = {};

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          // このあと動くページにも、新しい JWT を見せる
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          // ブラウザにも、新しい JWT を保存させる
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          // JWT の入ったレスポンスを、途中のサーバーに保存（キャッシュ）させない
          cacheHeaders = headers;
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // JWT を検証する。期限が近ければ、ここで新しい JWT になり setAll が呼ばれる
  const { data } = await supabase.auth.getClaims();

  const path = request.nextUrl.pathname;

  // 別の画面へ移す返事を作る（行き先は pathname。ほかは開こうとした URL のまま）
  // proxy の中に書くのは、response と cacheHeaders を引数で渡さずに使うため（使うのは、setAll で入れ替わったあとのもの）
  function redirectTo(pathname: string) {
    // 元の URL を書き換えないよう、写しのパスだけを変える
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    const redirectResponse = NextResponse.redirect(url);
    // response に入れた Cookie（新しい JWT・削除の指示）とキャッシュのヘッダーを、移動の返事にも移す
    response.cookies
      .getAll()
      .forEach((cookie) => redirectResponse.cookies.set(cookie));
    Object.entries(cacheHeaders).forEach(([key, value]) =>
      redirectResponse.headers.set(key, value),
    );
    return redirectResponse;
  }

  // ログインずみの人がログイン画面を開いたら、/ へ（未登録の人は、/ が /signup へ移す）
  // ヘッダーの「ログイン・登録」から来た人が、ログイン画面で止まらないように
  if (data && path === "/login") {
    return redirectTo("/");
  }

  // ログインしていない人の入口はタイムライン（/ は自分の記録なので、ログインが要る）
  // 下の /login へ移す所より前に置く（/ は公開の画面ではないので、逆だと /login へ移ってしまう）
  if (!data && path === "/") {
    return redirectTo("/timeline");
  }

  // ログインしていなくても開ける画面：ログイン、タイムライン、ログインの戻り先（/auth/…）、記録の詳細（/records/{数字}）
  // タイムラインは /timeline だけ（/timeline で始まるほかの画面まで公開しないよう、まったく同じときだけ）
  const isPublic =
    path === "/login" ||
    path === "/timeline" ||
    path.startsWith("/auth/") ||
    /^\/records\/\d+$/.test(path);
  if (!data && !isPublic) {
    return redirectTo("/login");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
