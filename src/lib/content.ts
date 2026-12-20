import { marked } from "marked";
export const preview = import.meta.env.PREVIEW === "1" || import.meta.env.DEV;
export const visible = (v: unknown) =>
  preview || !/【要(?:記入|確認)】/.test(JSON.stringify(v));
export const markdown = (body: string) => {
  let html = marked.parse(body, { async: false });
  if (body.includes("## 役員になるには")) {
    html = html
      .replace("<ul>", '<ol class="officer-steps">')
      .replace("</ul>", "</ol>");
    html = html.replace(/<li>([^：<]+)：/g, "<li><strong>$1</strong>");
  }
  if (body.includes("## 寮生の1日")) {
    html = html.replace(
      /<p>([^<]*→[^<]*)<\/p>/,
      (_, text) =>
        '<ol class="day-steps">' +
        text
          .split("→")
          .map((step: string) => `<li>${step.trim()}</li>`)
          .join("") +
        "</ol>",
    );
  }
  return html;
};
export function sections(body: string) {
  return body.split(/(?=^## )/m).flatMap((section) => {
    // 見出しの直後に空行がなくても本文が消えないよう、見出しは1行だけ切り出す
    let rest = section.trim();
    let heading: string | undefined;
    if (rest.startsWith("## ")) {
      const end = rest.indexOf("\n");
      heading = end === -1 ? rest : rest.slice(0, end);
      rest = end === -1 ? "" : rest.slice(end + 1);
    }
    // 見出し自体が未記入なら、本文があっても節ごと出さない
    if (heading && !visible(heading)) return [];
    const blocks = rest.split(/\n\s*\n/).filter((b) => b.trim());
    const content = blocks.filter(visible);
    if (!content.length) return [];
    return [markdown([heading, ...content].filter(Boolean).join("\n\n"))];
  });
}
export const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
export function age(date: string) {
  return (Date.parse(today()) - Date.parse(date)) / 86400000;
}
export const monthNow = () => Number(today().slice(5, 7));
