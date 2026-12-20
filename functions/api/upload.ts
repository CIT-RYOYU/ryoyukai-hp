import { authenticate } from "../_lib/auth";
import {
  type Env,
  MAX_SIZE,
  InvalidImageError,
  stripImageMetadata,
  imageType,
  isKind,
  json,
  imageDimensions,
  listKind,
} from "../_lib/media";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const denied = await authenticate(request, env);
  if (denied) return denied;
  if (Number(request.headers.get("Content-Length")) > MAX_SIZE + 65536)
    return json({ error: "画像は8MB以下にしてください。" }, 413);
  try {
    // Bound the request before parsing multipart, including chunked requests.
    const reader = request.body?.getReader();
    if (!reader) return json({ error: "画像を選択してください。" }, 400);
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_SIZE + 65536) {
        await reader.cancel();
        return json({ error: "画像は8MB以下にしてください。" }, 413);
      }
      chunks.push(value);
    }
    const form = await new Response(new Blob(chunks), {
      headers: { "Content-Type": request.headers.get("Content-Type") || "" },
    }).formData();
    const kind = form.get("kind");
    const file = form.get("image");
    const note = form.get("note") || "";
    if (
      !isKind(kind) ||
      !(file instanceof File) ||
      typeof note !== "string" ||
      note.length > 120
    )
      return json(
        { error: "種類・画像・メモ（120文字以内）を確認してください。" },
        400,
      );
    if (file.size > MAX_SIZE)
      return json({ error: "画像は8MB以下にしてください。" }, 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const format = imageType(bytes);
    if (!format)
      return json({ error: "JPEG・PNG・WebPの画像を選択してください。" }, 415);
    const uploadedAt = new Date().toISOString();
    const key = `images/${kind}/${uploadedAt}-${crypto.randomUUID()}.${format.ext}`;
    const sanitized = stripImageMetadata(bytes);
    await env.MEDIA.put(key, sanitized, {
      httpMetadata: { contentType: format.type },
      customMetadata: {
        uploadedAt,
        note,
        ...Object.fromEntries(
          Object.entries(imageDimensions(sanitized)).map(([key, value]) => [
            key,
            String(value),
          ]),
        ),
      },
    });
    const metadata = {
      key,
      uploadedAt,
      note,
      ...imageDimensions(sanitized),
      url: `/api/image/${key}`,
    };
    // 最新は「保存されている中で一番新しい画像」なので、古いものを整理するだけでよい
    const objects = await listKind(env, kind);
    const old = objects
      .slice(kind === "menu" ? 8 : 4)
      .filter((o) => o.key !== key);
    for (let i = 0; i < old.length; i += 1000)
      await env.MEDIA.delete(old.slice(i, i + 1000).map((o) => o.key));
    return json(metadata);
  } catch (error) {
    if (error instanceof InvalidImageError)
      return json({ error: error.message }, 400);
    return json(
      {
        error:
          "保存できませんでした。通信状態を確認して、もう一度お試しください。",
      },
      500,
    );
  }
};

// Use the same endpoint so the edge rate limit covers both mutations.
export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  const denied = await authenticate(request, env);
  if (denied) return denied;
  const kind = new URL(request.url).searchParams.get("kind");
  if (!isKind(kind)) return json({ error: "種類を確認してください。" }, 400);
  try {
    const objects = await listKind(env, kind);
    if (objects.length === 0) return json({ error: "取り消す投稿がありません。" }, 404);
    // 一番新しい画像を消すと、その次に新しい画像が自動で最新になる
    await env.MEDIA.delete(objects[0].key);
    const previous = objects.length > 1;
    return json({ restored: Boolean(previous) });
  } catch {
    return json(
      { error: "取り消せませんでした。通信状態を確認してください。" },
      500,
    );
  }
};
