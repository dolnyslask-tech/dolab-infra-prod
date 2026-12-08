# Pośrednik czatu Steve'a (Cloudflare Worker)

Mapa na GitHub Pages to statyczne pliki, więc klucz API nie może w niej siedzieć.
Czat (`app/src/10-czat.js`) pyta tego Workera, a Worker dokłada klucz i pyta Claude.

- Worker: `dolab-czat-steve` na koncie Cloudflare DoLab, adres w `CZAT_API` w `10-czat.js`.
- Kod: `czat-steve.js`. Po zmianie wklej go w Cloudflare → Workers → dolab-czat-steve → Edit code → Deploy.
- Zmienne Workera (Settings → Variables and Secrets):
  - `ANTHROPIC_API_KEY`: **Secret**, klucz z workspace'u `steve-mapa-prod` w Anthropic Console. Nigdy w repo.
  - `ALLOWED_ORIGINS`: `https://mapa.dolnyslask.tech`
  - opcjonalnie `CLAUDE_MODEL` (domyślnie `claude-haiku-5-5`), `ZAPYTAN_NA_IP` (domyślnie 30 na 10 min).
- Twardy limit wydatków: 5 $ miesięcznie na workspace'ie `steve-mapa-prod` (Anthropic Console → Spend limits), alert przy 4 $.
- Wymiana klucza: nowy klucz w tym samym workspace, podmiana sekretu w Workerze, stary klucz wyłączyć w Console.
