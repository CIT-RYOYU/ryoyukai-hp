import { z } from "zod";
const object = (shape) =>
  z.object(shape, { error: "項目名と値を組にした形式で記入してください" });
const text = () => z.string({ error: "文字列を記入してください" });
const required = () => text().min(1, "空欄にせず文字を記入してください");
const bool = () => z.boolean({ error: "true または false を指定してください" });
const list = (s) => z.array(s, { error: "一覧（配列）で記入してください" });
const choice = (values) =>
  z.enum(values, { error: `「${values.join("」「")}」のどれかにしてください` });
const url = () =>
  text()
    .refine(
      (v) =>
        v === "" ||
        /【要(?:記入|確認)】/.test(v) ||
        (/^https?:\/\//i.test(v) && z.url().safeParse(v).success),
      "http:// または https:// で始まる正しい形式のURL、空欄、または【要記入】にしてください",
    )
    .refine(
      (v) => !/(?:line\.me|forms\.gle|docs\.google\.com\/forms)/i.test(v),
      "LINEのオープンチャットやGoogleフォームのリンクは公開しないルールです。寮内で案内してください",
    );
const date = () =>
  z.preprocess(
    (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v),
    text()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD 形式の日付にしてください")
      .refine(
        (v) =>
          !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v,
        "実在する日付にしてください",
      ),
  );
const photo = () =>
  text().refine(
    (v) =>
      v === "" ||
      /【要(?:記入|確認)】/.test(v) ||
      /^\d{4}\/[\p{L}\p{N}_-]+\/[\p{L}\p{N}_.-]+\.(jpg|jpeg|png|webp)$/iu.test(
        v,
      ),
    "年度/行事名/画像名.jpg（png・webpも可）、空欄、または【要記入】にしてください",
  );
const eventFields = {
  show_on_top: bool().default(false),
  name: required(),
  target: choice(["全寮生", "役員", "寮友会として参加"]),
  attendance: choice(["必須", "任意", "要確認"]).optional(),
  summary: text(),
  photo: photo(),
  photo_alt: text(),
};
const requireAttendance = (schema) =>
  schema.refine(
    (event) => event.target !== "全寮生" || event.attendance !== undefined,
    {
      message: "対象が全寮生の行事は attendance（必須・任意・要確認）を書いてください",
      path: ["attendance"],
    },
  );
const event = requireAttendance(
  object({
    month: z
      .number({ error: "月は1〜12の数字にしてください" })
      .int("月は整数にしてください")
      .min(1, "月は1〜12にしてください")
      .max(12, "月は1〜12にしてください"),
    ...eventFields,
  }),
);
const floorRange = () =>
  object({
    start: z
      .number({ error: "開始階は数字にしてください" })
      .int("開始階は整数にしてください")
      .min(1, "開始階は1以上にしてください")
      .max(99, "開始階は99以下にしてください"),
    end: z
      .number({ error: "終了階は数字にしてください" })
      .int("終了階は整数にしてください")
      .min(1, "終了階は1以上にしてください")
      .max(99, "終了階は99以下にしてください"),
  }).refine(
    (range) => range.start <= range.end,
    "終了階は開始階以上にしてください",
  );
export const schemas = {
  site: object({
    page_descriptions: object(
      Object.fromEntries(
        ["about", "events", "faq", "contact", "residents"].map((key) => [
          key,
          text().default(""),
        ]),
      ),
    ).optional(),
    fiscal_year: z
      .number({ error: "年度は数字にしてください" })
      .int("年度は整数にしてください")
      .min(2000, "年度は2000以上にしてください"),
    last_reviewed: date(),
    x_url: url(),
    instagram_url: url(),
    dorm_page_url: url(),
    about_photo: photo().optional().default(""),
    about_photo_alt: text().optional().default(""),
    building_photo: photo().optional().default(""),
    building_photo_alt: text().optional().default(""),
    site_url: url().optional().default(""),
    page_photos: object(
      Object.fromEntries(
        ["about", "events", "faq", "contact", "residents"].map((key) => [
          key,
          object({
            photo: photo().default(""),
            alt: text().default(""),
          }).optional(),
        ]),
      ),
    ).optional(),
    hero_slides: list(
      object({
        photo: photo(),
        alt: text(),
        position: text()
          .refine(
            (v) =>
              v === "" ||
              /^(?:center|left|right|(?:100|[0-9]{1,2}(?:\.[0-9]+)?)%)(?: (?:center|top|bottom|(?:100|[0-9]{1,2}(?:\.[0-9]+)?)%))?$/.test(
                v,
              ),
            "写真の位置は center、または center 30% のように指定してください",
          )
          .optional(),
      }),
    ),
    catchphrase: required(),
    reply_guidance: required(),
  }),
  about: object({
    floors: object({ men: floorRange(), women: floorRange() }),
    committees: list(
      object({ name: required(), purpose: required(), work: required() }),
    ),
    consult: list(
      object({ topic: required(), where: required(), is_university: bool() }),
    ),
  }),
  events: object({
    events: list(event),
    other_events: list(requireAttendance(object(eventFields))),
    links: list(object({ label: required(), url: url(), show_link: bool() })),
  }),
  faq: object({
    q: required(),
    tags: list(choice(["入寮を考えている方", "寮生"])).min(
      1,
      "タグを1つ以上指定してください",
    ),
    order: z
      .number({ error: "表示順は数字にしてください" })
      .int("表示順は整数にしてください")
      .min(1, "表示順は1以上にしてください"),
    basis: url(),
  }),
  news: object({ title: required(), date: date(), draft: bool() }),
};
