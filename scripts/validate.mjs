import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { parse } from "yaml";
import { schemas } from "./schemas.mjs";
export function read(file) {
  const raw = fs.readFileSync(file, "utf8");
  return file.endsWith(".yaml")
    ? { data: parse(raw), content: "" }
    : matter(raw, { engines: { yaml: parse } });
}
export function sources() {
  return [
    ["data/site.yaml", "site"],
    ...["about", "events"].map((n) => [`content/${n}.md`, n]),
    ...["faq", "news"].flatMap((k) =>
      fs
        .readdirSync(`content/${k}`)
        .filter((n) => n.endsWith(".md"))
        .map((n) => [`content/${k}/${n}`, k]),
    ),
  ];
}
export function hiddenItems(value, prefix = "", out = []) {
  if (
    typeof value === "string" &&
    (/【要(?:記入|確認)】/.test(value) || value === "要確認")
  )
    out.push(prefix);
  else if (Array.isArray(value))
    value.forEach((v, i) => hiddenItems(v, `${prefix}[${i}]`, out));
  else if (value && typeof value === "object")
    Object.entries(value).forEach(([k, v]) =>
      hiddenItems(v, `${prefix}.${k}`, out),
    );
  return out;
}
export function validate(preview = true) {
  let errors = 0;
  const hidden = [];
  for (const [file, key] of sources()) {
    try {
      const { data, content } = read(file);
      const result = schemas[key].safeParse(data);
      if (!result.success) {
        for (const issue of result.error.issues) {
          let value = data;
          for (const p of issue.path) value = value?.[p];
          console.error(
            `${file} の ${issue.path.map((p, i) => (typeof p === "number" ? `[${p}]` : (i ? "." : "") + p)).join("")} は ${issue.message}（今の値: ${JSON.stringify(value) ?? "未指定"}）`,
          );
          errors++;
        }
      }
      if (key === "site") {
        for (const [name, item] of Object.entries(data.page_photos ?? {})) {
          if (
            item.photo?.trim() &&
            !/【要(?:記入|確認)】/.test(item.photo) &&
            (!item.alt?.trim() || /【要(?:記入|確認)】/.test(item.alt))
          ) {
            console.warn(
              `警告：${file} の page_photos.${name}.alt が未記入のため写真を表示しません。`,
            );
          }
        }
      }
      if (key === "events") {
        for (const event of [
          ...(data.events ?? []),
          ...(data.other_events ?? []),
        ]) {
          if (
            event.photo &&
            !event.photo.includes("【要記入】") &&
            (!event.photo_alt?.trim() || event.photo_alt.includes("【要記入】"))
          ) {
            console.warn(
              `警告：${file} の「${event.name}」は photo_alt が未記入のため、写真を表示しません。写真の説明を記入してください。`,
            );
          }
        }
      }
      if (!preview) {
        const photos =
          key === "site"
            ? [
                ...(data.hero_slides ?? []).map((slide, index) => [
                  `hero_slides[${index}].photo`,
                  slide.photo,
                ]),
                ["about_photo", data.about_photo],
                ["building_photo", data.building_photo],
                ...Object.entries(data.page_photos ?? {}).map(
                  ([key, value]) => [`page_photos.${key}.photo`, value.photo],
                ),
              ]
            : key === "events"
              ? ["events", "other_events"].flatMap((group) =>
                  (data[group] ?? []).map((event, index) => [
                    `${group}[${index}].photo`,
                    event.photo,
                  ]),
                )
              : [];
        for (const [field, photo] of photos) {
          // ファイル名の打ち間違いで壊れた画像が公開されないようにする
          if (
            typeof photo === "string" &&
            photo.trim() &&
            !photo.includes("【要記入】") &&
            !fs.existsSync(`public/photos/${photo}`)
          ) {
            const message = `${file} の ${field} の写真ファイル（public/photos/${photo}）が見つかりません。ファイル名とフォルダ名を確認してください。`;
            if (preview) console.warn(`警告：${message}`);
            else {
              console.error(`本番ビルド不可：${message}`);
              errors++;
            }
          }
          if (typeof photo === "string" && /placeholder/i.test(photo)) {
            console.error(
              `本番ビルド不可：${file} の ${field} に仮写真（placeholder）が設定されています。公開用の写真に差し替えるか、任意の写真は空欄にしてください。`,
            );
            errors++;
          }
        }
      }
      hidden.push(...hiddenItems(data, file));
      if (/【要(?:記入|確認)】/.test(content))
        hidden.push(`${file} の本文（FAQは1問全体、その他は該当セクション）`);
      if (
        key === "news" &&
        !file.endsWith("_template.md") &&
        path.basename(file).slice(0, 10) !== data.date
      )
        console.warn(
          `警告：${file} のファイル名の日付と date (${data.date}) が一致していません。`,
        );
    } catch (e) {
      console.error(`${file} の記述を確認してください：${e.message}`);
      errors++;
    }
  }
  if (!preview) {
    console.warn(
      "本番で非表示にした項目の一覧：\n" +
        hidden.map((v) => "・" + v).join("\n"),
    );
    const { data } = read("data/site.yaml");
    for (const key of ["catchphrase"])
      if (!data[key] || /【要(?:記入|確認)】/.test(data[key])) {
        console.error(
          `本番ビルド不可：data/site.yaml の ${key} が未記入です。キャッチコピーを記入してください。`,
        );
        errors++;
      }
    // サイト各所で必ず使うリンクなので、本番では空欄・【要記入】を認めない
    for (const [key, label] of [
      ["dorm_page_url", "大学の寮ページのURL"],
      ["x_url", "公式XのURL"],
    ])
      if (!data[key] || /【要(?:記入|確認)】/.test(data[key])) {
        console.error(
          `本番ビルド不可：data/site.yaml の ${key} が未記入です。${label}を記入してください。`,
        );
        errors++;
      }
    const validSlides = (data.hero_slides ?? []).filter(
      (slide) =>
        slide.photo?.trim() &&
        slide.alt?.trim() &&
        !/【要(?:記入|確認)】|placeholder/i.test(slide.photo + slide.alt) &&
        fs.existsSync(`public/photos/${slide.photo}`),
    );
    if (!validSlides.length) {
      console.error(
        "本番ビルド不可：data/site.yaml の hero_slides に有効な写真と説明を1組以上記入してください。",
      );
      errors++;
    }
    (data.hero_slides ?? []).forEach((slide, index) => {
      if (
        !slide.photo?.trim() ||
        !slide.alt?.trim() ||
        /【要(?:記入|確認)】/.test(slide.photo + slide.alt)
      ) {
        console.error(
          `本番ビルド不可：data/site.yaml の hero_slides[${index}] の写真または説明が未記入です。`,
        );
        errors++;
      }
    });
  }
  if (errors)
    throw new Error(
      `入力内容に${errors}件の誤りがあります。上の日本語メッセージを確認してください。`,
    );
}
if (process.argv[1]?.endsWith("/validate.mjs")) {
  try {
    validate(process.env.PREVIEW === "1");
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
