import { type Env, json, samePassword } from "./media";
export async function authenticate(
  request: Request,
  env: Env,
): Promise<Response | undefined> {
  const origin = new URL(request.url).origin;
  if (request.headers.get("Origin") !== origin)
    return json({ error: "このサイトの更新ページから送信してください。" }, 403);
  if (!env.UPLOAD_PASSWORD || !env.MEDIA)
    return json(
      { error: "更新の設定が完了していません。管理者に連絡してください。" },
      503,
    );
  // Per-IP, per-minute cache counter. Cache is local to a Cloudflare location;
  // fixed delay below also applies when concurrent failures race the counter.
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(ip),
  );
  const id = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const rateKey = new Request(
    `${origin}/__upload-limit/${id}/${Math.floor(Date.now() / 60000)}`,
  );
  const cache = caches.default;
  const failures = Number((await (await cache.match(rateKey))?.text()) || 0);
  if (failures >= 5)
    return json(
      { error: "認証の失敗が続いています。1分ほど待ってからお試しください。" },
      429,
    );
  // 日本語などを含むパスワードも送れるよう、送信側で encodeURIComponent している
  let password = "";
  try {
    password = decodeURIComponent(
      request.headers.get("X-Upload-Password") || "",
    );
  } catch {
    password = "";
  }
  if (!(await samePassword(password, env.UPLOAD_PASSWORD))) {
    await cache.put(
      rateKey,
      new Response(String(failures + 1), {
        headers: { "Cache-Control": "max-age=120" },
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 800));
    return json(
      {
        error:
          "パスワードが違います。寮友会内で共有されたものを確認してください。",
      },
      401,
    );
  }
}
