import { type Env, isKind, json, listKind, toMetadata } from "../../_lib/media";
export const onRequestGet: PagesFunction<Env> = async ({ params, env }) => {
  if (!isKind(params.kind)) return json({ error: "見つかりません。" }, 404);
  try {
    const [newest] = await listKind(env, params.kind);
    return newest ? json(toMetadata(newest)) : json({ error: "画像はまだありません。" }, 404);
  } catch {
    return json({ error: "現在表示できません。" }, 503);
  }
};
