export function initUpload() {
  const form = document.querySelector<HTMLFormElement>("#media-upload");
  if (!form || form.dataset.ready) return;
  form.dataset.ready = "true";
  const input = form.elements.namedItem("image") as HTMLInputElement;
  const status = document.querySelector<HTMLElement>("#upload-status")!;
  const preview = document.querySelector<HTMLImageElement>("#upload-preview")!;
  const result = document.querySelector<HTMLAnchorElement>("#upload-result")!;
  const button = form.querySelector<HTMLButtonElement>("button")!;
  let prepared: Blob | null = null;
  let previewUrl = "";
  let generation = 0;
  input.addEventListener("change", async () => {
    const version = ++generation;
    prepared = null;
    preview.hidden = true;
    result.hidden = true;
    URL.revokeObjectURL(previewUrl);
    const file = input.files?.[0];
    if (!file) return;
    button.disabled = true;
    status.textContent = "写真を準備しています…";
    try {
      const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      const png = [137, 80, 78, 71, 13, 10, 26, 10].every(
        (b, i) => bytes[i] === b,
      );
      const webp =
        String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
      if (!jpeg && !png && !webp)
        throw new Error("JPEG・PNG・WebPの写真を選択してください。");
      // Browser decoder applies EXIF orientation before drawing. Canvas exports only pixels.
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      const ratio = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("このブラウザでは写真を処理できません。");
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.9),
      );
      if (!blob || blob.size > 8 * 1024 * 1024)
        throw new Error("写真が大きすぎます。小さな写真を選んでください。");
      if (version !== generation) return;
      prepared = blob;
      previewUrl = URL.createObjectURL(blob);
      preview.src = previewUrl;
      preview.hidden = false;
      status.textContent =
        "写真を準備しました。プレビューを確認して送信してください。";
    } catch {
      // Never upload the original on conversion failure (including EXIF rotation failure).
      // The API independently strips metadata even for direct uploads.
      if (version === generation)
        status.textContent =
          "画像を処理できませんでした。別の写真か、スクリーンショットでお試しください。";
    } finally {
      if (version === generation) button.disabled = false;
    }
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!prepared) {
      status.textContent =
        "写真を選び、プレビューが表示されるまでお待ちください。";
      return;
    }
    button.disabled = true;
    undo.disabled = true;
    input.disabled = true;
    result.hidden = true;
    status.textContent = "送信しています。この画面でお待ちください…";
    const fields = new FormData(form);
    const password = String(fields.get("password") || "");
    fields.delete("password");
    fields.set("image", prepared, "photo.jpg");
    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        headers: { "X-Upload-Password": encodeURIComponent(password) },
        body: fields,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "更新できませんでした。");
      status.textContent = "更新しました。公開ページで写真をご確認ください。";
      (form.elements.namedItem("password") as HTMLInputElement).value = "";
      result.href = `/residents/#${fields.get("kind")}`;
      result.hidden = false;
    } catch (error) {
      status.textContent =
        error instanceof Error
          ? error.message
          : "通信できませんでした。通信状態を確認してお試しください。";
    } finally {
      button.disabled = false;
      input.disabled = false;
      undo.disabled = false;
    }
  });
  const undo = form.querySelector<HTMLButtonElement>("#undo-upload")!;
  undo.addEventListener("click", async () => {
    const password = form.elements.namedItem("password") as HTMLInputElement;
    if (!password.reportValidity()) return;
    const kind = (form.elements.namedItem("kind") as HTMLSelectElement).value;
    if (
      !confirm(
        `${kind === "menu" ? "食堂メニュー" : "学バス時刻表"}の直前の投稿を取り消します。1つ前の投稿に戻しますか？`,
      )
    )
      return;
    undo.disabled = button.disabled = true;
    status.textContent = "取り消しています…";
    try {
      const response = await fetch(`/api/upload?kind=${kind}`, {
        method: "DELETE",
        headers: { "X-Upload-Password": encodeURIComponent(password.value) },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      status.textContent = data.restored
        ? "取り消しました。1つ前の投稿に戻しました。"
        : "取り消しました。現在の投稿はありません。";
      password.value = "";
      result.href = `/residents/#${kind}`;
      result.hidden = false;
    } catch (error) {
      status.textContent =
        error instanceof Error ? error.message : "通信できませんでした。";
    } finally {
      undo.disabled = button.disabled = false;
    }
  });
  document.addEventListener(
    "astro:before-swap",
    () => {
      generation++;
      URL.revokeObjectURL(previewUrl);
    },
    { once: true },
  );
}
