/* Cap Laoban — «Инвест-идеи»: под карточкой идеи — насколько она свежая.
   Цена и дата идеи — data/ideas.json; цена сейчас — data/<тикер>.json (price, её обновляет робот цен);
   вышедший после идеи отчёт и короткий разбор — data/latest.json. Новых оценок нет: только цена сейчас и
   изменение к цене идеи (тот же порог 5%, что у карточек на странице компании). Нет данных или ошибка — плашки нет. */
(function () {
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
  const ru = s => {  // «2026-12-29» → «29.12.2026»; несуществующая дата — null
    const m = typeof s === "string" ? DATE.exec(s) : null; if (!m) return null;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? `${m[3]}.${m[2]}.${m[1]}` : null;
  };
  const pos = x => typeof x === "number" && Number.isFinite(x) && x > 0;
  const num = x => Number(x).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ver = `?v=${Date.now() / 36e5 | 0}`;
  const get = u => fetch(u + ver).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const local = u => typeof u === "string" && /^\/[a-z0-9/_-]*$/i.test(u) && !u.includes("//") && !u.includes("..");

  Promise.all([get("/data/ideas.json"), get("/data/latest.json").catch(() => null)]).then(([I, L]) => {
    const ideas = (I && Array.isArray(I.ideas)) ? I.ideas : [];
    const latest = (L && L.companies) || {};
    document.querySelectorAll("a.idea").forEach(card => {
      const t = new URL(card.href, location.href).pathname.replace(/\/+$/, "").split("/").pop();  // «3898/», «/ideas/3898/#x» → «3898»
      if (!/^[a-z0-9]+$/i.test(t)) return;
      const idea = ideas.find(x => String(x.ticker).toLowerCase() === t.toLowerCase());
      if (!idea || !ru(idea.date) || !pos(idea.price)) return;
      const name = esc(idea.name || idea.ticker);
      get(`/data/${t.toLowerCase()}.json`).catch(() => null).then(C => {
        const rows = [];
        const p = C && C.price;
        // сравниваем только в одной и той же валюте (у A+H цены разные) и только с более поздней ценой
        if (p && pos(p.value) && ru(p.date) && p.date > idea.date && p.currency && p.currency === idea.cur) {
          const r6 = Math.round((p.value / idea.price - 1) * 1e6);  // в миллионных долях: 100 → 105 даёт ровно 50 000, не больше
          const pct = Math.abs(r6) / 1e4, ch = pct < 10 ? pct.toLocaleString("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : String(Math.round(pct));
          if (Math.abs(r6) > 50000) {  // строго больше 5%
            rows.push(`<li>Цена идеи — ${esc(idea.cur)}${num(idea.price)} на ${ru(idea.date)}; сейчас ${esc(idea.cur)}${num(p.value)} ` +
              `(${r6 > 0 ? "+" : "−"}${ch}%; закрытие ${ru(p.date)}, ${esc(String(p.source || "").split(",")[0])} [${esc(p.class || "В")}]). ` +
              `«К цене» и «с дивидендами» посчитаны от цены идеи и не пересматривались.</li>`);
          }
        }
        const r = latest[String(idea.ticker).toUpperCase()] || latest[String(idea.ticker)];
        if (r && ru(r.date) && r.date > idea.date) {
          const b = r.brief && ru(r.brief.date) && r.brief.date >= r.date && local(r.brief.url) ? r.brief : null;
          rows.push(`<li>После идеи вышел отчёт за ${esc(r.period || "квартал")} (${ru(r.date)})` +
            (b ? ` — <a href="${esc(b.url)}" aria-label="короткий разбор от ${ru(b.date)}, ${name}">короткий разбор от ${ru(b.date)} →</a>` : r.newer ? " — он новее разбора, идея по нему не пересмотрена." : ".") + `</li>`);
        }
        if (!rows.length) return;
        const box = document.createElement("div");
        box.className = "idea-fresh";
        box.setAttribute("role", "note");
        box.innerHTML = `<b>Свежесть идеи</b><ul>${rows.join("")}</ul>`;
        card.after(box);
      }).catch(() => {});
    });
  }).catch(() => {});
})();
