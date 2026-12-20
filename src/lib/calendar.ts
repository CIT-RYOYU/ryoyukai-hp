export function updateCalendar(signal?: AbortSignal) {
  const refresh = () => {
    const day = new Date().toLocaleDateString("sv-SE", {
      timeZone: "Asia/Tokyo",
    });
    const month = Number(day.slice(5, 7));
    document.querySelectorAll<HTMLElement>("[data-date]").forEach((el) => {
      const age = (Date.parse(day) - Date.parse(el.dataset.date!)) / 86400000;
      el.hidden = age > 60 || age < 0;
    });
    const news = document.querySelector<HTMLElement>("#news");
    if (news) news.hidden = !news.querySelector("[data-date]:not([hidden])");
    const upcoming = document.querySelector("#upcoming");
    if (upcoming) {
      const entries = Array.from(
        upcoming.querySelectorAll<HTMLElement>("[data-month]"),
      );
      entries
        .sort(
          (a, b) =>
            ((Number(a.dataset.month) - month + 12) % 12) -
            ((Number(b.dataset.month) - month + 12) % 12),
        )
        .forEach((el, i) => {
          el.hidden = i > 2;
          el.classList.toggle("next-event-month", i === 0);
          upcoming.insertBefore(el, upcoming.lastElementChild);
        });
    }
  };
  refresh();
  const timer = window.setInterval(refresh, 60000);
  signal?.addEventListener("abort", () => clearInterval(timer));
  document.addEventListener("visibilitychange", refresh, { signal });
}
