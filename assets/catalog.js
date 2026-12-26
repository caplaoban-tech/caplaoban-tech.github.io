/* Cap Laoban — каталог «Все компании»: одна таблица по всем эмитентам сайта с фильтром по теме и сортировкой.
   Данные: data/companies.json (вердикт, дата разбора), data/themes.json (темы), data/briefs.json (короткие разборы),
   data/latest.json (последний вышедший отчёт и флаг «новее разбора»), data/<страница>.json → quarters_page (кварталы).
   Новых чисел нет: вердикт, даты и подписи — как в данных. Тема — из адреса (#nickel), как на главной. */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const ver = `?v=${Date.now() / 36e5 | 0}`;
  const get = f => fetch(`/data/${f}${ver}`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const seg = u => { const v = String(u || "").replace(/^\/+|\/+$/g, ""); return /^[A-Za-z0-9_-]+$/.test(v) ? v : null; };
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const fmtD = s => ISO.test(s || "") ? s.slice(8, 10) + "." + s.slice(5, 7) + "." + s.slice(0, 4) : "";
  const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? b : c;
  const TONE = { good: 0, warn: 1, bad: 2 };

  let ROWS = [], THEMES = [], SORT = "date", LATEST_OK = true, THEME = "all";
  const SORTS = {
    date: (a, b) => (b.date || "").localeCompare(a.date || "") || a.ticker.localeCompare(b.ticker),
    verdict: (a, b) => a.rank - b.rank || (a.verdict || "").localeCompare(b.verdict || "", "ru") || a.ticker.localeCompare(b.ticker),
    report: (a, b) => (b.repDate || "").localeCompare(a.repDate || "") || a.ticker.localeCompare(b.ticker),
    ticker: (a, b) => a.ticker.localeCompare(b.ticker, "ru", { numeric: true })
  };
  // тема — из адреса; якорь не темы (#how) тему не сбрасывает, пустой адрес и #all — «Все»
  const shown = () => { const have = new Set(ROWS.map(r => r.theme)); return THEMES.filter(t => have.has(t.id)); };
  const readHash = () => { const h = (location.hash || "").slice(1); if (!h || h === "all") THEME = "all"; else if (shown().some(t => t.id === h)) THEME = h; };
  const cur = () => THEME;

  function drawTabs() {
    const box = $("cat-tabs"), focused = box.contains(document.activeElement) ? document.activeElement.getAttribute("href") : null;
    const tabs = [{ id: "all", name: "Все" }].concat(shown());
    box.innerHTML = tabs.map(t => `<a href="#${esc(t.id)}" class="tab${cur() === t.id ? " on" : ""}"${cur() === t.id ? ' aria-current="true"' : ""}>${esc(t.name)}</a>`).join("");
    if (focused) { const a = [...box.querySelectorAll("a")].find(x => x.getAttribute("href") === focused); if (a) a.focus(); }
  }
  function drawSort() {
    for (const b of document.querySelectorAll("[data-sort]")) {
      const on = b.dataset.sort === SORT;
      if (b.tagName === "BUTTON" && !b.closest("th")) b.setAttribute("aria-pressed", on);
      const th = b.closest("th");
      if (th) { if (on) th.setAttribute("aria-sort", SORT === "verdict" ? "other" : SORT === "ticker" ? "ascending" : "descending"); else th.removeAttribute("aria-sort"); }
    }
  }
  // короткий разбор последнего отчёта: из latest.json (site_results.py ставит brief, когда отчёт новее подробного разбора),
  // а у компаний без подробного разбора — короткий разбор того же периода, вышедший не раньше отчёта
  function briefOf(l, b, noDetailed) {
    if (l && l.brief && ISO.test(l.brief.date || "") && /^\/briefs\/[A-Za-z0-9_-]+\/\d{4}-\d{2}-\d{2}\/$/.test(l.brief.url || "")) return l.brief;
    const okUrl = b && /^\/?briefs\/[A-Za-z0-9_-]+\/$/.test(b.url || "") && ISO.test(b.date || "");
    if (!noDetailed || !okUrl) return null;
    const arch = "/" + b.url.replace(/^\/+/, "") + b.date + "/";   // датированный архив: /briefs/<тикер>/ перезапишет следующий разбор
    if (!l) return { date: b.date, url: arch, period: b.period, untracked: true };
    if (b.period === l.period && ISO.test(l.date || "") && b.date >= l.date) return { date: b.date, url: arch };
    return null;
  }
  function row(r) {
    const name = r.url ? `<a class="cat-co" href="/${esc(r.url)}/"><span class="tk">${esc(r.ticker)}</span><span class="nm">${esc(r.name)}</span></a>`
      : `<span class="cat-co"><span class="tk soon">${esc(r.ticker)}</span><span class="nm">${esc(r.name)}</span></span>`;
    const verdict = r.verdict ? `<span class="chip ${esc(TONE[r.tone] != null ? r.tone : "mute")}">${esc(r.verdict)}</span>`
      : `<span class="chip mute">${r.soon && !r.brief ? "разбор скоро" : "только короткий разбор"}</span>`;
    const short = r.repBrief ? `<span class="cat-sub">${r.date && r.repDate && r.repDate > r.date ? "новее подробного разбора; " : ""}<a href="${esc(r.repBrief.url)}">разобран коротко ${esc(fmtD(r.repBrief.date))}</a></span>` : "";
    const rep = r.repPeriod ? `${esc(r.repPeriod)}${r.repDate ? `<br><span class="num">${esc(fmtD(r.repDate))}</span>` : ""}${r.newer ? ` <span class="chip warn">новее разбора</span>` : short}`
      : !LATEST_OK ? `<span class="muted">нет данных</span>`
      : r.repBrief && r.repBrief.untracked ? `<span class="muted">не отслеживается</span><span class="cat-sub"><a href="${esc(r.repBrief.url)}">короткий разбор за ${esc(r.repBrief.period || "период")} от ${esc(fmtD(r.repBrief.date))}</a></span>`
      : !LATEST_OK ? `<span class="muted">нет данных</span>` : `<span class="muted">не отслеживается</span>`;
    const links = [];
    if (r.url) links.push(`<a href="/${esc(r.url)}/">разбор</a>`);
    if (r.brief) links.push(`<a href="/${esc(r.brief)}">короткий разбор</a>`);
    if (r.quarters) links.push(`<a href="/${esc(r.url)}/${esc(r.quarters)}">кварталы</a>`);
    return `<tr role="row"><td role="cell" class="c-co">${name}${r.sector ? `<span class="cat-sub">${esc(r.sector)}</span>` : ""}</td>` +
      `<td role="cell" class="c-v">${verdict}</td>` +
      `<td role="cell" class="c-d"><span class="cat-lbl">Разбор</span>${r.date ? `<span class="num">${esc(fmtD(r.date))}</span>` : `<span class="muted">подробного нет</span>`}</td>` +
      `<td role="cell" class="c-r"><span class="cat-lbl">Последний отчёт</span>${rep}</td>` +
      `<td role="cell" class="c-l">${links.join('<span aria-hidden="true"> · </span>')}</td></tr>`;
  }
  function draw() {
    const t = cur(), list = ROWS.filter(r => t === "all" || r.theme === t).sort(SORTS[SORT]);
    $("cat-body").innerHTML = list.map(row).join("") || `<tr role="row"><td role="cell" colspan="5" class="note">В этой теме компаний пока нет.</td></tr>`;
    const n = list.length, cnt = f => list.filter(f).length;
    const parts = [`${n} ${plural(n, "компания", "компании", "компаний")}`];
    if (!LATEST_OK) parts.push("сведения о свежих отчётах не загрузились");
    else if (n) {
      const newer = cnt(r => r.newer), short = cnt(r => r.repBrief && !r.repBrief.untracked), none = cnt(r => !r.repPeriod);
      const comparable = cnt(r => r.date && r.repDate);
      if (newer) parts.push(`отчёт новее подробного разбора: ${newer}`);
      else if (comparable) parts.push("неразобранных свежих отчётов нет");
      if (short) parts.push(`свежий отчёт разобран только коротко: ${short}`);
      if (none) parts.push(`свежесть отчёта не отслеживается: ${none}`);
    }
    $("cat-sum").textContent = parts.join(" · ") + ".";
    drawTabs(); drawSort();
  }

  document.addEventListener("click", e => {
    const b = e.target.closest("[data-sort]");
    if (!b || !SORTS[b.dataset.sort]) return;
    SORT = b.dataset.sort; if (ROWS.length) draw();
  });
  window.addEventListener("hashchange", () => { if (ROWS.length) { readHash(); draw(); } });

  Promise.all([
    get("companies.json"),
    get("themes.json").catch(() => []),
    get("briefs.json").catch(() => []),
    get("latest.json").catch(() => { LATEST_OK = false; return {}; })
  ]).then(([C, T, B, L]) => {
    if (!Array.isArray(C)) throw new Error("companies");
    THEMES = Array.isArray(T) ? T : [];
    B = Array.isArray(B) ? B : [];
    const LC = (L && L.companies) || {};
    C = C.filter(c => c && c.ticker && !c.draft && c.kind !== "report");
    // компании только с коротким разбором (их нет в companies.json) — тоже в каталог
    const known = new Set(C.map(c => String(c.ticker)));
    for (const b of B) if (b && b.ticker && !b.draft && !known.has(String(b.ticker))) { known.add(String(b.ticker)); C.push({ ticker: b.ticker, name: b.name, soon: true, briefOnly: true }); }
    return Promise.all(C.map(c => {
      const s = c.soon ? null : seg(c.url);
      return (s ? get(`${s}.json`).catch(() => null) : Promise.resolve(null)).then(d => {
        const b = B.find(x => x && x.ticker === c.ticker && !x.draft), l = LC[c.ticker] || null;
        const th = THEMES.find(x => (x.tickers || []).includes(c.ticker));
        const q = d && typeof d.quarters_page === "string" && /^[a-z0-9_-]+\/$/i.test(d.quarters_page) ? d.quarters_page : null;
        return {
          ticker: String(c.ticker), name: c.name || "", sector: c.sector || "", url: s,
          verdict: c.soon ? null : c.verdict || null, tone: c.tone, rank: c.soon || !c.verdict ? 9 : (TONE[c.tone] ?? 5),
          date: ISO.test(c.updated || "") ? c.updated : null,
          theme: th ? th.id : "other",
          brief: b && /^\/?briefs\/[A-Za-z0-9_-]+\/$/.test(b.url || "") ? b.url.replace(/^\/+/, "") : null,
          quarters: s ? q : null,
          repPeriod: l && l.period ? l.period : null, repDate: l && ISO.test(l.date || "") ? l.date : null,
          newer: !!(l && l.newer),
          repBrief: briefOf(l, b, !!(c.soon || !ISO.test(c.updated || ""))), soon: !!c.soon
        };
      });
    }));
  }).then(rows => { ROWS = rows; readHash(); draw(); })
    .catch(() => { $("cat-sum").textContent = "Не удалось загрузить список компаний. Обновите страницу."; $("cat-body").innerHTML = ""; });
})();
