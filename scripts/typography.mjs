import { parse, serialize } from "parse5";
import { loadDefaultJapaneseParser } from "budoux";
import fs from "node:fs/promises";
import path from "node:path";
const parser = loadDefaultJapaneseParser();
const targets = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "li",
  "dt",
  "dd",
  "figcaption",
  "summary",
]);
const excluded = new Set([
  "title",
  "script",
  "style",
  "code",
  "pre",
  "textarea",
  "noscript",
]);
export async function typography(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await typography(file);
    else if (entry.name.endsWith(".html")) {
      const document = parse(await fs.readFile(file, "utf8"));
      function walk(node, active = false) {
        if (excluded.has(node.tagName)) return;
        active ||= targets.has(node.tagName);
        if (!node.childNodes) return;
        const children = [];
        for (const child of node.childNodes) {
          if (
            active &&
            child.nodeName === "#text" &&
            /[\u3000-\u9fff]/.test(child.value)
          ) {
            const phrases = parser.parse(child.value);
            phrases.forEach((phrase, index) => {
              if (index)
                children.push({
                  nodeName: "wbr",
                  tagName: "wbr",
                  attrs: [],
                  namespaceURI: "http://www.w3.org/1999/xhtml",
                  childNodes: [],
                  parentNode: node,
                });
              children.push({
                nodeName: "#text",
                value: phrase,
                parentNode: node,
              });
            });
          } else {
            walk(child, active);
            children.push(child);
          }
        }
        node.childNodes = children;
      }
      walk(document);
      await fs.writeFile(file, serialize(document));
    }
  }
}
