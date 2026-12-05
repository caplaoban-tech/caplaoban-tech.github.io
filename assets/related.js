/* Cap Laoban — «Ещё в теме на сайте»: на странице компании ссылки на соседей по теме главной.
   Данные: data/themes.json (тема → тикеры), data/companies.json (подробные разборы), data/briefs.json (короткие).
   Новых чисел нет: только название, тикер и уже опубликованный вердикт. Ошибка загрузки — блок просто не появляется. */
(function () {
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const seg = location.pathname.split("/").filter(Boolean)[0] || "";
  if (!seg) return;
  const ver = `?v=${Date.now() / 36e5 | 0}`;
  const get = f => fetch(`/data/${f}${ver}`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  // только свои относительные пути: буквы, цифры, «/», «-», «_», «.»; иначе ссылки не будет
  const path = u => { const v = String(u || "").replace(/^\/+/, ""); return /^[A-Za-z0-9._\/-]+$/.test(v) && !v.includes("..") ? "/" + v : null; };
  const TONES = ["good", "warn", "bad", "mute"];
  Promise.all([get("themes.json"), get("companies.json"), get("briefs.json").catch(() => [])]).then(([T, C, B]) => {
    if (!Array.isArray(T) || !Array.isArray(C) || !Array.isArray(B)) return;
    C = C.filter(c => c && c.ticker && !c.draft && c.kind !== "report");
    B = B.filter(b => b && b.ticker && b.url && !b.draft);
    const me = C.find(c => path(c.url) && path(c.url).split("/")[1] === seg);
    if (!me) return;
    const theme = T.find(t => t && Array.isArray(t.tickers) && t.tickers.includes(me.ticker));
    if (!theme) return;
    const items = [...new Set(theme.tickers)].filter(t => t !== me.ticker).map(t => {
      const c = C.find(x => x.ticker === t), b = B.find(x => x.ticker === t);
      if (c && path(c.url)) return { t, name: c.name, href: path(c.url), chip: c.verdict, tone: TONES.includes(c.tone) ? c.tone : "mute" };
      if (b && path(b.url)) return { t, name: b.name, href: path(b.url), chip: "короткий разбор", tone: "mute" };
      return null;
    }).filter(Boolean);
    if (!items.length) return;
    const box = document.createElement("nav");
    box.className = "panel related";
    box.setAttribute("aria-label", "Другие компании темы на сайте");
    box.innerHTML = `<h2>Ещё в теме «${esc(theme.name)}»</h2><ul>` +
      items.map(i => `<li><a href="${esc(i.href)}"><span class="num">${esc(i.t)}</span><span class="rn">${esc(i.name)}</span><span class="chip ${i.tone}">${esc(i.chip)}</span></a></li>`).join("") +
      `</ul><a class="note" href="/#${esc(theme.id)}">Все разборы темы на главной →</a>`;
    const peers = document.getElementById("peers"), main = document.querySelector("main");
    if (peers && peers.parentNode) peers.after(box); else if (main) main.appendChild(box);
  }).catch(() => {});
})();
