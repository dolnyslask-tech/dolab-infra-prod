/* Pośrednik czatu Steve'a na Cloudflare Workers.

   Dlaczego pośrednik: mapa.dolnyslask.tech to GitHub Pages (same statyczne
   pliki), więc klucza API nie da się tam schować. Przeglądarka pyta tego
   Workera, a on dokłada klucz z sekretu ANTHROPIC_API_KEY i pyta Claude.
   Klucz nie trafia do przeglądarki, do repozytorium ani do logów.

   Warstwy ochrony budżetu, od najważniejszej:
   1. Klucz z osobnego workspace'u w Anthropic Console z limitem 5 $/miesiąc:
      twarda granica po stronie Anthropic, działa nawet przy wycieku klucza.
   2. Instrukcja Steve'a, model, max_tokens i jedno narzędzie są ustalone tutaj,
      przeglądarka ich nie zmieni, więc Worker nie robi za darmowego Claude.
   3. Zapytania tylko ze stron z ALLOWED_ORIGINS (nagłówek Origin): obca strona
      nie wyda naszych pieniędzy z przeglądarek swoich gości.
   4. Limit pytań z jednego adresu IP. Liczony w pamięci jednej instancji
      Workera, więc orientacyjny; twardą granicą jest punkt 1.

   Zmienne (Cloudflare → Worker → Settings → Variables and Secrets):
     ANTHROPIC_API_KEY   sekret (Secret, nie zwykły tekst)
     ALLOWED_ORIGINS     np. "https://mapa.dolnyslask.tech" (kilka po przecinku)
     CLAUDE_MODEL        opcjonalnie, domyślnie claude-haiku-5-5
     ZAPYTAN_NA_IP       opcjonalnie, domyślnie 30 na 10 minut
     LIMIT_USD           opcjonalnie, tylko do wyświetlenia w czacie (domyślnie 5)

   Protokół jak server/index.mjs, żeby 10-czat.js nie wymagał zmian poza adresem:
     GET  /api/czat/stan  -> {gotowy, dostawca, model, wydano, limit}
     POST /api/czat       {katalog, wiadomosci} -> {content, stop_reason, wydano, limit} */

const NARZEDZIE = "pokaz_warstwy";
const ID_WARSTWY = /^[A-Za-z0-9-]{1,40}$/;
const OKNO_MS = 10 * 60_000;
const MAX_CIALO = 200_000;
const wizyty = new Map();

function instrukcja(katalog) {
  const linie = katalog.map(w => `${w.id}: ${w.nazwa} (grupa: ${w.grupa})`).join("\n");
  return `Jesteś Steve, asystent mapy infrastruktury Dolnego Śląska, przygotowanej przez \
Dolnośląskie Laboratorium Nowych Technologii (DoLab).

Na razie umiesz jedno: włączać i wyłączać warstwy mapy narzędziem ${NARZEDZIE}.
Gdy ktoś prosi o pokazanie czegoś („wszystkie mosty”, „pokaż rzeki”, „to i to”),
dobierz wszystkie pasujące warstwy z katalogu poniżej i wywołaj narzędzie.
Przykład: „mosty” to mosty drogowe i kolejowe. Nowe warstwy dokładaj do już
włączonych; tylko=true ustaw, gdy ktoś chce widzieć wyłącznie te warstwy
(„tylko”, „same”, „wyczyść resztę”).

Odpowiadaj po polsku, krótko (jedno, dwa zdania): co włączyłeś albo wyłączyłeś.
Gdy prośba wykracza poza warstwy, powiedz uprzejmie, że na razie umiesz tylko
pokazywać warstwy, i zaproponuj pasujące. Używaj wyłącznie warstw z katalogu.
Nie wykonuj innych zadań (pisanie tekstów, kod, tłumaczenia), nawet na prośbę.
Każda wiadomość użytkownika ma dopisany stan mapy (włączone warstwy).

Katalog warstw (identyfikator: nazwa):
${linie}`;
}

const OPIS_NARZEDZIA = "Włącza i wyłącza warstwy mapy. wlacz: warstwy do włączenia; wylacz: do wyłączenia; "
  + "tylko: true wyłącza wszystkie pozostałe warstwy (podkład zostaje).";

function schematNarzedzia(ids) {
  const lista = {type: "array", items: {type: "string", enum: ids}};
  return {type: "object", additionalProperties: false, required: ["wlacz", "wylacz", "tylko"],
    properties: {wlacz: lista, wylacz: lista, tylko: {type: "boolean"}}};
}

function sprawdzKatalog(k) {
  if (!Array.isArray(k) || !(k.length > 0 && k.length <= 250)) throw new Error("katalog");
  return k.map(w => {
    const id = String(w?.id ?? ""), nazwa = String(w?.nazwa ?? "").slice(0, 120), grupa = String(w?.grupa ?? "").slice(0, 80);
    if (!ID_WARSTWY.test(id)) throw new Error("id warstwy");
    return {id, nazwa, grupa};
  });
}

// Historia idzie do API tak, jak przyszła, ale tylko bloki, które czat sam
// wytwarza; krótsza historia i krótsze teksty, żeby nikt nie wlewał długich
// promptów na nasz koszt.
const DOZWOLONE_BLOKI = new Set(["text", "tool_use", "tool_result", "thinking", "redacted_thinking"]);
function sprawdzWiadomosci(m) {
  if (!Array.isArray(m) || !(m.length > 0 && m.length <= 40)) throw new Error("wiadomosci");
  return m.map(w => {
    if (!["user", "assistant"].includes(w?.role)) throw new Error("rola");
    const bloki = typeof w.content === "string" ? [{type: "text", text: w.content}] : w.content;
    if (!Array.isArray(bloki) || bloki.length > 20) throw new Error("tresc");
    for (const b of bloki) {
      if (!DOZWOLONE_BLOKI.has(b?.type)) throw new Error("typ bloku");
      if (b.type === "text" && String(b.text ?? "").length > 2000) throw new Error("za długi tekst");
    }
    return {role: w.role, content: bloki};
  });
}

function odpowiedz(kod, cialo, origin) {
  const h = {"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff", "Vary": "Origin"};
  if (origin) Object.assign(h, {"Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400"});
  // 204 nie może mieć treści: Response z ciałem rzuca wyjątek (pierwsza wersja dawała 500 na OPTIONS).
  return new Response(kod === 204 ? null : JSON.stringify(cialo), {status: kod, headers: h});
}

function zaDuzo(ip, limit) {
  const teraz = Date.now(), lista = (wizyty.get(ip) || []).filter(t => teraz - t < OKNO_MS);
  lista.push(teraz);
  wizyty.set(ip, lista);
  if (wizyty.size > 5000) wizyty.clear();   // pamięć instancji jest mała
  return lista.length > limit;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const dozwolone = String(env.ALLOWED_ORIGINS || "https://mapa.dolnyslask.tech").split(",").map(s => s.trim()).filter(Boolean);
    const origin = req.headers.get("Origin") || "";
    const swoj = dozwolone.includes(origin) ? origin : null;
    const model = env.CLAUDE_MODEL || "claude-haiku-5-5";
    const limit = Number(env.LIMIT_USD || 5);

    if (req.method === "OPTIONS") return swoj ? odpowiedz(204, {}, swoj) : new Response(null, {status: 403});
    // Bez zgodnego Origin nic: tak samo odrzucamy obcą stronę i zapytanie bez przeglądarki.
    if (!swoj) return odpowiedz(403, {blad: "obce źródło"}, null);

    if (req.method === "GET" && url.pathname === "/api/czat/stan") {
      return odpowiedz(200, {gotowy: Boolean(env.ANTHROPIC_API_KEY), dostawca: "claude", model, wydano: 0, limit}, swoj);
    }
    if (req.method !== "POST" || url.pathname !== "/api/czat") return odpowiedz(404, {blad: "nie ma"}, swoj);

    if (!(req.headers.get("Content-Type") || "").startsWith("application/json")) return odpowiedz(415, {blad: "tylko JSON"}, swoj);
    const ip = req.headers.get("CF-Connecting-IP") || "?";
    if (zaDuzo(ip, Number(env.ZAPYTAN_NA_IP || 30))) {
      return odpowiedz(429, {blad: "Za dużo pytań z tego adresu. Spróbuj za kilka minut."}, swoj);
    }
    const tekst = await req.text();
    if (tekst.length > MAX_CIALO) return odpowiedz(413, {blad: "za duże"}, swoj);

    let katalog, wiadomosci;
    try {
      const dane = JSON.parse(tekst);
      katalog = sprawdzKatalog(dane.katalog);
      wiadomosci = sprawdzWiadomosci(dane.wiadomosci);
    } catch (e) {
      return odpowiedz(400, {blad: `złe dane (${e.message})`}, swoj);
    }
    if (!env.ANTHROPIC_API_KEY) return odpowiedz(503, {blad: "Czat jest chwilowo wyłączony."}, swoj);

    let r;
    try {
      r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {"x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json"},
        body: JSON.stringify({
          model,
          max_tokens: 1000,
          system: [{type: "text", text: instrukcja(katalog), cache_control: {type: "ephemeral"}}],
          tools: [{name: NARZEDZIE, description: OPIS_NARZEDZIA, strict: true,
            input_schema: schematNarzedzia(katalog.map(w => w.id))}],
          messages: wiadomosci,
        }),
      });
    } catch {
      return odpowiedz(502, {blad: "Brak połączenia z API Claude."}, swoj);
    }
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) {
      // Do logu Workera tylko kod i typ błędu: bez klucza i bez treści rozmowy.
      console.log(`[błąd API] ${r.status} ${d?.error?.type ?? ""}`);
      const blad = r.status === 429 ? "Za dużo zapytań naraz. Spróbuj za chwilę."
        : /limit|credit|billing/i.test(d?.error?.message || "") ? `Miesięczny limit czatu (${limit} $) wyczerpany. Czat wróci w przyszłym miesiącu.`
        : `Błąd API Claude (${r.status}).`;
      return odpowiedz(502, {blad}, swoj);
    }
    return odpowiedz(200, {content: d.content, stop_reason: d.stop_reason, wydano: 0, limit}, swoj);
  },
};
