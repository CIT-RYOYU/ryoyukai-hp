import { type Env } from "../../_lib/media";
export const onRequestGet: PagesFunction<Env> = async ({ params, env, request }) => {
  const key = Array.isArray(params.path) ? params.path.join("/") : params.path;
  if (!key || !/^images\/(menu|bus)\/[\w.:-]+\.(jpg|png|webp)$/.test(key))
    return new Response("Not found", { status: 404 });
  const object = await env.MEDIA.get(key);
  if (!object) return new Response("Not found", { status: 404 });
  const headers = new Headers({
    "Content-Type": object.httpMetadata?.contentType || "application/octet-stream",
    "Cache-Control": "public, max-age=86400, immutable",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    ETag: object.httpEtag,
  });
  return new Response(request.headers.get("If-None-Match") === object.httpEtag ? null : object.body, {
    status: request.headers.get("If-None-Match") === object.httpEtag ? 304 : 200, headers,
  });
};
