export function loadMedia() {
  initMediaViewer();
  document
    .querySelectorAll<HTMLElement>("[data-media]")
    .forEach(async (section) => {
      const element = <T extends HTMLElement>(selector: string) =>
        section.querySelector<T>(selector)!;
      try {
        const response = await fetch(`/api/media/${section.dataset.media}`, {
          cache: "no-store",
        });
        if (!response.ok) {
          await response.body?.cancel();
          throw new Error();
        }
        const media = await response.json();
        if (
          typeof media.url !== "string" ||
          !media.url.startsWith(`/api/image/images/${section.dataset.media}/`)
        )
          throw new Error();
        const image = element<HTMLImageElement>("[data-image]");
        const date = new Date(media.uploadedAt);
        const dateText = Number.isNaN(date.getTime())
          ? ""
          : date.toLocaleDateString("ja-JP", {
              timeZone: "Asia/Tokyo",
              month: "long",
              day: "numeric",
            });
        image.alt = `${dateText ? dateText + "更新の" : ""}${section.dataset.media === "menu" ? "食堂メニュー" : "学バス時刻表"}（掲示の写真）${media.note ? "：" + media.note : ""}`;
        const link = element<HTMLAnchorElement>("[data-image-link]");
        link.dataset.imageUrl = media.url;
        if (
          Number.isInteger(media.width) &&
          media.width > 0 &&
          Number.isInteger(media.height) &&
          media.height > 0
        ) {
          image.width = media.width;
          image.height = media.height;
          link.hidden = false;
        }
        await new Promise<void>((resolve, reject) => {
          image.onload = () => {
            image.width = image.naturalWidth;
            image.height = image.naturalHeight;
            resolve();
          };
          image.onerror = reject;
          image.src = media.url;
        });
        link.hidden = false;
        element("[data-status]").hidden = true;
        const note = element("[data-note]");
        note.textContent = media.note;
        note.hidden = !media.note;
        if (!Number.isNaN(date.getTime())) {
          const updated = element("[data-updated]");
          updated.textContent = `${dateText}（${date.toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", weekday: "short" })}）更新`;
          updated.hidden = false;
          element("[data-stale]").hidden =
            section.dataset.media !== "menu" ||
            Date.now() - date.getTime() < 8 * 86400000;
        }
      } catch {
        element("[data-image-link]").hidden = true;
        element("[data-status]").textContent =
          "現在表示できません。公式Instagramを確認してください";
        element("[data-status]").hidden = false;
      }
    });
}

function initMediaViewer() {
  const dialog = document.querySelector<HTMLDialogElement>("#media-viewer");
  if (!dialog) return;
  document
    .querySelectorAll<HTMLAnchorElement>("[data-image-link]")
    .forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        const source = link.querySelector("img")!;
        const image = dialog.querySelector("img")!;
        image.src = source.src;
        image.alt = source.alt;
        dialog.showModal();
        document.documentElement.classList.add("media-viewing");
      });
    });
  const unlock = () =>
    document.documentElement.classList.remove("media-viewing");
  dialog.addEventListener("close", unlock);
  document.addEventListener(
    "astro:before-swap",
    () => {
      dialog.close();
      unlock();
    },
    { once: true },
  );
}
