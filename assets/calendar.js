/* Cap Laoban — «Что ждём»: сроки и события из блоков «Что ждём» всех опубликованных разборов, по месяцам.
   Данные: data/companies.json (какие разборы опубликованы) и data/<страница>.json → triggers[] {when, text}.
   Новых чисел нет: текст и срок выводятся как в разборе, рядом — дата разбора. Прошедшие сроки скрываются. */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const plain = s => esc(s).replace(/\{\{[a-z0-9_]+\|([^}]+)\}\}/gi, "$1");
  const ver = `?v=${Date.now() / 36e5 | 0}`;
  const get = f => fetch(`/data/${f}${ver}`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const seg = u => { const v = String(u || "").replace(/^\/+|\/+$/g, ""); return /^[A-Za-z0-9_-]+$/.test(v) ? v : null; };

  const MON = ["январ[ьяе]", "феврал[ьяе]", "март[ае]?", "апрел[ьяе]", "ма[йяе]", "июн[ьяе]", "июл[ьяе]", "август[ае]?", "сентябр[ьяе]", "октябр[ьяе]", "ноябр[ьяе]", "декабр[ьяе]"];
  const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
  const QM = { I: 0, II: 3, III: 6, IV: 9 };
  const day = (y, m, d) => { const t = new Date(y, m, d); return t.getMonth() === ((m % 12) + 12) % 12 ? t : null; };
  const monthEnd = (y, m) => new Date(y, m + 1, 0);
  // точки даты в тексте срока, по порядку; y = null, если год не указан
  const D = "[–—-]";
  let RX = null;  // старый браузер без lookbehind: RX = null, страница скажет об этом, а не зависнет
  try { RX = new RegExp([
    String.raw`(?<![\d.])(\d{1,2})\s*${D}\s*(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?(?![\d.])`,  // 1-4: 18–25.11.2026
    String.raw`(?<![\d.])(\d{1,2})\s*${D}\s*(\d{1,2})\.(\d{4})(?!\d)`,                        // 5-7: 03–04.2027
    String.raw`(?<![\d.])(\d{1,2})\.(\d{1,2})\.(\d{4})(?!\d)`,                                // 8-10: 31.10.2026
    String.raw`(?<![\d.])(\d{1,2})\.(\d{4})(?!\d)`,                                           // 11-12: 03.2027
    String.raw`(?<![\d.])(\d{1,2})\.(\d{1,2})(?![\d.])`,                                // 13-14: 31.10
    String.raw`(?<![A-Za-z])(IV|III|II|I)\s*кв(?:\.|артал[а-я]*)?(?:\s*(\d{4}))?`,                                 // 15-16: IV кв. 2026
    `(?<![а-яё])(${MON.join("|")})(?![а-яё])(?:\\s+(\\d{4}))?`,                                        // 17-18: март 2027
    String.raw`(?<![\d.])(20\d\d)(?![\d.])`                                             // 19: 2027
  ].join("|"), "gi"); } catch (e) { RX = null; }

  function points(s) {
    const out = [];
    for (const m of s.matchAll(RX)) {
      if (m[1]) { const y = m[4] ? +m[4] : null, mo = +m[3] - 1; out.push({ y, a: [mo, +m[1]], b: [mo, +m[2]], p: "d" }); }
      else if (m[5]) { const y = +m[7]; out.push({ y, a: [+m[5] - 1, 1], b: [+m[6] - 1, 0], p: "m" }); }
      else if (m[8]) { const mo = +m[9] - 1; out.push({ y: +m[10], a: [mo, +m[8]], b: [mo, +m[8]], p: "d" }); }
      else if (m[11]) { const mo = +m[11] - 1; out.push({ y: +m[12], a: [mo, 1], b: [mo, 0], p: "m" }); }
      else if (m[13]) { const mo = +m[14] - 1; out.push({ y: null, a: [mo, +m[13]], b: [mo, +m[13]], p: "d" }); }
      else if (m[15]) { const q = QM[m[15].toUpperCase()]; out.push({ y: m[16] ? +m[16] : null, a: [q, 1], b: [q + 2, 0], p: "m" }); }
      else if (m[17]) { const mo = MON.findIndex(r => new RegExp("^(?:" + r + ")$", "i").test(m[17])); out.push({ y: m[18] ? +m[18] : null, a: [mo, 1], b: [mo, 0], p: "m" }); }
      else if (m[19]) out.push({ y: +m[19], a: [0, 1], b: [11, 0], p: "y" });
    }
    const okDay = ([mo, d]) => mo >= 0 && mo < 12 && d >= 0 && d <= 31;
    return out.filter(p => okDay(p.a) && okDay(p.b) && (p.p !== "d" || (p.a[1] > 0 && p.b[1] > 0)));
  }
  const toDate = (y, [mo, d]) => d === 0 ? monthEnd(y, mo) : day(y, mo, d);
  const FAR = new Date(8.64e15);

  // срок → {start, end, prec, deadline}; null — без даты («любой день», условия)
  function parseWhen(when, updated) {
    const s = String(when || "");
    const pts = points(s);
    if (!pts.length) return null;
    const ref = /^\d{4}-\d{2}-\d{2}/.test(updated || "") ? new Date(updated.slice(0, 10) + "T00:00:00") : today;
    // год, не указанный в точке: от следующей точки с годом (через Новый год — на год раньше), иначе год разбора
    for (let i = pts.length - 1; i >= 0; i--) if (pts[i].y == null) {
      const nx = pts.slice(i + 1).find(p => p.y != null);
      pts[i].y = nx ? (pts[i].a[0] > nx.a[0] ? nx.y - 1 : nx.y) : ref.getFullYear();
    }
    const f = pts[0], l = pts[pts.length - 1];
    let start = toDate(f.y, f.a), end = toDate(l.y, l.b);
    if (!start || !end || isNaN(start) || isNaN(end) || start > end) return null;
    // «начало/конец месяца»: окно — первые или последние 10 дней
    if (f.p === "m" && f.a[0] === l.b[0] && f.y === l.y) {
      if (/начал/i.test(s)) end = day(f.y, f.a[0], 10);
      else if (/конец|конц/i.test(s)) start = day(f.y, f.a[0], end.getDate() - 9);
    }
    const deadline = /(^|\s)до\s/i.test(s);
    return {
      start: deadline ? null : start,
      end: /→\s*$/.test(s) ? FAR : end,
      prec: pts.some(p => p.p === "y") ? "y" : "m",
      deadline
    };
  }

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const fmtD = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? `${m[3]}.${m[2]}.${m[1]}` : ""; };
  const mkey = d => d.getFullYear() * 12 + d.getMonth();
  const mname = k => `${MONTHS[k % 12][0].toUpperCase()}${MONTHS[k % 12].slice(1)} ${Math.floor(k / 12)}`;
  const plural = (n, a, b, c) => { const t = n % 10, h = n % 100; return n + " " + (t === 1 && h !== 11 ? a : t >= 2 && t <= 4 && (h < 12 || h > 14) ? b : c); };

  function row(e) {
    return `<li class="ev"><span class="chip mute ev-when">${esc(e.when)}</span><div class="ev-body">` +
      `<a class="ev-co" href="/${esc(e.seg)}/"><span class="num">${esc(e.ticker)}</span> ${esc(e.name)}</a>` +
      `<p>${plain(e.text)}</p><span class="note">из разбора от ${esc(fmtD(e.updated))}</span></div></li>`;
  }

  if (!RX) { $("cal-sum").textContent = "Календарь не открывается в этом браузере — обновите браузер или смотрите блок «Что ждём» на страницах компаний."; return; }
  get("companies.json").then(C => {
    if (!Array.isArray(C)) throw new Error("companies");
    C = C.filter(c => c && c.ticker && !c.draft && c.kind !== "report" && seg(c.url));
    return Promise.all(C.map(c => get(`${seg(c.url)}.json`).then(d => ({ c, d }), () => null)));
  }).then(list => {
    const dated = [], watch = [], cancel = []; let past = 0, cos = new Set();
    const failed = list.filter(it => !it).length;
    for (const it of list) {
      if (!it || !it.d || !Array.isArray(it.d.triggers)) continue;
      const base = { ticker: it.c.ticker, name: it.c.name, seg: seg(it.c.url), updated: it.d.updated };
      for (const t of it.d.triggers) {
        if (!t || !t.text) continue;
        const e = Object.assign({ when: t.when || "", text: t.text }, base);
        if (/вышло/i.test(e.when)) { past++; continue; }
        const w = parseWhen(e.when, e.updated);
        if (!w) { (/отмен|услови/i.test(e.when) ? cancel : watch).push(e); cos.add(e.ticker); continue; }
        if (w.end < today) { past++; continue; }
        e.w = w;
        // ключ месяца: срок «до» — по концу; уже идущее окно — текущий месяц; иначе — начало
        e.k = w.prec === "y" ? Infinity : w.deadline ? mkey(w.end) : (w.start <= today ? mkey(today) : mkey(w.start));
        e.sort = w.deadline ? w.end : (w.start <= today ? today : w.start);
        dated.push(e); cos.add(e.ticker);
      }
    }
    dated.sort((a, b) => a.k - b.k || a.sort - b.sort || a.w.end - b.w.end || a.ticker.localeCompare(b.ticker));
    const groups = [];
    for (const e of dated) { let g = groups[groups.length - 1]; if (!g || g.k !== e.k) groups.push(g = { k: e.k, items: [] }); g.items.push(e); }
    const nowK = mkey(today);
    $("cal").innerHTML = groups.map(g => {
      const title = g.k === Infinity ? "В течение года, без точной даты" : mname(g.k) + (g.k === nowK ? " · этот месяц" : "");
      return `<section class="panel cal-m" aria-label="${esc(title)}"><h2>${esc(title)} <span class="muted cal-n">${g.items.length}</span></h2><ul class="list">${g.items.map(row).join("")}</ul></section>`;
    }).join("") + [["Следим постоянно и в любой день", watch], ["Что отменит тезис", cancel]].filter(([, a]) => a.length).map(([t, a]) =>
      `<details class="panel cal-x"><summary><h2>${esc(t)} <span class="muted cal-n">${a.length}</span></h2></summary><ul class="list">${a.map(row).join("")}</ul></details>`).join("");
    $("cal-sum").textContent = dated.length
      ? `${plural(dated.length, "срок", "срока", "сроков")} впереди по ${plural(cos.size, "компании", "компаниям", "компаниям")}. Прошедшие сроки (${past}) скрыты.`
      : "Ближайших сроков в разборах нет.";
    if (failed) $("cal-sum").textContent += ` Не загрузились данные ${plural(failed, "разбора", "разборов", "разборов")} — обновите страницу позже.`;
  }).catch(() => { $("cal-sum").textContent = "Не удалось загрузить данные разборов. Обновите страницу позже."; });
})();
