import { createClient } from "@/lib/supabase/server";

type ApiOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
};

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ログインした人だけが使える API を呼ぶ（JWT がなければ、呼ばずに 401 のエラーにする）
export async function apiFetch<T>(
  path: string,
  options: ApiOptions = {},
): Promise<T> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new ApiError(401, "ログインしていません。");
  }

  const response = await fetch(`${process.env.API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: "no-store",
  });
  return readJson<T>(response);
}

// ログインしていなくても呼べる GET の API（バックエンドの SecurityConfig で permitAll にしたもの）
// タイムラインだけは、絞り込みと続きの目印を「?」のうしろに付けて呼ぶので、その形も許す
const PUBLIC_GET_PATHS = [
  /^\/api\/records\/\d+$/,
  /^\/api\/timeline(\?.*)?$/,
  /^\/api\/areas$/,
  /^\/api\/categories$/,
  /^\/api\/shop-kinds$/,
];

export type PublicApiResult<T> = {
  data: T;
  // ログインしていない人として読んだか（JWT を付けずに呼んだ、または JWT が無効で外して読んだ）
  isGuest: boolean;
  // 読んだ人の ID（JWT を付けて読めたときは、確かめたその JWT の持ち主の ID＝sub。ゲストとして読んだときは null）
  // 結果と同じ読みこみで決めるので、「だれとして読んだか」がずれない
  loginUserId: string | null;
};

// ログインしていなくても見られる画面のために、GET の API を呼ぶ
// ログインしていれば、JWT を確かめてから付けて呼ぶ。確かめられない（期限切れ・偽物）ときは、JWT を付けずに呼ぶ
// JWT を付けて 401 が返ったときだけ、JWT を外して 1 回だけ読み直す
export async function publicApiFetch<T>(
  path: string,
): Promise<PublicApiResult<T>> {
  if (!PUBLIC_GET_PATHS.some((pattern) => pattern.test(path))) {
    throw new Error(`ログインしていなくても呼べる API ではありません：${path}`);
  }
  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  const session = data.session;

  if (session) {
    // これから送る JWT を確かめる（期限と署名）。session.user は Cookie から読んだだけで確かめていないので使わない
    // 送るものと同じ JWT を渡すので、確かめた持ち主と、バックエンドが受け取る JWT の持ち主が必ず同じになる
    // 認証のエラー（期限切れ・署名ちがいなど）は claimsData が null で返るので、下でゲストとして読む
    // それ以外の例外（予期しない失敗）は getClaims が投げ直すので、ここで止まって失敗になる（ゲスト扱いにはしない）
    const { data: claimsData } = await supabase.auth.getClaims(
      session.access_token,
    );
    if (claimsData) {
      const response = await getFromApi(path, session.access_token);
      // 401 以外（成功・404・403・500 など）は、読み直さずにそのまま結果かエラーにする
      // 確かめた直後でも、時刻のずれなどでバックエンドが受け取らないことがあるので、401 の読み直しは残す
      if (response.status !== 401) {
        return {
          data: await readJson<T>(response),
          isGuest: false,
          // バックエンドも、同じ JWT の sub で「自分の記録を外すか」を決めている
          loginUserId: claimsData.claims.sub,
        };
      }
    }
  }
  // ログインしていない、JWT を確かめられなかった、または 401 だった：JWT を付けずに 1 回だけ読む（失敗したら、そのエラーで終わる）
  const response = await getFromApi(path, null);
  return {
    data: await readJson<T>(response),
    isGuest: true,
    loginUserId: null,
  };
}

// GET で API を呼ぶ（token が null なら JWT を付けない）
function getFromApi(path: string, token: string | null) {
  return fetch(`${process.env.API_BASE_URL}${path}`, {
    method: "GET",
    headers: token === null ? {} : { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
}

// API の返事を読む（失敗のときは、バックエンドのメッセージとステータスを持つ ApiError を投げる）
async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new ApiError(
      response.status,
      error.message ?? `API の呼び出しに失敗しました（${response.status}）`,
    );
  }
  return response.json();
}
