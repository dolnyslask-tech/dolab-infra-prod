/* Czat ze Steve'em: asystent, który na prośbę włącza i wyłącza warstwy mapy.

   Wersja publiczna (z dolab-infra-ai): mapa na GitHub Pages nie ma serwera,
   więc czat pyta pośrednika na Cloudflare Workers (CZAT_API, kod w
   worker/czat-steve.js). Pośrednik trzyma klucz API jako sekret i dokłada go
   do zapytania, przeglądarka nigdy klucza nie widzi. Twardy limit wydatków
   (5 $/miesiąc) jest ustawiony na workspace'ie w Anthropic Console.

   Połączenie z pośrednikiem powstaje dopiero po otwarciu czatu (Ctrl+J, AI),
   nie przy starcie mapy: gość, który nie używa czatu, nie łączy się z nikim
   nowym, a darmowy limit zapytań Workera nie idzie na sprawdzanie stanu.

   Cały czat, z wyglądem, siedzi tu, a inne pliki nic o nim nie wiedzą. Numer 10: korzysta z ITEMS, TREE,
   applyBulkToggle i toast z wcześniejszych plików. */

const CZAT_API = "https://dolab-czat-steve.patryk-zagorski.workers.dev";
const CZAT = {stan: "wait", wydano: 0, limit: 0, wiadomosci: [], zajety: false};

(function stylCzatu() {
  const s = document.createElement("style");
  s.textContent = `
.grid.z-czatem{grid-template-columns:auto minmax(0,1fr) var(--cw,360px) var(--pw,380px)}
.grid.z-czatem.noaside{grid-template-columns:auto minmax(0,1fr) var(--cw,360px)}
.czat{display:flex;flex-direction:column;min-height:0;background:#fff;border-left:1px solid var(--rule)}
.czat.hide{display:none}
.czat-h{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--rule)}
.czat-av{width:34px;height:34px;border-radius:10px;object-fit:cover;flex:none;background:var(--gold)}
.czat-av.maly{width:26px;height:26px;border-radius:8px}
.czat-kto{flex:1;min-width:0;line-height:1.2}
.czat-kto b{display:block;font-size:13.5px}
.czat-kto span{font-size:11px;color:var(--ink-3)}
.czat-st{font:600 9.5px var(--mono);letter-spacing:.06em;padding:2px 6px;border:1px solid var(--rule-2);color:var(--ink-3)}
.czat-st.ok{background:var(--ink);border-color:var(--ink);color:#fff}
.czat-st.err{color:var(--err);border-color:var(--err)}
.czat-l{flex:1;min-height:0;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
.czat-w{display:flex;gap:8px;align-items:flex-end;max-width:100%}
.czat-w.ja{justify-content:flex-end}
.czat-d{padding:8px 11px;border-radius:14px;font-size:13px;line-height:1.45;white-space:pre-wrap;word-wrap:break-word;max-width:82%}
.czat-w.on .czat-d{background:var(--paper-2);border:1px solid var(--rule);border-bottom-left-radius:4px}
.czat-w.ja .czat-d{background:var(--ink);color:#fff;border-bottom-right-radius:4px}
.czat-w.sys .czat-d{background:none;color:var(--ink-3);font-size:11.5px;padding:2px 0;max-width:100%}
.czat-pisze{font-size:11.5px;color:var(--ink-3);padding:0 14px 6px}
.czat-f{border-top:1px solid var(--rule);padding:10px 12px 8px}
.czat-f form{display:flex;gap:8px;align-items:flex-end}
.czat-f textarea{flex:1;resize:none;border:1px solid var(--rule-2);border-radius:10px;padding:8px 10px;font:13px inherit;font-family:inherit;max-height:120px;outline:none}
.czat-f textarea:focus{border-color:var(--ink)}
.czat-f button{border:0;background:var(--ink);color:#fff;border-radius:10px;padding:8px 14px;font:600 12.5px inherit;font-family:inherit;cursor:pointer}
.czat-f button:disabled{opacity:.35;cursor:default}
.czat-k{font:10px var(--mono);color:var(--ink-4);margin-top:6px;text-align:right}
/* Do 1100 px drzewo, panel i czat leżą nad mapą (position:absolute), więc
   w siatce zostaje sama mapa. Przy "auto minmax(0,1fr)" mapa wpadała do kolumny
   auto, ta zwijała się razem z płótnem do 1 px i ekran robił się biały. */
@media(max-width:1100px){
  .grid.z-czatem,.grid.z-czatem.noaside{grid-template-columns:minmax(0,1fr)}
  .grid.z-czatem > .mapcol{grid-column:1}
  .czat{position:absolute;right:0;top:var(--mbh,40px);bottom:30px;width:min(360px,92vw);z-index:42;box-shadow:-12px 0 30px -18px rgba(15,23,42,.4)}
}
/* Tryb AI: panele schowane, czat jako pływający kafelek nad mapą. Po regułach
   wąskiego ekranu i z mocniejszym selektorem, żeby wygrywał na każdej szerokości. */
.grid.tryb-ai{position:relative;grid-template-columns:auto minmax(0,1fr)}
@media(min-width:1101px){.grid.tryb-ai:not(.noaside){grid-template-columns:auto minmax(0,1fr) var(--pw,380px)}}
/* W trybie AI chowamy tylko uchwyt panelu szczegółów; panel warstw da się wysunąć. */
.grid.tryb-ai .kraw-p{display:none}
.grid.tryb-ai > .czat{position:absolute;left:50%;right:auto;top:auto;bottom:26px;transform:translateX(-50%);
  width:min(680px,calc(100% - 32px));max-height:min(62vh,600px);z-index:45;border:1px solid var(--rule-2);
  border-radius:18px;box-shadow:0 24px 60px -24px rgba(15,23,42,.5),0 2px 8px rgba(15,23,42,.08);overflow:hidden}
/* W trybie AI sam pasek do pisania: rozmowa zostaje w tle (widać ją w panelu),
   a o postępie mówi wysuwany pasek stanu pod polem. */
.czat-uchwyt,.czat-ai-x,.czat-pasek{display:none}
.grid.tryb-ai > .czat{width:min(560px,calc(100% - 32px));max-height:none;touch-action:none;
  border:1px solid var(--ink);border-radius:4px;box-shadow:0 18px 44px -20px rgba(15,23,42,.55)}
.grid.tryb-ai > .czat.z-karta{width:min(640px,calc(100% - 32px))}
/* Karta klikniętego obiektu: skrót panelu szczegółów, pełny panel pod strzałkami. */
.czat-karta{display:none}
.grid.tryb-ai > .czat.z-karta .czat-karta{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,46%);gap:14px;
  padding:14px 14px 12px;border-bottom:1px solid var(--rule);position:relative}
.grid.tryb-ai > .czat.karta-dol{display:flex;flex-direction:column}
.grid.tryb-ai > .czat.karta-dol .czat-karta{order:2;border-bottom:0;border-top:1px solid var(--rule)}
.czat-karta .k-tekst{min-width:0}
.czat-karta .p-title{font-size:17px;margin-top:4px}
.czat-karta .kv{margin:8px 0 0;font-size:11.5px;grid-template-columns:96px 1fr}
.czat-karta .k-media{min-width:0;max-height:240px;overflow:hidden}
.czat-karta .k-media h4{font-size:10px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);margin:0 0 6px}
.czat-karta .k-media .foto,.czat-karta .k-media .cam-embed{width:100%;max-height:150px;object-fit:cover;margin:0 0 4px;border:1px solid var(--rule)}
.czat-karta .k-media .fotos{grid-template-columns:1fr 1fr;margin-bottom:4px}
.czat-karta .k-media .foto-cap,.czat-karta .k-media .note{font-size:10.5px;line-height:1.4;margin:0 0 4px;color:var(--ink-3)}
.czat-karta .k-akcje{position:absolute;top:8px;right:8px;display:flex;gap:4px}
.czat-karta .k-akcje button{width:26px;height:26px;display:flex;align-items:center;justify-content:center;
  border:1px solid var(--rule-2);background:#fff;border-radius:2px;cursor:pointer;color:var(--ink)}
.czat-karta .k-akcje button:hover{border-color:var(--ink)}
.czat-karta .k-akcje svg{width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:1.6}
.czat-karta .k-tekst{padding-right:58px}
/* Uchwyty zmiany rozmiaru: niewidoczne pasy na bokach i kwadraty w rogach. */
.czat-rozm{display:none}
.grid.tryb-ai > .czat .czat-rozm{display:block;position:absolute;z-index:3;touch-action:none}
.czat-rozm[data-r=n],.czat-rozm[data-r=s]{left:10px;right:10px;height:8px;cursor:ns-resize}
.czat-rozm[data-r=e],.czat-rozm[data-r=w]{top:10px;bottom:10px;width:8px;cursor:ew-resize}
.czat-rozm[data-r=n]{top:-4px}.czat-rozm[data-r=s]{bottom:-4px}
.czat-rozm[data-r=e]{right:-4px}.czat-rozm[data-r=w]{left:-4px}
.czat-rozm[data-r=ne],.czat-rozm[data-r=nw],.czat-rozm[data-r=se],.czat-rozm[data-r=sw]{width:14px;height:14px}
.czat-rozm[data-r=ne]{top:-5px;right:-5px;cursor:nesw-resize}.czat-rozm[data-r=sw]{bottom:-5px;left:-5px;cursor:nesw-resize}
.czat-rozm[data-r=nw]{top:-5px;left:-5px;cursor:nwse-resize}.czat-rozm[data-r=se]{bottom:-5px;right:-5px;cursor:nwse-resize}
.grid.tryb-ai > .czat{overflow:visible}
.grid.tryb-ai > .czat.ma-rozmiar .czat-karta{flex:1 1 auto;min-height:0;overflow:auto}
.grid.tryb-ai > .czat.ma-rozmiar .czat-f,.grid.tryb-ai > .czat.ma-rozmiar .czat-pasek{flex:none}
.grid.tryb-ai > .czat.ma-rozmiar .k-media{max-height:none}
.grid.tryb-ai > .czat.ma-rozmiar .k-media .foto,.grid.tryb-ai > .czat.ma-rozmiar .k-media .cam-embed{max-height:none}
.grid.tryb-ai > .czat.zmienia{user-select:none}
@media(max-width:700px){.grid.tryb-ai > .czat.z-karta .czat-karta{grid-template-columns:1fr}.czat-karta .k-media{max-height:180px}}
.grid.tryb-ai > .czat .czat-h,.grid.tryb-ai > .czat .czat-l,.grid.tryb-ai > .czat .czat-pisze,
.grid.tryb-ai > .czat .czat-k{display:none}
.grid.tryb-ai > .czat .czat-f{border-top:0;padding:10px 10px 10px 6px}
/* Podpowiedź przy wejściu: tylko w trybie AI, znika po pierwszej wiadomości,
   po zamknięciu i gdy kafelek pokazuje kartę obiektu. Bez zapamiętywania między
   wizytami, bo aplikacja nie używa localStorage (działa z file://). */
.czat-pow{display:none}
.grid.tryb-ai > .czat:not(.z-karta):not(.bez-pow) .czat-pow{display:block;position:relative;margin:0 0 10px 16px;
  padding:10px 30px 10px 12px;background:var(--paper-2,#f6f6f4);border-radius:10px;font-size:12.5px;line-height:1.45;color:var(--ink-2,#333)}
.czat-pow b{color:var(--ink)}
.czat-pow-p{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.czat-f .czat-pow-p button{background:#fff;color:var(--ink);border:1px solid var(--rule-2);border-radius:999px;padding:5px 10px;font:500 12px inherit;font-family:inherit}
.czat-f .czat-pow-p button:hover{border-color:var(--ink);background:#FABC06}
.czat-f .czat-pow-x{position:absolute;top:6px;right:6px;background:none;color:var(--ink-4);padding:4px;border-radius:6px}
.czat-f .czat-pow-x:hover{background:none;color:var(--ink)}
.czat-pow-x svg{width:9px;height:9px;stroke:currentColor;fill:none;stroke-width:2.4;display:block}
.grid.tryb-ai > .czat form{align-items:center}
.grid.tryb-ai > .czat textarea{font-size:14px;padding:10px 12px;touch-action:auto}
.grid.tryb-ai > .czat .czat-uchwyt{display:flex;align-items:center;justify-content:center;width:22px;align-self:stretch;
  cursor:grab;color:var(--ink-4)}
.grid.tryb-ai > .czat .czat-uchwyt svg{width:10px;height:16px;fill:currentColor}
/* Wyjście z trybu AI: mały krzyżyk w prawym górnym rogu kafelka, nie trzeci
   duży przycisk obok „Wyślij” (wyglądał jak część formularza). */
.grid.tryb-ai > .czat .czat-f .czat-ai-x{display:flex;align-items:center;justify-content:center;position:absolute;
  top:-11px;right:-11px;width:22px;height:22px;padding:0;margin:0;z-index:4;border-radius:50%;
  background:#fff;color:var(--ink-3);border:1px solid var(--rule-2);box-shadow:0 2px 6px rgba(15,23,42,.18)}
.grid.tryb-ai > .czat .czat-f .czat-ai-x:hover{color:var(--ink);border-color:var(--ink)}
.grid.tryb-ai > .czat .czat-f .czat-ai-x svg{width:9px;height:9px;stroke:currentColor;fill:none;stroke-width:2.4}
.grid.tryb-ai > .czat.przesuniety{transform:none;bottom:auto}
.grid.tryb-ai > .czat.ciagnie{cursor:grabbing;user-select:none;box-shadow:0 30px 70px -24px rgba(15,23,42,.6),0 2px 8px rgba(15,23,42,.1)}
.grid.tryb-ai > .czat .czat-pasek{display:flex;align-items:center;gap:9px;max-height:0;opacity:0;overflow:hidden;
  margin:0 6px 0 28px;font-size:12.5px;color:var(--ink-2);transition:max-height .28s ease,opacity .2s,margin .28s ease}
.grid.tryb-ai > .czat .czat-pasek.on{max-height:80px;opacity:1;margin-top:10px;margin-bottom:2px}
.czat-krec{width:14px;height:14px;flex:none;border:2px solid var(--rule-2);border-top-color:var(--ink);border-radius:50%;
  animation:czatKrec .8s linear infinite}
@keyframes czatKrec{to{transform:rotate(360deg)}}
.czat-pasek.gotowe .czat-krec{animation:none;border-color:var(--ok)}
.czat-pasek.info .czat-krec{display:none}
@media(prefers-reduced-motion:reduce){.czat-krec{animation-duration:2.4s}}
.mapctl .ai-on{background:var(--ink);color:#fff}
/* Do 1100 px drzewo leży nad mapą z top:34px/bottom:30px liczonymi od okna (pod menu,
   nad stopką). W trybie AI siatka ma position:relative (dla kafelka), więc te same
   odstępy liczyły się od siatki i nad oraz pod panelem prześwitywała mapa. */
@media(max-width:1100px){.grid.tryb-ai{grid-template-columns:minmax(0,1fr)}.grid.tryb-ai > .mapcol{grid-column:1}
  .grid.tryb-ai > .tree{top:0;bottom:0}
  /* Panel warstw jest tu nakładką, więc kafelek centrujemy w odkrytej części mapy. */
  .grid.tryb-ai:has(> .tree:not(.hide)) > .czat:not(.przesuniety){left:calc(50% + var(--tw,250px) / 2);
    width:min(560px,calc(100% - var(--tw,250px) - 32px))}}`;
  document.head.appendChild(s);
})();

(function panelCzatu() {
  const p = document.createElement("section");
  p.className = "czat hide";
  p.id = "czat";
  p.innerHTML = `
    <div class="czat-h">
      <img class="czat-av" id="czatAv" alt="">
      <div class="czat-kto"><b>Steve</b><span>asystent mapy · pokazuje warstwy</span></div>
      <span class="czat-st" id="czatSt">…</span>
      <button class="icon-x" id="czatX" title="Zamknij czat"><svg viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8"/></svg></button>
    </div>
    <div class="czat-l" id="czatL"></div>
    <div class="czat-pisze" id="czatPisze" hidden>Steve pisze…</div>
    <div class="czat-karta" id="czatKarta"></div>
    ${["n", "s", "e", "w", "ne", "nw", "se", "sw"].map(r => `<span class="czat-rozm" data-r="${r}"></span>`).join("")}
    <div class="czat-f">
      <div class="czat-pow" id="czatPow">
        <button type="button" class="czat-pow-x" id="czatPowX" title="Ukryj podpowiedź"><svg viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8"/></svg></button>
        <b>Cześć, tu Steve.</b> Napisz zwykłymi słowami, co chcesz zobaczyć, a włączę albo wyłączę odpowiednie warstwy mapy. Kliknięty obiekt pokażę tutaj jako kartę. Na przykład:
        <div class="czat-pow-p"><button type="button" data-p="Pokaż kamery i ostrzeżenia pogodowe">Pokaż kamery i ostrzeżenia pogodowe</button><button type="button" data-p="Zostaw tylko kolej">Zostaw tylko kolej</button><button type="button" data-p="Gdzie są wodowskazy na rzekach?">Gdzie są wodowskazy na rzekach?</button><button type="button" data-p="Włącz linie wysokiego napięcia i elektrownie">Włącz linie wysokiego napięcia i elektrownie</button></div>
      </div>
      <form id="czatForm"><span class="czat-uchwyt" id="czatUchwyt" title="Przeciągnij, aby przesunąć"><svg viewBox="0 0 10 16"><circle cx="2.5" cy="3" r="1.5"/><circle cx="7.5" cy="3" r="1.5"/><circle cx="2.5" cy="8" r="1.5"/><circle cx="7.5" cy="8" r="1.5"/><circle cx="2.5" cy="13" r="1.5"/><circle cx="7.5" cy="13" r="1.5"/></svg></span><textarea id="czatIn" rows="1" placeholder="Napisz, co AI ma pokazać…"></textarea>
        <button type="submit" id="czatWyslij">Wyślij</button>
        <button type="button" class="icon-x czat-ai-x" id="czatAiX" title="Wyjdź z trybu AI (Ctrl+K)"><svg viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8"/></svg></button></form>
      <div class="czat-pasek" id="czatPasek" role="status"><span class="czat-krec"></span><span id="czatPasekT"></span></div>
      <div class="czat-k" id="czatK"></div>
    </div>`;
  $("#grid").insertBefore(p, $("#aside"));
  // Mapa cofa każde przewinięcie poza listą dozwolonych elementów (04-pojazdy.js),
  // bez tego lista wiadomości stała w miejscu i nie zjeżdżała do nowej odpowiedzi.
  WOLNO_PRZEWIJAC.push("czatL");
  // Avatar wbudowany (litera S): strona statyczna nie ma serwera z czat/avatar.
  $("#czatAv").src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#FABC06"/><text x="32" y="43" text-anchor="middle" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="30" font-weight="700" fill="#0B0B0B">S</text></svg>');

  const mi = document.createElement("button");
  mi.className = "mi"; mi.id = "miCzat";
  mi.innerHTML = '<span class="ck"></span>Czat ze Steve\'em<span class="k">Ctrl+J</span>';
  mi.addEventListener("click", () => pokazCzat());
  document.querySelector('[data-act="aside"].mi')?.after(mi);

  const miAI = document.createElement("button");
  miAI.className = "mi"; miAI.id = "miTrybAI";
  miAI.innerHTML = '<span class="ck"></span>Tryb AI<span class="k">Ctrl+K</span>';
  miAI.addEventListener("click", () => trybAI());
  mi.after(miAI);
  const btn = document.createElement("button");
  btn.id = "btnTrybAI"; btn.title = "Tryb AI: tylko mapa i czat (Ctrl+K)"; btn.textContent = "AI";
  btn.addEventListener("click", () => trybAI());
  document.querySelector(".mapctl")?.appendChild(btn);

  $("#czatX").addEventListener("click", () => TRYB_AI.on ? trybAI(false) : pokazCzat(false));
  $("#czatForm").addEventListener("submit", e => { e.preventDefault(); wyslijCzat(); });
  $("#czatAiX").addEventListener("click", () => trybAI(false));
  $("#czatPowX").addEventListener("click", () => $("#czat").classList.add("bez-pow"));
  $("#czatPow").addEventListener("click", e => {
    const b = e.target.closest("[data-p]");
    if (!b) return;
    $("#czatIn").value = b.dataset.p;
    wyslijCzat();
  });
  const pole = $("#czatIn");
  pole.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); wyslijCzat(); } });
  pole.addEventListener("input", () => { pole.style.height = "auto"; pole.style.height = Math.min(pole.scrollHeight, 120) + "px"; });
  document.addEventListener("keydown", e => {
    if (!e.ctrlKey) return;
    const k = e.key.toLowerCase();
    if (k === "j") { e.preventDefault(); pokazCzat(); }
    if (k === "k") { e.preventDefault(); trybAI(); }
  });
})();

// Tryb AI pamięta, które panele były otwarte, i przywraca je przy wyjściu:
// to tryb chwilowy, nie zmiana układu na stałe.
const TRYB_AI = {on: false, przed: null};
function trybAI(on = !TRYB_AI.on, bezFokusu) {
  if (on === TRYB_AI.on) return;
  const g = $("#grid"), widac = id => !$(id).classList.contains("hide");
  if (on) {
    // Panele zostają tak, jak były: tryb AI dokłada kafelek, nie sprząta ekranu.
    TRYB_AI.przed = {czat: widac("#czat")};
    g.classList.remove("z-czatem"); g.classList.add("tryb-ai");
    $("#czat").classList.remove("hide");
    if (TRYB_AI.rozmiar) rozmiarKafelka(...TRYB_AI.rozmiar);
    if (TRYB_AI.miejsce) requestAnimationFrame(() => polozKafelek(...TRYB_AI.miejsce));
    odswiezKarte();
  } else {
    g.classList.remove("tryb-ai");
    // Położenie z trybu AI nie może przeciec do panelu bocznego.
    const cz = $("#czat");
    cz.classList.remove("przesuniety", "ciagnie", "karta-dol", "z-karta", "ma-rozmiar", "zmienia");
    cz.style.left = cz.style.top = cz.style.bottom = cz.style.width = cz.style.height = "";
    pasekCzatu(null);
    const p = TRYB_AI.przed || {};
    $("#czat").classList.toggle("hide", !p.czat);
    g.classList.toggle("z-czatem", !!p.czat);
  }
  TRYB_AI.on = on;
  const ck = $("#miTrybAI .ck");
  if (ck) ck.textContent = on ? "✓" : "";
  $("#btnTrybAI")?.classList.toggle("ai-on", on);
  if (on) { if (!bezFokusu) $("#czatIn").focus(); uruchomCzat(); }
  setTimeout(() => { map.resize(); const l = $("#czatL"); l.scrollTop = l.scrollHeight; }, 30);
}

function pokazCzat(on) {
  // Ctrl+J w trybie AI: wyjście do zwykłego układu z czatem w panelu.
  if (TRYB_AI.on) { trybAI(false); if (on === false) return; on = true; }
  const p = $("#czat");
  p.classList.toggle("hide", on === undefined ? undefined : !on);
  const widac = !p.classList.contains("hide");
  $("#grid").classList.toggle("z-czatem", widac);
  const ck = $("#miCzat .ck");
  if (ck) ck.textContent = widac ? "✓" : "";
  if (widac) { $("#czatIn").focus(); uruchomCzat(); }
  setTimeout(() => map.resize(), 20);
}

function stanCzatu(st, opis) {
  CZAT.stan = st;
  const e = $("#czatSt");
  e.className = "czat-st " + st;
  e.textContent = {ok: "NA ŻYWO", wait: "…", err: "BŁĄD", off: "OFF"}[st];
  e.title = opis || "";
  // Pole zostaje aktywne zawsze: zablokowane wyglądało jak zepsuty czat.
  // Wyszarzony jest tylko przycisk, a Enter bez serwera nic nie wysyła.
  $("#czatWyslij").disabled = st !== "ok" || CZAT.zajety;
}

function dymek(kto, tekst) {
  const l = $("#czatL"), w = document.createElement("div");
  w.className = "czat-w " + kto;
  w.innerHTML = (kto === "on" ? `<img class="czat-av maly" src="${esc($("#czatAv").src)}" alt="">` : "")
    + `<div class="czat-d">${esc(tekst)}</div>`;
  l.appendChild(w);
  l.scrollTop = l.scrollHeight;
}

// Wydatki liczy Anthropic Console (limit na workspace'ie), pośrednik ich nie
// zna, więc zamiast licznika 0,00 $ pokazujemy samą informację o limicie.
function kosztCzatu() {
  $("#czatK").textContent = CZAT.limit ? `czat ma miesięczny limit; po jego wyczerpaniu wraca w kolejnym miesiącu` : "";
}

// Warstwy, które Steve może przełączać: wszystko poza podkładem i własnymi plikami.
function katalogCzatu() {
  return TREE.filter(g => g.id !== "podklad" && g.id !== "user")
    .flatMap(g => g.items.filter(it => !it.base).map(it => ({id: it.id, nazwa: it.label, grupa: g.label})));
}

function stanMapyCzatu() {
  const on = katalogCzatu().filter(w => ITEMS[w.id]?.on).map(w => w.id);
  return `[stan mapy: włączone warstwy: ${on.join(", ") || "żadna"}]`;
}

function zastosujCzat(w) {
  const znane = new Set(katalogCzatu().map(k => k.id));
  const wl = (w.wlacz || []).filter(i => znane.has(i)), wy = (w.wylacz || []).filter(i => znane.has(i));
  if (w.tylko) applyBulkToggle([...znane].filter(i => !wl.includes(i)).map(i => ITEMS[i]), false);
  if (wy.length) applyBulkToggle(wy.map(i => ITEMS[i]), false);
  if (wl.length) applyBulkToggle(wl.map(i => ITEMS[i]), true);
  const nazwy = ids => ids.map(i => ITEMS[i].label).join(", ");
  return [wl.length && `włączone: ${nazwy(wl)}`, wy.length && `wyłączone: ${nazwy(wy)}`, w.tylko && "pozostałe wyłączone"]
    .filter(Boolean).join("; ") || "bez zmian";
}

async function zapytajCzat() {
  // Limit czasu: zerwane połączenie (np. restart serwera) nie może zawiesić
  // czatu w stanie „Steve pisze…”. Serwer sam czeka na API do 90 s.
  let r;
  try {
    r = await fetch(CZAT_API + "/api/czat", {method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({wiadomosci: CZAT.wiadomosci, katalog: katalogCzatu()}), signal: AbortSignal.timeout(120000)});
  } catch (e) {
    stanCzatu("off", "czat niedostępny");
    sprawdzajSerwerCzatu();
    throw new Error("Czat chwilowo nie odpowiada. Spróbuj za chwilę.");
  }
  const d = await r.json().catch(() => ({blad: "Czat odpowiedział niezrozumiale. Spróbuj za chwilę."}));
  if (!r.ok) throw new Error(d.blad || `HTTP ${r.status}`);
  if (d.limit) { CZAT.wydano = d.wydano; CZAT.limit = d.limit; kosztCzatu(); }
  return d;
}

/* Karta obiektu w trybie AI. Zaznaczenie obiektu otwiera zwykle panel
   szczegółów (showAside w 08-zaznaczanie.js); w trybie AI przechwytujemy to
   i pokazujemy skrót w kafelku. Treść bierzemy z panelu, który i tak renderuje
   się w tle, więc karta zawsze zgadza się z panelem, także gdy zdjęcia
   dochodzą później. Kamera pokazuje swój podgląd, nie zdjęcia okolicy: zdjęcia
   z Commons „z okolicy” rzadko przedstawiają samą kamerę. */
const _showAside = showAside;
showAside = function (on) {
  if (TRYB_AI.on && on === true && !S.panelWlaczony) { odswiezKarte(); return; }
  return _showAside(on);
};

function mediaKarty(pbody, kamera) {
  if (kamera) {
    const obraz = pbody.querySelector("iframe.cam-embed, img.foto:not(#fotoSec img)");
    const link = [...pbody.querySelectorAll(".note a")].find(a => /podgląd|obraz/i.test(a.textContent));
    if (!obraz && !link) return "";
    return `<h4>Podgląd kamery</h4>${obraz ? obraz.outerHTML : ""}${link ? `<p class="note">${link.outerHTML}</p>` : ""}`;
  }
  const sek = pbody.querySelector("#fotoSec");
  if (!sek) return "";
  const glowne = sek.querySelector("img.foto"), miniatury = sek.querySelector(".fotos");
  if (!glowne && !miniatury) return sek.querySelector(".foto-wait") ? `<h4>Zdjęcia</h4><p class="note">Szukam zdjęć…</p>` : "";
  // Podpis autora zostaje zawsze: Commons to głównie CC BY-SA.
  const podpis = glowne ? glowne.nextElementSibling : [...sek.querySelectorAll(".foto-cap")].at(-1);
  let mini = "";
  if (!glowne && miniatury) {
    const kopia = miniatury.cloneNode(true);
    [...kopia.children].slice(2).forEach(a => a.remove());
    mini = kopia.outerHTML;
  }
  return `<h4>Zdjęcia</h4>${glowne ? glowne.outerHTML : mini}${podpis?.classList.contains("foto-cap") ? podpis.outerHTML : ""}`;
}

let kartaRamka = 0;
function odswiezKarte() {
  cancelAnimationFrame(kartaRamka);
  kartaRamka = requestAnimationFrame(() => {
    const cz = $("#czat"), k = $("#czatKarta"), sel = S.selected;
    if (!TRYB_AI.on || !sel) { cz.classList.remove("z-karta"); k.innerHTML = ""; return; }
    const pbody = $("#pbody"), tabela = pbody.querySelector(".kv")?.cloneNode(true);
    if (tabela) [...tabela.children].slice(8).forEach(e => e.remove());   // 4 wiersze (para dt/dd)
    const kamera = sel.src === "kamery";
    k.innerHTML = `<div class="k-tekst">${$("#phead").innerHTML}${tabela ? tabela.outerHTML : ""}</div>
      <div class="k-media">${mediaKarty(pbody, kamera)}</div>
      <div class="k-akcje">
        <button type="button" data-k="panel" title="Pełne szczegóły w panelu (wyjście z trybu AI)"><svg viewBox="0 0 12 12"><path d="M7 1.5h3.5V5M10.5 1.5 6.8 5.2M5 10.5H1.5V7M1.5 10.5l3.7-3.7"/></svg></button>
        <button type="button" data-k="zamknij" title="Zamknij kartę (Esc)"><svg viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8"/></svg></button>
      </div>`;
    if (!k.querySelector(".k-media").innerHTML.trim()) k.querySelector(".k-media").remove();
    cz.classList.add("z-karta");
    // Po zmianie wysokości kafelek wraca w granice mapy, od tej samej krawędzi.
    if (TRYB_AI.miejsce) polozKafelek(...TRYB_AI.miejsce);
  });
}

(function kartaObiektu() {
  $("#czatKarta").addEventListener("click", e => {
    const b = e.target.closest("[data-k]");
    if (!b) return;
    if (b.dataset.k === "zamknij") clearSel();
    if (b.dataset.k === "panel") przelaczPanel(true);
  });
  // Panel przerysowuje się sam (zdjęcia, odczyty na żywo, odznaczenie):
  // karta idzie za nim.
  const obs = new MutationObserver(() => { if (TRYB_AI.on) odswiezKarte(); });
  obs.observe($("#phead"), {childList: true, subtree: true});
  obs.observe($("#pbody"), {childList: true, subtree: true});
})();

let pasekCzasomierz = null;
function pasekCzatu(rodzaj, tekst) {
  const p = $("#czatPasek");
  clearTimeout(pasekCzasomierz);
  if (!rodzaj) { p.classList.remove("on"); return; }
  p.className = "czat-pasek on " + rodzaj;
  $("#czatPasekT").textContent = tekst;
  if (rodzaj !== "praca") pasekCzasomierz = setTimeout(() => p.classList.remove("on"), rodzaj === "gotowe" ? 1400 : 8000);
}

// Kafelek trybu AI można złapać (za uchwyt albo tło) i położyć w dowolnym
// miejscu mapy. Miejsce pamiętane do końca sesji strony, bez localStorage.
function polozKafelek(x, y) {
  const p = $("#czat"), g = $("#grid").getBoundingClientRect(), h = p.offsetHeight;
  x = Math.max(8, Math.min(x, g.width - p.offsetWidth - 8));
  y = Math.max(8, Math.min(y, g.height - h - 8));
  p.classList.add("przesuniety");
  p.style.left = x + "px";
  // Kafelek zakotwiczony przy bliższej krawędzi: karta obiektu rozwija się
  // w stronę środka mapy, a pole do pisania zostaje tam, gdzie je położono.
  const gora = y + h / 2 < g.height / 2;
  p.classList.toggle("karta-dol", gora);
  p.style.top = gora ? y + "px" : "auto";
  p.style.bottom = gora ? "auto" : (g.height - y - h) + "px";
  TRYB_AI.miejsce = [x, y];
}
(function przeciaganieKafelka() {
  const p = $("#czat");
  let chwyt = null;
  p.addEventListener("pointerdown", e => {
    if (!TRYB_AI.on || PION.matches || e.button !== 0 || e.target.closest("textarea,button,.czat-rozm,a,iframe")) return;   // w pionie ciągnie się arkusz (12-arkusz.js)
    const r = p.getBoundingClientRect(), g = $("#grid").getBoundingClientRect();
    chwyt = {dx: e.clientX - r.left, dy: e.clientY - r.top, gx: g.left, gy: g.top};
    p.classList.add("ciagnie");
    polozKafelek(r.left - g.left, r.top - g.top);
    p.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  p.addEventListener("pointermove", e => { if (chwyt) polozKafelek(e.clientX - chwyt.gx - chwyt.dx, e.clientY - chwyt.gy - chwyt.dy); });
  const pusc = () => { if (chwyt) { chwyt = null; p.classList.remove("ciagnie"); $("#czatIn").focus(); } };
  p.addEventListener("pointerup", pusc);
  p.addEventListener("pointercancel", pusc);
  window.addEventListener("resize", () => {
    if (TRYB_AI.on && TRYB_AI.rozmiar) rozmiarKafelka(...TRYB_AI.rozmiar);
    if (TRYB_AI.on && TRYB_AI.miejsce) polozKafelek(...TRYB_AI.miejsce);
  });
})();

// Zmiana rozmiaru kafelka za bok albo róg. Najmniej tyle, żeby zmieściło się
// pole do pisania; najwyżej cała mapa. Rozmiar pamiętany jak położenie.
const KAFEL_MIN_W = 360;
function rozmiarKafelka(w, h) {
  const p = $("#czat"), g = $("#grid").getBoundingClientRect();
  const minH = p.querySelector(".czat-f").offsetHeight + 4;
  w = Math.round(Math.max(KAFEL_MIN_W, Math.min(w, g.width - 16)));
  h = Math.round(Math.max(minH, Math.min(h, g.height - 16)));
  p.classList.add("ma-rozmiar");
  p.style.width = w + "px"; p.style.height = h + "px";
  TRYB_AI.rozmiar = [w, h];
  return [w, h];
}
(function zmianaRozmiaru() {
  const p = $("#czat");
  let start = null;
  p.addEventListener("pointerdown", e => {
    const u = e.target.closest(".czat-rozm");
    if (!u || !TRYB_AI.on || e.button !== 0) return;
    const r = p.getBoundingClientRect(), g = $("#grid").getBoundingClientRect();
    start = {kier: u.dataset.r, x: e.clientX, y: e.clientY, l: r.left - g.left, t: r.top - g.top, w: r.width, h: r.height};
    p.classList.add("zmienia");
    u.setPointerCapture(e.pointerId);
    e.preventDefault(); e.stopPropagation();
  });
  p.addEventListener("pointermove", e => {
    if (!start) return;
    const {kier, l, t, w, h} = start, dx = e.clientX - start.x, dy = e.clientY - start.y;
    let nw = w, nh = h;
    if (kier.includes("e")) nw = w + dx;
    if (kier.includes("w")) nw = w - dx;
    if (kier.includes("s")) nh = h + dy;
    if (kier.includes("n")) nh = h - dy;
    const [fw, fh] = rozmiarKafelka(nw, nh);
    // Ciągnięty bok się przesuwa, przeciwny stoi w miejscu.
    polozKafelek(kier.includes("w") ? l + w - fw : l, kier.includes("n") ? t + h - fh : t);
  });
  const koniec = () => { if (start) { start = null; p.classList.remove("zmienia"); } };
  p.addEventListener("pointerup", koniec);
  p.addEventListener("pointercancel", koniec);
})();

async function wyslijCzat() {
  const pole = $("#czatIn"), tekst = pole.value.trim();
  if (!tekst || CZAT.zajety) return;
  if (CZAT.stan !== "ok") { dymek("sys", "Czat chwilowo nie odpowiada, wiadomość czeka w polu. Spróbuj za chwilę."); return; }
  pole.value = ""; pole.style.height = "auto";
  $("#czat").classList.add("bez-pow");
  dymek("ja", tekst);
  CZAT.wiadomosci.push({role: "user", content: [{type: "text", text: tekst}, {type: "text", text: stanMapyCzatu()}]});
  CZAT.zajety = true; stanCzatu("ok"); $("#czatPisze").hidden = false;
  pasekCzatu("praca", "Trwa zmiana…");
  let zmiany = false, ostatni = "", blad = "";
  try {
    // Najwyżej 4 rundy narzędzia na jedną prośbę: dłuższa pętla to błąd, nie rozmowa.
    for (let runda = 0; runda < 4; runda++) {
      const d = await zapytajCzat();
      // Cała treść odpowiedzi wraca do historii bez zmian (także bloki myślenia):
      // API odrzuca historię z wyciętymi lub zmienionymi blokami.
      CZAT.wiadomosci.push({role: "assistant", content: d.content});
      for (const b of d.content) if (b.type === "text" && b.text.trim()) { dymek("on", b.text.trim()); ostatni = b.text.trim(); }
      if (d.stop_reason === "refusal") { dymek("sys", "Steve odmówił odpowiedzi na tę prośbę."); break; }
      if (d.stop_reason !== "tool_use") break;
      const wyniki = d.content.filter(b => b.type === "tool_use").map(b => {
        let tresc, zle = false;
        try { tresc = b.name === "pokaz_warstwy" ? (zmiany = true, zastosujCzat(b.input)) : (zle = true, "nieznane narzędzie"); }
        catch (e) { tresc = "błąd: " + e.message; zle = true; }
        return {type: "tool_result", tool_use_id: b.id, content: tresc, ...(zle ? {is_error: true} : {})};
      });
      CZAT.wiadomosci.push({role: "user", content: wyniki});
    }
  } catch (e) {
    // Wiadomość bez odpowiedzi wypada z historii, inaczej następna prośba
    // trafiłaby do API jako dwie wiadomości użytkownika z rzędu z pustą odpowiedzią.
    while (CZAT.wiadomosci.length && CZAT.wiadomosci.at(-1).role === "user") CZAT.wiadomosci.pop();
    dymek("sys", e.message);
    blad = e.message;
  } finally {
    CZAT.zajety = false; $("#czatPisze").hidden = true; stanCzatu(CZAT.stan);
    // Gdy Steve nic nie zmienił (dopytuje, odmawia), jego słowa trafiają na
    // pasek: w trybie AI rozmowy nie widać, a bez tego prośba przepadłaby bez śladu.
    if (blad) pasekCzatu("info", blad);
    else if (zmiany) pasekCzatu("gotowe", "Gotowe");
    else if (ostatni) pasekCzatu("info", ostatni);
    else pasekCzatu(null);
  }
}


// Serwer może wstać później niż strona (albo zostać zrestartowany): bez
// tego czat zostawał w stanie „off” do ręcznego odświeżenia strony.
let czatSprawdzanie = null;
async function sprawdzSerwerCzatu() {
  try {
    const r = await fetch(CZAT_API + "/api/czat/stan", {cache: "no-store", signal: AbortSignal.timeout(4000)});
    const d = r.ok ? await r.json() : null;
    if (!d?.gotowy) throw new Error();
    CZAT.wydano = d.wydano; CZAT.limit = d.limit; kosztCzatu();
    stanCzatu("ok");
    if (d.dostawca) $(".czat-kto span").textContent = `asystent mapy · ${d.dostawca === "gemini" ? "Gemini" : "Claude"}`;
    clearInterval(czatSprawdzanie); czatSprawdzanie = null;
    return true;
  } catch {
    return false;
  }
}
function sprawdzajSerwerCzatu() {
  if (!czatSprawdzanie) czatSprawdzanie = setInterval(sprawdzSerwerCzatu, 60_000);   // każde sprawdzenie to zapytanie do Workera
}

// Czat nie otwiera się sam i nie łączy się przy starcie: widok startowy mapy
// zostaje bez zmian, a pośrednik dostaje zapytanie dopiero od kogoś, kto czat otworzył.
let czatUruchomiony = false;
async function uruchomCzat() {
  if (czatUruchomiony) return;
  czatUruchomiony = true;
  if (!/^https?:$/.test(location.protocol)) {
    stanCzatu("off", "mapa otwarta z pliku");
    dymek("sys", "Czat działa na stronie mapa.dolnyslask.tech. W mapie otwartej z pliku jest wyłączony.");
    return;
  }
  stanCzatu("wait", "łączenie z czatem");
  if (await sprawdzSerwerCzatu()) return;
  stanCzatu("off", "czat niedostępny");
  dymek("sys", "Czat chwilowo nie odpowiada. Włączy się sam, bez odświeżania strony.");
  sprawdzajSerwerCzatu();
}

// Domyślny układ (decyzja właściciela, 12.2026): panel warstw i tryb AI.
// Bez fokusu w polu czatu, żeby skróty klawiszowe mapy działały od razu.
trybAI(true, true);
