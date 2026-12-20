export function initHome(signal: AbortSignal) {
  if (!document.querySelector(".dynamic-hero")) return;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const desktop = window.matchMedia("(min-width: 1024px)");
  const hero = document.querySelector<HTMLElement>(".dynamic-hero")!;
  const slides = [...hero.querySelectorAll<HTMLImageElement>(".hero-slide")];
  const indicators = [
    ...hero.querySelectorAll<HTMLButtonElement>("[data-slide]"),
  ];
  const pause = hero.querySelector<HTMLButtonElement>(".hero-pause")!;
  let current = 0;
  let paused = false;
  let timer: number | undefined;
  let preloadTimer: number | undefined;
  function loadSlide(index: number) {
    const slide = slides[index];
    if (!slide || slide.getAttribute("src")) return;
    slide.srcset = slide.dataset.srcset!;
    slide.src = slide.dataset.src!;
  }
  function show(index: number) {
    if (motion.matches) index = 0;
    current = index;
    slides.forEach((slide, i) => {
      slide.classList.toggle("is-active", i === index);
      slide.setAttribute("aria-hidden", String(i !== index));
      indicators[i].setAttribute("aria-pressed", String(i === index));
    });
  }
  function schedule() {
    clearInterval(timer);
    clearTimeout(preloadTimer);
    hero.style.setProperty("--play-state", paused ? "paused" : "running");
    slides.forEach((slide) => {
      slide.style.animationPlayState = paused ? "paused" : "running";
    });
    pause.textContent = paused ? "再生" : "一時停止";
    pause.setAttribute("aria-pressed", String(paused));
    indicators.forEach((button) => {
      button.disabled = motion.matches;
    });
    pause.disabled = motion.matches || slides.length < 2;
    if (motion.matches) show(0);
    if (!paused && !motion.matches && !document.hidden && slides.length > 1) {
      preloadTimer = window.setTimeout(
        () => loadSlide((current + 1) % slides.length),
        5500,
      );
      timer = window.setInterval(() => {
        const next = (current + 1) % slides.length;
        if (slides[next].complete && slides[next].naturalWidth) show(next);
        schedule();
      }, 7000);
    }
  }
  hero.querySelector<HTMLElement>(".hero-controls")!.hidden = slides.length < 2;
  // 押した写真が読み込めてから切り替える（読み込み前・失敗時は今の写真を出したまま）
  let requested = -1;
  indicators.forEach((button, index) =>
    button.addEventListener("click", () => {
      loadSlide(index);
      requested = index;
      const slide = slides[index];
      const ready = () => slide.complete && slide.naturalWidth > 0;
      if (ready()) {
        show(index);
      } else {
        slide.addEventListener(
          "load",
          () => {
            if (requested === index && ready()) show(index);
          },
          { once: true },
        );
      }
      schedule();
    }),
  );
  pause.addEventListener("click", () => {
    paused = !paused;
    schedule();
  });
  // Keyboard focus stops automatic changes until the visitor explicitly resumes.
  hero.querySelector(".hero-controls")!.addEventListener("focusin", (event) => {
    if (event.target === pause) return;
    paused = true;
    schedule();
  });
  document.addEventListener("visibilitychange", schedule, { signal });
  schedule();

  const paragraph = document.querySelector(".home-about > div > div p");
  if (
    paragraph &&
    paragraph.childNodes.length === 1 &&
    paragraph.firstChild?.nodeType === Node.TEXT_NODE
  ) {
    const sentences = (paragraph.textContent ?? "").match(/[^。]+。?/g) ?? [];
    paragraph.replaceChildren(
      ...sentences.map((sentence, index) => {
        const span = document.createElement("span");
        span.className = "about-line";
        span.style.transitionDelay = `${index * 160}ms`;
        span.textContent = sentence;
        return span;
      }),
    );
  }
  const revealTargets = document.querySelectorAll<HTMLElement>(
    ".about-line, .home-about > .photo",
  );
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return;
        target.classList.remove("line-pending", "curtain-pending");
        target
          .querySelectorAll(".curtain-pending")
          .forEach((el) => el.classList.remove("curtain-pending"));
        observer.unobserve(target);
      });
    },
    { threshold: 0.15 },
  );
  if (!motion.matches) {
    document.body.classList.add("motion-ready");
    revealTargets.forEach((target) => {
      if (target.getBoundingClientRect().top < innerHeight) return;
      target.classList.add(
        target.matches("img") ? "curtain-pending" : "line-pending",
      );
      observer.observe(target.matches("img") ? target.parentElement! : target);
    });
  }
  const year = document.querySelector<HTMLElement>(".home-year")!;
  const track = document.querySelector<HTMLElement>("#year-track")!;
  const figures = [...track.querySelectorAll<HTMLElement>("figure")];
  const month = document.querySelector<HTMLElement>(".year-month")!;
  const building = document.querySelector<HTMLElement>(
    ".building-photo-band > .photo",
  );
  const arcs = document.querySelector<SVGElement>(".entrances > .brand-arcs");
  const marquee = [...document.querySelectorAll<HTMLElement>("[data-marquee]")];
  let queued = false;
  let lastY = scrollY;
  let lastTime = performance.now();
  let marqueeOffset = 0;
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  const pinned = () =>
    desktop.matches &&
    !motion.matches &&
    year.classList.contains("has-year-photos");
  function configure() {
    year.classList.toggle("year-enabled", pinned());
    year.style.setProperty(
      "--year-height",
      `${innerHeight + Math.max(0, track.scrollWidth - track.clientWidth)}px`,
    );
    if (!pinned()) track.scrollLeft = 0;
    update();
  }
  function update() {
    queued = false;
    const y = scrollY;
    const now = performance.now();
    const delta = y - lastY;
    const velocity = Math.min(
      3,
      Math.abs(delta) / Math.max(16, now - lastTime),
    );
    lastY = y;
    lastTime = now;
    if (pinned()) {
      const distance = Math.max(0, track.scrollWidth - track.clientWidth);
      track.scrollLeft =
        clamp(-year.getBoundingClientRect().top / Math.max(1, distance)) *
        distance;
    }
    const max = track.scrollWidth - track.clientWidth;
    const progress = max > 0 ? track.scrollLeft / max : 0;
    year.style.setProperty("--year-progress", String(progress));
    const nearest = figures.reduce(
      (best, item) =>
        Math.abs(item.offsetLeft - track.offsetLeft - track.scrollLeft) <
        Math.abs(best.offsetLeft - track.offsetLeft - track.scrollLeft)
          ? item
          : best,
      figures[0],
    );
    if (nearest)
      month.textContent =
        nearest.querySelector("figcaption span")?.textContent ?? "";
    if (motion.matches) return;
    marqueeOffset += delta * (0.16 + velocity * 0.1);
    marquee.forEach((row) => {
      row.style.transform = `translate3d(${-(marqueeOffset % innerWidth) * Number(row.dataset.marquee)}px,0,0)`;
    });
    if (building) {
      const rect = building.parentElement!.getBoundingClientRect();
      if (rect.bottom > 0 && rect.top < innerHeight)
        building.style.transform = `translate3d(0,${(clamp((innerHeight - rect.top) / (innerHeight + rect.height)) - 0.5) * rect.height * 0.16}px,0)`;
    }
    if (arcs) {
      const rect = arcs.parentElement!.getBoundingClientRect();
      const progress = clamp(
        (innerHeight - rect.top) / (innerHeight + rect.height),
      );
      arcs.style.transform = `rotate(${progress * 100}deg)`;
      arcs.querySelectorAll("path").forEach((path) => {
        path.style.animation = "none";
        path.style.strokeDashoffset = String(1 - progress);
      });
    }
  }
  function requestUpdate() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  }
  window.addEventListener("scroll", requestUpdate, { passive: true, signal });
  track.addEventListener("scroll", requestUpdate, { passive: true, signal });
  window.addEventListener("resize", configure, { signal });
  motion.addEventListener(
    "change",
    () => {
      schedule();

      revealTargets.forEach((target) =>
        target.classList.remove("line-pending", "curtain-pending"),
      );
      configure();
    },
    { signal },
  );
  function advance(direction: number) {
    const step =
      (figures[1]?.offsetLeft ?? track.clientWidth) -
      (figures[0]?.offsetLeft ?? 0);
    if (pinned())
      window.scrollBy({ top: direction * step, behavior: "smooth" });
    else
      track.scrollBy({
        left: direction * step,
        behavior: motion.matches ? "instant" : "smooth",
      });
  }
  document
    .querySelectorAll<HTMLButtonElement>("[data-scroll]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        advance(Number(button.dataset.scroll)),
      ),
    );
  track.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      advance(event.key === "ArrowRight" ? 1 : -1);
    }
  });
  configure();

  signal.addEventListener("abort", () => {
    clearInterval(timer);
    clearTimeout(preloadTimer);
    observer.disconnect();
  });
}
