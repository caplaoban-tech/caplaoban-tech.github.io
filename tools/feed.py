#!/usr/bin/env python3
"""Лента обновлений сайта в формате Atom (feed.xml) — для RSS-читалок.

    python3 tools/feed.py           # переписать feed.xml
    python3 tools/feed.py --check   # только сравнить; код 1, если feed.xml устарел

Источник — только уже опубликованные данные главной: data/briefs.json (короткие разборы)
и data/companies.json (подробные разборы; «скоро» и черновики пропускаются).
Вывод детерминированный (без текущего времени), поэтому check_site может сравнивать файл с данными.
"""
import datetime as dt, json, pathlib, re, sys
import xml.dom.minidom
from xml.sax.saxutils import escape as _esc

escape = lambda v: _esc(re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", str(v)), {'"': "&quot;"})  # управляющие символы XML не допускает


def day(v):
    """Дата разбора YYYY-MM-DD или None, если её нет или она кривая (такую запись пропускаем)."""
    try:
        return dt.date.fromisoformat(str(v)).isoformat()
    except ValueError:
        return None

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = "https://caplaoban.com/"
LIMIT = 40


def entries():
    out = []
    for b in json.loads((ROOT / "data" / "briefs.json").read_text(encoding="utf-8")):
        t, d = b["ticker"], day(b.get("date"))
        if not d:
            continue
        arch = f"briefs/{t.lower()}/{d}/"   # у каждого выпуска своя архивная страница — ссылка не «уплывёт» на следующий
        if not (ROOT / arch / "index.html").exists():
            continue   # без архивной страницы выпуска запись увела бы читателя на другой выпуск
        url = arch
        kp = "; ".join(f"{v} — {k}" for v, k in b.get("kpis", []))
        summary = " · ".join(x for x in (b.get("period"), b.get("card"), kp) if x)
        out.append({"date": d, "id": f"tag:caplaoban.com,{d}:brief/{t.lower()}",
                    "link": BASE + url,
                    "title": f"{t} · {b['name']}: короткий разбор отчёта" + (f" — {b['period']}" if b.get("period") else ""),
                    "summary": summary, "cat": "Короткий разбор"})
    for c in json.loads((ROOT / "data" / "companies.json").read_text(encoding="utf-8")):
        d = day(c.get("updated"))
        if c.get("soon") or c.get("draft") or not d or not c.get("url"):
            continue
        t = c["ticker"]
        kind = "разбор отчёта об оценке" if c.get("kind") == "report" else "подробный разбор"
        summary = " · ".join(x for x in (c.get("sector"), f"вердикт: {c['verdict']}" if c.get("verdict") else "") if x)
        # id постоянный: обновлённый разбор — та же запись с новой датой (RFC 4287 §4.2.6)
        out.append({"date": d, "id": f"tag:caplaoban.com,2026:company/{t.lower()}",
                    "link": BASE + c["url"].lstrip("/"),
                    "title": f"{t} · {c['name']}: {kind}", "summary": summary,
                    "cat": "Подробный разбор"})
    out.sort(key=lambda e: (e["date"], e["id"]), reverse=True)
    return out[:LIMIT]


def build():
    es = entries()
    ts = lambda d: f"{d}T00:00:00Z"
    x = ['<?xml version="1.0" encoding="utf-8"?>',
         '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="ru">',
         "  <title>Cap Laoban — новые разборы</title>",
         "  <subtitle>Акции Азии в цифрах: короткие разборы отчётов и подробные разборы компаний</subtitle>",
         f'  <link rel="alternate" type="text/html" href="{BASE}"/>',
         f'  <link rel="self" type="application/atom+xml" href="{BASE}feed.xml"/>',
         f"  <id>{BASE}</id>",
         f"  <updated>{ts(es[0]['date']) if es else '2026-01-01T00:00:00Z'}</updated>",
         "  <author><name>Cap Laoban</name></author>",
         f"  <icon>{BASE}assets/favicon-32.png</icon>"]
    for e in es:
        x += ["  <entry>",
              f"    <title>{escape(e['title'])}</title>",
              f'    <link rel="alternate" type="text/html" href="{escape(e["link"])}"/>',
              f"    <id>{escape(e['id'])}</id>",
              f"    <updated>{ts(e['date'])}</updated>",
              f'    <category term="{escape(e["cat"])}"/>',
              f"    <summary>{escape(e['summary'])}</summary>",
              "  </entry>"]
    x.append("</feed>")
    out = "\n".join(x) + "\n"
    xml.dom.minidom.parseString(out.encode("utf-8"))   # битый XML не записываем — пусть упадёт здесь
    return out


def main():
    f = ROOT / "feed.xml"
    new = build()
    old = f.read_text(encoding="utf-8") if f.exists() else ""
    if "--check" in sys.argv:
        sys.exit(0 if old == new else 1)
    if old != new:
        f.write_text(new, encoding="utf-8")
        print("feed.xml обновлён")


if __name__ == "__main__":
    main()
