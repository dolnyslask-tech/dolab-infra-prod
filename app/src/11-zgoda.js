/* Komunikat o prywatności przy pierwszej wizycie, w wyglądzie banera zgód
   z dolnyslask.tech (ciemna karta, żółty przycisk), na prośbę właściciela (12.2026).

   Mapa nie ma plików cookie analitycznych ani reklamowych, więc nie udajemy tu
   wyboru kategorii, których nie ma. Baner mówi, co faktycznie się dzieje
   (połączenia z dostawcami danych, czat Steve wysyła treść do Anthropic, ustawienia
   w pamięci przeglądarki), linkuje do polityki DoLab i do pełnej listy połączeń
   w samej mapie. Przyjęcie zapamiętujemy w store (infra:zgoda) z numerem wersji:
   zmiana treści banera = podbicie ZGODA_WERSJA, wtedy pytamy jeszcze raz. */
const ZGODA_WERSJA = 1;

(function stylZgody() {
  const s = document.createElement("style");
  s.textContent = `
/* Bez rozmycia tła: rozmycie nad żywą mapą WebGL liczy się od nowa przy każdej klatce
   i przy pierwszym wejściu (wtedy widać baner) wyraźnie zacinało stronę. */
.zg-tlo{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9998}
.zg{position:fixed;bottom:clamp(12px,3vw,24px);left:50%;transform:translateX(-50%);width:min(760px,calc(100% - 24px));
  max-height:calc(100vh - 32px);overflow-y:auto;box-sizing:border-box;background:#111;border:1px solid #2b2b2b;border-radius:18px;
  padding:clamp(18px,3vw,26px);color:#fff;box-shadow:0 24px 50px -10px rgba(0,0,0,.9);z-index:9999;font-family:var(--sans)}
.zg h2{margin:0 0 10px;font-size:clamp(18px,1.8vw,22px);font-weight:700;letter-spacing:-.02em}
.zg p{margin:0 0 8px;font-size:13.5px;line-height:1.6;color:#c9ced4}
.zg a{color:#FABC06;text-decoration:underline;text-underline-offset:3px}
.zg-p{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
.zg-p button{flex:1 1 180px;min-height:44px;padding:10px 18px;border-radius:999px;font:700 14.5px var(--sans);cursor:pointer;
  transition:background .2s,border-color .2s,transform .15s}
.zg-p button:hover{transform:translateY(-1px)}
.zg-p button:focus-visible{outline:3px solid #FABC06;outline-offset:2px}
.zg-tak{background:#FABC06;color:#0B0B0B;border:2px solid #FABC06}
.zg-tak:hover{background:#FFCB2E;border-color:#FFCB2E}
.zg-wiecej{background:#202020;color:#fff;border:2px solid #3e3e3e}
.zg-wiecej:hover{background:#2a2a2a;border-color:#FABC06}`;
  document.head.appendChild(s);
})();

(function banerZgody() {
  const z = store.get("zgoda", null);
  if (z && z.v === ZGODA_WERSJA) return;
  const tlo = document.createElement("div");
  tlo.className = "zg-tlo";
  const d = document.createElement("aside");
  d.className = "zg";
  d.setAttribute("role", "dialog");
  d.setAttribute("aria-modal", "true");
  d.setAttribute("aria-labelledby", "zgT");
  d.innerHTML = `
    <h2 id="zgT">Szanujemy Twoją prywatność</h2>
    <p>Mapa nie używa plików cookie analitycznych ani reklamowych i nie zbiera danych o Tobie. Żeby pokazać dane na żywo, Twoja przeglądarka łączy się wprost z ich dostawcami (mapy, zdjęcia satelitarne, pogoda, pociągi), a ci widzą Twój adres IP. Treść wiadomości wpisanych do czatu Steve trafia do Anthropic, żeby AI mogło odpowiedzieć, więc nie wpisuj tam danych osobowych. Mapa zapamiętuje na tym urządzeniu tylko swoje ustawienia, np. włączone warstwy.</p>
    <p>Szczegóły znajdziesz w <a href="${POLITYKA.pelna}" target="_blank" rel="noopener">polityce prywatności Dolnośląskiego Laboratorium Nowych Technologii</a>, a pełna lista połączeń jest pod przyciskiem „Szczegóły”.</p>
    <div class="zg-p">
      <button type="button" class="zg-tak" id="zgTak">Akceptuję</button>
      <button type="button" class="zg-wiecej" id="zgWiecej">Szczegóły</button>
    </div>`;
  document.body.append(tlo, d);
  $("#zgTak").addEventListener("click", () => {
    store.set("zgoda", {v: ZGODA_WERSJA, data: new Date().toISOString().slice(0, 10)});
    tlo.remove(); d.remove();
  });
  $("#zgWiecej").addEventListener("click", () => ACT.prywatnosc());
  setTimeout(() => $("#zgTak").focus(), 0);
})();
