export interface Env {
  MEDIA: R2Bucket;
  UPLOAD_PASSWORD: string;
}
export const MAX_SIZE = 8 * 1024 * 1024;
export const isKind = (value: unknown): value is "menu" | "bus" =>
  value === "menu" || value === "bus";
export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export function imageType(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return { type: "image/jpeg", ext: "jpg" };
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b))
    return { type: "image/png", ext: "png" };
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...bytes.slice(start, end));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP")
    return { type: "image/webp", ext: "webp" };
  return null;
}
// Container validation is deliberately strict: never fall back to the original bytes.
export class InvalidImageError extends Error {
  constructor() {
    super(
      "画像を処理できませんでした。別の写真か、スクリーンショットでお試しください。",
    );
  }
}
export function stripImageMetadata(bytes: Uint8Array): Uint8Array {
  const fail = (): never => {
    throw new InvalidImageError();
  };
  const format = imageType(bytes);
  if (!format) return fail();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: Uint8Array[] = [];
  const join = () => {
    const result = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let offset = 0;
    for (const part of parts) {
      result.set(part, offset);
      offset += part.length;
    }
    return result;
  };
  const ascii = (p: number, n: number) =>
    String.fromCharCode(...bytes.subarray(p, p + n));
  if (format.ext === "jpg") {
    // Removing Exif also removes Orientation. The browser normally rotates pixels
    // before upload; a direct upload / failed browser conversion can lose its rotation.
    parts.push(bytes.subarray(0, 2));
    let p = 2,
      frame = false,
      scan = false;
    while (p < bytes.length) {
      const start = p;
      if (bytes[p++] !== 0xff) return fail();
      while (bytes[p] === 0xff) p++;
      if (p >= bytes.length) return fail();
      const marker = bytes[p++];
      if (marker === 0xd9) {
        if (!frame || !scan || p !== bytes.length) return fail();
        parts.push(bytes.subarray(start, p));
        return join();
      }
      if (marker === 0 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7))
        return fail();
      if (p + 2 > bytes.length) return fail();
      const length = view.getUint16(p);
      if (length < 2 || p + length > bytes.length) return fail();
      const end = p + length;
      if (
        !(marker >= 0xe0 && marker <= 0xef) &&
        ![0xc0, 0xc1, 0xc2, 0xc4, 0xdb, 0xda, 0xdd, 0xfe].includes(marker)
      )
        return fail();
      if ([0xc0, 0xc1, 0xc2].includes(marker)) {
        if (
          length < 8 ||
          length !== 8 + 3 * bytes[p + 7] ||
          !bytes[p + 7] ||
          !view.getUint16(p + 3) ||
          !view.getUint16(p + 5)
        )
          return fail();
        frame = true;
      }
      // Drop all APP segments except JFIF and ICC, and all comments.
      const keepApp =
        (marker === 0xe0 && ascii(p + 2, 5) === "JFIF\0") ||
        (marker === 0xe2 && ascii(p + 2, 12) === "ICC_PROFILE\0");
      if ((!(marker >= 0xe0 && marker <= 0xef) && marker !== 0xfe) || keepApp)
        parts.push(bytes.subarray(start, end));
      p = end;
      if (marker === 0xda) {
        if (!frame || length < 6 || length !== 6 + 2 * bytes[end - length + 2])
          return fail();
        scan = true;
        const dataStart = p;
        while (p < bytes.length) {
          if (bytes[p] !== 0xff) {
            p++;
            continue;
          }
          let next = p + 1;
          while (bytes[next] === 0xff) next++;
          if (next >= bytes.length) return fail();
          if (
            bytes[next] === 0 ||
            (bytes[next] >= 0xd0 && bytes[next] <= 0xd7)
          ) {
            p = next + 1;
            continue;
          }
          break;
        }
        if (p === dataStart) return fail();
        parts.push(bytes.subarray(dataStart, p));
      }
    }
    return fail();
  }
  if (format.ext === "png") {
    parts.push(bytes.subarray(0, 8));
    let p = 8,
      header = false,
      data = false;
    // Verify CRC even for removed chunks, so damaged containers are rejected.
    const crc = (start: number, end: number) => {
      let value = 0xffffffff;
      for (let i = start; i < end; i++) {
        value ^= bytes[i];
        for (let bit = 0; bit < 8; bit++)
          value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
      }
      return (value ^ 0xffffffff) >>> 0;
    };
    while (p + 12 <= bytes.length) {
      const length = view.getUint32(p),
        end = p + 12 + length;
      if (end > bytes.length) return fail();
      const type = ascii(p + 4, 4);
      if (
        !/^[A-Za-z]{4}$/.test(type) ||
        crc(p + 4, end - 4) !== view.getUint32(end - 4)
      )
        return fail();
      if (!header && type !== "IHDR") return fail();
      if (type === "IHDR") {
        if (
          header ||
          length !== 13 ||
          !view.getUint32(p + 8) ||
          !view.getUint32(p + 12)
        )
          return fail();
        header = true;
      }
      if (type === "IDAT") data = true;
      if (!["tEXt", "zTXt", "iTXt", "eXIf", "tIME"].includes(type))
        parts.push(bytes.subarray(p, end));
      p = end;
      if (type === "IEND") {
        if (length || !data || p !== bytes.length) return fail();
        return join();
      }
    }
    return fail();
  }
  if (bytes.length < 20 || view.getUint32(4, true) !== bytes.length - 8)
    return fail();
  parts.push(bytes.slice(0, 12));
  let p = 12,
    image = false,
    extended = false;
  while (p + 8 <= bytes.length) {
    const type = ascii(p, 4),
      length = view.getUint32(p + 4, true);
    const end = p + 8 + length + (length & 1);
    if (end > bytes.length) return fail();
    if (type === "VP8X") {
      if (p !== 12 || extended || length !== 10) return fail();
      extended = true;
      const chunk = bytes.slice(p, end);
      chunk[8] &= ~0x0c; // EXIF (bit 3) and XMP (bit 2).
      parts.push(chunk);
    } else if (type !== "EXIF" && type !== "XMP ") {
      if (type === "VP8 " || type === "VP8L" || type === "ANMF") {
        if (length < (type === "ANMF" ? 24 : 5)) return fail();
        if (
          type === "VP8 " &&
          (length < 10 ||
            ascii(p + 11, 3) !== "\x9d\x01\x2a" ||
            !(view.getUint16(p + 14, true) & 0x3fff) ||
            !(view.getUint16(p + 16, true) & 0x3fff))
        )
          return fail();
        if (type === "VP8L" && bytes[p + 8] !== 0x2f) return fail();
        image = true;
      }
      parts.push(bytes.subarray(p, end));
    }
    p = end;
  }
  if (p !== bytes.length || !image) return fail();
  const result = join();
  new DataView(result.buffer).setUint32(4, result.length - 8, true);
  return result;
}
// Hash both inputs to a fixed length before comparing every byte.
export async function samePassword(input: string, expected: string) {
  const hash = async (s: string) =>
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    );
  const [a, b] = await Promise.all([hash(input), hash(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// Read pixel dimensions from the validated, metadata-free container.
export function imageDimensions(bytes: Uint8Array): {
  width: number;
  height: number;
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const format = imageType(bytes)?.ext;
  if (format === "png")
    return { width: view.getUint32(16), height: view.getUint32(20) };
  if (format === "jpg") {
    let p = 2;
    while (p < bytes.length) {
      while (bytes[p] === 0xff) p++;
      const marker = bytes[p++];
      const length = view.getUint16(p);
      if ([0xc0, 0xc1, 0xc2].includes(marker))
        return { width: view.getUint16(p + 5), height: view.getUint16(p + 3) };
      p += length;
    }
  }
  if (format === "webp") {
    const type = String.fromCharCode(...bytes.subarray(12, 16));
    const uint24 = (p: number) =>
      bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16);
    if (type === "VP8X")
      return { width: uint24(24) + 1, height: uint24(27) + 1 };
    if (type === "VP8 ")
      return {
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff,
      };
    if (type === "VP8L") {
      const bits = view.getUint32(21, true);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >>> 14) & 0x3fff) + 1,
      };
    }
  }
  throw new InvalidImageError();
}

// 保存されている画像のうち最も新しいものを「最新」とする（目印ファイルを持たないので同時更新でも食い違わない）
export async function listKind(env: Env, kind: "menu" | "bus") {
  const objects: R2Object[] = [];
  let cursor: string | undefined;
  do {
    const page = await env.MEDIA.list({ prefix: `images/${kind}/`, cursor, include: ["customMetadata"] });
    objects.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  // キーは「images/種類/ISO日時-UUID.拡張子」なので、文字列の降順＝新しい順
  return objects.sort((a, b) => b.key.localeCompare(a.key));
}
export function toMetadata(object: R2Object) {
  const metadata = object.customMetadata || {};
  return {
    key: object.key,
    url: `/api/image/${object.key}`,
    uploadedAt: metadata.uploadedAt || object.key.split("/").pop()!.slice(0, 24),
    note: metadata.note || "",
    ...(metadata.width && metadata.height
      ? { width: Number(metadata.width), height: Number(metadata.height) }
      : {}),
  };
}
