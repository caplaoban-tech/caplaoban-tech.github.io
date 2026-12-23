/* Cap Laoban — «Отчёты по кварталам» на странице компании: последний вышедший квартал и следующий ожидаемый отчёт
   со ссылкой на страницу «прогноз против факта» (/<тикер>/q/). Данные — data/quarters/<тикер>.json (их же собирает
   tools/q_reports.py). Новых чисел нет: подпись квартала, дата отчёта и заголовок итога — дословно из данных.
   Только если в data/<тикер>.json задано quarters_page (как у пункта меню «Кварталы»); нет данных или ошибка — блока нет. Ставится после блока «Структура владения» (или ключевых цифр). */
(function () {
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const seg = (location.pathname.split("/").filter(Boolean)[0] || "").toLowerCase();
  if (!/^[a-z0-9]+$/.test(seg)) return;
  const ID = /^\d{4}-[1-4]$/;
  const MON = ["янв.", "февр.", "марта", "апр.", "мая", "июня", "июля", "авг.", "сент.", "окт.", "нояб.", "дек."];
  const MON_IN = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"];
  // «2026-10-30» → «30.10.2026», «2027-03» → «марта 2027»; неверное — null
  const parse = s => {
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(String(s || ""));
    if (!m || +m[2] < 1 || +m[2] > 12) return null;
    const y = +m[1], mo = +m[2], d = m[3] ? +m[3] : 0;
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    if (m[3] && (d < 1 || d > last)) return null;
    return { y, mo, d, end: `${m[1]}-${m[2]}-${String(d || last).padStart(2, "0")}` };
  };
  const dt = p => p.d ? `${p.d}.${String(p.mo).padStart(2, "0")}.${p.y}` : `${MON[p.mo - 1]} ${p.y}`;
  const inRu = p => p.d ? dt(p) : `в ${MON_IN[p.mo - 1]} ${p.y}`;
  const today = (() => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; })();

  const file = (document.body && document.body.dataset.file) || "";
  if (!/^[a-z0-9]+\.json$/i.test(file) || file.slice(0, -5).toLowerCase() !== seg) return;
  const ver = `?v=${Date.now() / 36e5 | 0}`;  // та же строка, что у страницы, — файл компании берётся из кэша
  const get = u => fetch(u + ver).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const has = x => Array.isArray(x) ? x.length > 0 : x && typeof x === "object" ? Object.keys(x).length > 0 : !!x;  // пустые [] и {} — «нет», как в Python
  get(`/data/${file}`).then(C => C && C.quarters_page ? get(`/data/quarters/${seg}.json`) : null).then(D => {
    if (!D) return;
    const Q = (D && Array.isArray(D.quarters) ? D.quarters : []).filter(q => q && ID.test(q.id) && q.label).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    if (!Q.length) return;
    const facts = Q.filter(q => has(q.fact));
    const last = facts[facts.length - 1];
    const next = Q.find(q => !has(q.fact) && (!last || q.id > last.id));
    if (!last && !next) return;
    const base = `/${seg}/q/`;
    const rows = [];
    if (last) {
      const p = parse((last.report || {}).date);
      const href = has(last.checks) ? `${base}${last.id}/` : base;
      rows.push(`<li><a href="${esc(href)}"><span class="eyebrow">Последний разобранный квартал · ${esc(last.label)}${p ? " · отчёт " + esc(dt(p)) : ""}</span>` +
        `<span class="qt">${esc(last.headline || last.short || "")}</span></a></li>`);
      // следующего квартала в данных нет, а с конца разобранного прошло больше 150 дней — отчёт, скорее всего, уже вышел
      const pe = parse(last.period_end);
      if (!next && pe && pe.d) {
        const due = new Date(Date.UTC(pe.y, pe.mo - 1, pe.d + 150)).toISOString().slice(0, 10);
        if (today > due) rows.push(`<li><span class="note">Отчёт за следующий квартал на сайт ещё не внесён.</span></li>`);
      }
    }
    if (next) {
      const rep = next.report || {}, p = parse(rep.date);
      let when = "дата не указана";
      if (p) when = p.end >= today ? `ждём ${inRu(p)}` : `отчёт ожидался ${inRu(p)} · факт ещё не внесён`;
      rows.push(`<li><a href="${esc(base)}"><span class="eyebrow">Следующий · ${esc(next.label)} · ${esc(when)}</span>` +
        `<span class="qt">${esc(rep.what || "")}</span></a></li>`);
    }
    const box = document.createElement("section");
    box.className = "panel qlast";
    box.setAttribute("aria-label", "Отчёты по кварталам");
    box.innerHTML = `<h2>Отчёты по кварталам</h2><ul>${rows.join("")}</ul>` +
      `<p><a href="${esc(base)}">Что мы прогнозировали и что вышло — все кварталы →</a></p>`;
    const anchor = document.getElementById("structure") || document.getElementById("kpis");
    if (anchor && anchor.parentNode) anchor.after(box); else return;
    const menu = document.getElementById("qlink");
    if (menu) menu.hidden = false;
  }).catch(() => {});
})();
