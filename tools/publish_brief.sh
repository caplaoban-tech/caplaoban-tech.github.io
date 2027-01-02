#!/bin/bash
# Опубликовать короткий разбор: tools/publish_brief.sh ТИКЕР "сообщение коммита"
# Собирает страницу (tools/brief.py), проверяет сайт (0 ошибок), коммитит от caplaoban-tech и пушит.
set -euo pipefail
cd "$(dirname "$0")/.."
T="$1"; MSG="${2:-Короткий разбор: $1}"
python3 -c "import json,sys; t=sys.argv[1].upper(); sys.exit(0 if any(t in x['tickers'] for x in json.load(open('data/themes.json'))) else 'тикер '+t+' не в data/themes.json — добавьте в тему (вкладку) и повторите')" "$T"
python3 tools/brief.py "$T" > /dev/null
# в ленту главной — текущий разбор из свежей сборки, остальные — как в последнем коммите
# (черновики и незакоммиченные правки уже опубликованных разборов не светим)
python3 - "$T" <<'PY'
import json, subprocess, sys
git = lambda *a: subprocess.run(["git", *a], capture_output=True, text=True, check=True).stdout
cur = sys.argv[1].lower()
f = "data/briefs.json"
fresh = [b for b in json.load(open(f)) if b["ticker"].lower() == cur]
if len(fresh) != 1:
    sys.exit(f"в свежей сборке {len(fresh)} записей с тикером {cur.upper()} (ожидалась одна) — проверьте data/briefs/")
# опубликовано = то, что в последнем коммите (не индекс и не рабочие файлы)
old = json.loads(git("show", "HEAD:" + f)) if git("ls-tree", "--name-only", "HEAD", f).strip() else []
pub = set(git("ls-tree", "-r", "--name-only", "HEAD", "data/briefs").split())
feed = [b for b in old if b["ticker"].lower() != cur and f"data/briefs/{b['ticker'].lower()}.json" in pub] + fresh
# порядок — как у tools/brief.py (файлы по алфавиту, затем дата по убыванию), чтобы без правок файл не менялся
feed.sort(key=lambda x: x["ticker"].lower() + ".json")
feed.sort(key=lambda x: x["date"], reverse=True)
open(f, "w").write(json.dumps(feed, ensure_ascii=False, indent=2) + "\n")
print("в ленте:", ", ".join(b["ticker"] for b in feed))
PY
PY=python3; [ -x /tmp/pwvenv/bin/python ] && PY=/tmp/pwvenv/bin/python
OUT=$(LD_LIBRARY_PATH=/tmp/pwlibs/root/usr/lib/x86_64-linux-gnu $PY tools/check_site.py --fix 2>&1 | tail -1)
echo "$OUT"
case "$OUT" in *"ошибок 0"*) ;; *) echo "проверка не прошла — не публикую"; exit 1;; esac
t=$(echo "$T" | tr 'A-Z' 'a-z')
FILES=("data/briefs/$t.json" "briefs/$t" data/briefs.json data/companies.json feed.xml)
git add "${FILES[@]}"
# коммитим только эти пути — чужое, что уже лежит в индексе, в публикацию не попадает
git -c user.name=caplaoban-tech -c user.email=caplaoban-tech@users.noreply.github.com commit -q -m "$MSG" -- "${FILES[@]}"
git pull -q --rebase --autostash origin main
git push -q origin main
git log --oneline -1
