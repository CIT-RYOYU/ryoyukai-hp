import { initHome } from "./home";
import { updateCalendar } from "./calendar";

let scope: AbortController | undefined;
export function initPage() {
  scope?.abort();
  scope = new AbortController();
  const { signal } = scope;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const header = document.querySelector<HTMLElement>(".header")!;
  const toggle = document.querySelector<HTMLButtonElement>("#menu-toggle")!;
  const nav = document.querySelector<HTMLElement>("#navigation")!;
  function menu(open: boolean) {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "閉じる" : "メニュー";
    document.body.classList.toggle("menu-open", open);
    document.querySelector<HTMLElement>("main")!.inert = open;
    document.querySelector<HTMLElement>("footer")!.inert = open;
  }
  menu(false);
  nav.querySelectorAll("a").forEach((a) => {
    a.removeAttribute("aria-current");
    if (a.pathname.replace(/\/$/, "") === location.pathname.replace(/\/$/, ""))
      a.setAttribute("aria-current", "page");
    a.addEventListener("click", () => menu(false), { signal });
  });
  toggle.addEventListener(
    "click",
    () => menu(toggle.getAttribute("aria-expanded") !== "true"),
    { signal },
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (!document.body.classList.contains("menu-open")) return;
      if (e.key === "Escape") {
        menu(false);
        toggle.focus();
      }
      if (e.key === "Tab") {
        const first = document.querySelector<HTMLElement>(".identity")!;
        const last = nav.querySelector("a:last-child") as HTMLElement;
        if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      }
    },
    { signal },
  );
  matchMedia("(min-width:1200px)").addEventListener(
    "change",
    () => menu(false),
    { signal },
  );
  const openQuestion = () => {
    const question = document.getElementById(location.hash.slice(1));
    if (question instanceof HTMLDetailsElement) question.open = true;
  };
  openQuestion();
  window.addEventListener("hashchange", openQuestion, { signal });
  updateCalendar(signal);
  initHome(signal);

  // Reuse source prose; enhance lists only after the complete content is present.
  document
    .querySelectorAll<HTMLElement>("#officers ul")
    .forEach((list) => list.classList.add("story-track"));
  const stories = [...document.querySelectorAll<HTMLElement>(".story-track")];
  stories.forEach((track) => {
    track.tabIndex = 0;
    track.setAttribute("role", "region");
    track.setAttribute("aria-label", "役員になるには");
    const wrap = document.createElement("div");
    wrap.className = "story-scroll";
    track.before(wrap);
    wrap.append(track);
    track.addEventListener(
      "keydown",
      (e) => {
        if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
        e.preventDefault();
        const distance =
          (e.key === "ArrowRight" ? 1 : -1) * track.clientWidth * 0.7;
        if (wrap.classList.contains("story-pinned"))
          window.scrollBy({ top: distance, behavior: "smooth" });
        else
          track.scrollBy({
            left: distance,
            behavior: motion.matches ? "instant" : "smooth",
          });
      },
      { signal },
    );
  });
  const reveal = new IntersectionObserver(
    (entries) =>
      entries.forEach(({ target, isIntersecting }) => {
        if (isIntersecting) {
          target.classList.remove("page-pending");
          target
            .querySelectorAll(".page-pending")
            .forEach((el) => el.classList.remove("page-pending"));
          target.classList.add("is-revealed");
          reveal.unobserve(target);
        }
      }),
    { threshold: 0.08 },
  );
  document
    .querySelectorAll<HTMLElement>(".work-list > div, .event .photo")
    .forEach((el) => {
      if (!motion.matches && el.getBoundingClientRect().top > innerHeight)
        el.classList.add("page-pending");
      // A fully clipped image has no intersection area: observe its unclipped article.
      reveal.observe(el.matches(".event .photo") ? el.closest(".event")! : el);
    });
  const restore = () =>
    document
      .querySelectorAll(".page-pending")
      .forEach((el) => el.classList.remove("page-pending"));
  motion.addEventListener(
    "change",
    () => {
      restore();
      configure();
    },
    { signal },
  );

  const tabs = document.querySelector<HTMLElement>(".tabs");
  const underline = (button: HTMLElement) => {
    tabs?.style.setProperty("--tab-x", `${button.offsetLeft}px`);
    tabs?.style.setProperty("--tab-width", `${button.offsetWidth}px`);
  };
  document
    .querySelectorAll<HTMLButtonElement>("[data-tag]")
    .forEach((button) => {
      button.addEventListener(
        "click",
        () => {
          document
            .querySelectorAll("[data-tag]")
            .forEach((b) =>
              b.setAttribute("aria-pressed", String(b === button)),
            );
          underline(button);
          document
            .querySelectorAll<HTMLDetailsElement>("[data-tags]")
            .forEach((d) => {
              d.hidden =
                button.dataset.tag !== "すべて" &&
                !d.dataset.tags!.split(",").includes(button.dataset.tag!);
              if (!d.hidden && !motion.matches)
                d.animate(
                  [
                    { opacity: 0, transform: "translateY(8px)" },
                    { opacity: 1, transform: "none" },
                  ],
                  { duration: 250 },
                );
            });
        },
        { signal },
      );
    });
  document
    .querySelectorAll<HTMLDetailsElement>("#questions details")
    .forEach((details) => {
      const summary = details.querySelector("summary")!;
      let animation: Animation | undefined;
      summary.addEventListener(
        "click",
        (event) => {
          if (motion.matches) return;
          event.preventDefault();
          const start = details.getBoundingClientRect().height;
          const opening = !details.open || details.dataset.closing === "true";
          animation?.cancel();
          details.dataset.closing = String(!opening);
          details.open = true;
          const end = opening
            ? details.scrollHeight
            : summary.getBoundingClientRect().height;
          details.style.overflow = "hidden";
          animation = details.animate(
            { height: [`${start}px`, `${end}px`] },
            { duration: 280, easing: "ease-out" },
          );
          animation.onfinish = () => {
            details.open = opening;
            details.style.overflow = "";
            delete details.dataset.closing;
            animation = undefined;
          };
        },
        { signal },
      );
      signal.addEventListener("abort", () => animation?.cancel());
    });
  const anchors = [
    ...document.querySelectorAll<HTMLAnchorElement>(
      ".page-toc a, .month-nav a",
    ),
  ];
  const timeline = document.querySelector<HTMLElement>(".timeline");
  const photo = document.querySelector<HTMLElement>(".page-title > .photo");
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  let queued = false;
  function update() {
    queued = false;
    if (signal.aborted) return;
    header.classList.toggle("is-scrolled", scrollY > 40);
    let active = anchors[0];
    anchors.forEach((a) => {
      if (
        (document.querySelector(a.hash)?.getBoundingClientRect().top ??
          Infinity) <=
        innerHeight * 0.4
      )
        active = a;
    });
    timeline
      ?.querySelectorAll<HTMLElement>("section[data-month]")
      .forEach((section) => {
        if (section.getBoundingClientRect().top <= innerHeight * 0.4) {
          active =
            anchors.find((a) => a.dataset.month === section.dataset.month) ||
            active;
        }
      });
    anchors.forEach((a) => {
      a.classList.toggle("is-reading", a === active);
      if (a === active) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
    if (motion.matches) return;
    if (timeline)
      timeline.style.setProperty(
        "--timeline-progress",
        String(
          clamp(
            (innerHeight * 0.6 - timeline.getBoundingClientRect().top) /
              timeline.offsetHeight,
          ),
        ),
      );
    if (photo)
      photo.style.transform = `translate3d(0,${Math.min(scrollY * 0.18, 180)}px,0) scale(1.12)`;
    stories.forEach((track) => {
      const wrap = track.parentElement!;
      if (wrap.classList.contains("story-pinned")) {
        const distance = track.scrollWidth - track.clientWidth;
        track.scrollLeft =
          clamp(-wrap.getBoundingClientRect().top / Math.max(1, distance)) *
          distance;
      }
    });
  }
  function configure() {
    stories.forEach((track) => {
      const wrap = track.parentElement!;
      const pinned = innerWidth >= 1024 && !motion.matches;
      wrap.classList.toggle("story-pinned", pinned);
      wrap.style.height = pinned
        ? `${innerHeight + track.scrollWidth - track.clientWidth}px`
        : "";
    });
    const button = tabs?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (button) underline(button);
    update();
  }
  window.addEventListener(
    "scroll",
    () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true, signal },
  );
  window.addEventListener("resize", configure, { signal });
  configure();
  document.fonts.ready.then(() => {
    if (!signal.aborted) configure();
  });
  signal.addEventListener("abort", () => {
    reveal.disconnect();
    restore();
  });
  document.addEventListener("astro:before-swap", () => scope?.abort(), {
    once: true,
    signal,
  });
}
