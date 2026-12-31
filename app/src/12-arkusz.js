/* Pionowy telefon: widoki i warstwy jako arkusz wysuwany z dołu, pod paskiem
   „Napisz, co AI ma pokazać”. Arkusz ciągnie się za uchwyt (albo za nagłówek „Warstwy” / „Widoki”),
   puszczony nisko chowa się, stuknięcie w uchwyt chowa go i wysuwa.

   Schowany arkusz to ta sama klasa .hide co na komputerze, więc menu Widok,
   skrót i zapis stanu działają bez zmian. Reguły używają #grid, żeby wygrać
   z selektorami trybu AI z 10-czat.js. */
const PION = matchMedia("(orientation:portrait) and (max-width:767px)");

(function stylArkusza() {
  const s = document.createElement("style");
  s.textContent = `
.ark-uchwyt{display:none}
@media(orientation:portrait) and (max-width:767px){
  #grid{position:relative;display:flex;flex-direction:column;justify-content:flex-end;padding-bottom:var(--klaw,0px)}
  #grid>.mapcol{position:absolute;inset:0;border:0}
  #grid .kraw,#grid .grip,#grid .tree>.panel-x{display:none}

  #grid>.ark-uchwyt{order:1;flex:none;position:relative;z-index:44;display:flex;align-items:center;justify-content:center;
    width:100%;height:28px;margin:0;padding:0;border:0;border-radius:18px 18px 0 0;
    background:#fff;box-shadow:0 -10px 28px -14px rgba(15,23,42,.6);cursor:grab;touch-action:none}
  .ark-uchwyt::before{content:"";width:44px;height:5px;border-radius:999px;background:var(--ink-4)}
  .ark-ciagnie .ark-uchwyt::before{background:var(--ink)}

  #grid.tryb-ai>.czat{order:2;flex:none;position:relative;transform:none;z-index:45;max-height:none;
    left:auto!important;top:auto!important;bottom:auto!important;width:100%!important;height:auto!important;
    border:0;border-radius:0;box-shadow:none;background:#fff}
  /* Pisanie to najważniejsza czynność na mapie, więc pole ma
     najmocniejszy kontur na ekranie: gruba czarna ramka, a obok żółty przycisk. */
  #grid.tryb-ai>.czat .czat-f{padding:6px 14px 18px;background:#fff}
  #grid.tryb-ai>.czat.z-karta .czat-f{padding-top:15px}
  #grid.tryb-ai>.czat form{gap:12px;align-items:stretch}
  #grid.tryb-ai>.czat textarea{min-height:52px;scrollbar-width:none;padding:12px 14px;border:2.5px solid #0B0B0B;border-radius:12px;background:#fff;color:var(--ink);
    font-weight:500;line-height:24px;box-shadow:none}
  #grid.tryb-ai>.czat textarea::placeholder{color:#4b5058;opacity:1}
  #grid.tryb-ai>.czat textarea:focus{outline:0;box-shadow:0 0 0 3px rgba(11,11,11,.16)}
  #grid.tryb-ai>.czat #czatWyslij{min-width:88px;border:2.5px solid #0B0B0B;border-radius:12px;background:#FABC06;color:#0B0B0B;font-size:15px;font-weight:700}
  #grid.tryb-ai>.czat #czatWyslij:disabled{opacity:1;background:#EEF0F2;border-color:var(--rule-2);color:var(--ink-3)}
  /* Stan po wysłaniu nie może niczego przesuwać: praca i „gotowe” pokazują się w samym
     przycisku (i w polu, patrz niżej), a odpowiedź lub błąd jako dymek nad arkuszem. */
  #grid.tryb-ai>.czat #czatWyslij{position:relative}
  #grid.tryb-ai>.czat .czat-f:has(.czat-pasek.on.praca) #czatWyslij,
  #grid.tryb-ai>.czat .czat-f:has(.czat-pasek.on.gotowe) #czatWyslij{color:transparent;background:#FABC06;border-color:#0B0B0B}
  .czat-f:has(.czat-pasek.on.praca) #czatWyslij::after{content:"";position:absolute;left:50%;top:50%;width:22px;height:22px;margin:-11px;
    border:3px solid rgba(11,11,11,.22);border-top-color:#0B0B0B;border-radius:50%;animation:czatKrec .8s linear infinite}
  .czat-f:has(.czat-pasek.on.gotowe) #czatWyslij::after{content:"";position:absolute;left:50%;top:50%;width:18px;height:9px;margin:-8px 0 0 -9px;
    border:solid #0B0B0B;border-width:0 0 3px 3px;transform:rotate(-45deg)}
  #grid.tryb-ai>.czat .czat-pasek{position:absolute;left:12px;right:12px;bottom:calc(100% + 38px);margin:0;max-height:none;
    padding:10px 14px;border-radius:12px;background:#0B0B0B;color:#fff;font-size:13.5px;line-height:1.45;pointer-events:none;
    transition:opacity .2s;box-shadow:0 10px 26px -10px rgba(15,23,42,.6)}
  #grid.tryb-ai>.czat .czat-pasek.on{max-height:30vh;margin:0;overflow-y:auto;pointer-events:auto;touch-action:pan-y}
  /* Dla czytnika ekranu tekst zostaje, wzrokowo zastępuje go przycisk. */
  #grid.tryb-ai>.czat .czat-pasek.praca,#grid.tryb-ai>.czat .czat-pasek.gotowe{clip-path:inset(50%);pointer-events:none}
  #grid.tryb-ai>.czat .czat-pow,#grid.tryb-ai>.czat .czat-uchwyt,#grid.tryb-ai>.czat .czat-rozm{display:none}
  #grid.tryb-ai>.czat .czat-krec{display:none}
  #grid.tryb-ai>.czat .czat-f .czat-ai-x{top:-28px;right:4px;width:36px;height:28px;border:0;background:none;box-shadow:none}
  #grid.tryb-ai>.czat .czat-f .czat-ai-x svg{width:11px;height:11px}
  #grid.tryb-ai>.czat .czat-karta{order:0;border-bottom:1px solid var(--rule)!important;max-height:38vh;overflow-y:auto;touch-action:pan-y;padding-top:12px;border:0}

  #grid>.tree{order:3;background:#fff;flex:0 1 auto;position:relative;left:auto;top:auto;bottom:auto;z-index:43;
    width:100%;height:var(--ark,240px);min-height:0;border:0;border-top:1px solid var(--rule);box-shadow:none;
    overflow:hidden;transition:height .24s var(--ease)}
  #grid>.tree.hide{height:0;border:0}
  /* W trakcie ciągnięcia zawartość zostaje widoczna także tuż przed schowaniem. */
  #grid.ark-ciagnie>.tree{transition:none}
  #grid.z-klaw>.tree{height:0;border:0}

  /* Warstwy po lewej, widoki po prawej, każda kolumna przewija się osobno. */
  .tree .tree-scroll{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);
    grid-template-rows:auto minmax(0,1fr);overflow:hidden}
  .tree .tree-h{grid-area:1/1;position:static;background:none;margin:0;padding:9px 8px 7px 12px;border:0;gap:4px}
  .tree .tree-h .lnkbtn{padding:4px 8px}
  .tree .tree-h,.tree .pre-h{touch-action:none;user-select:none}
  .tree .pre-h{grid-area:1/2;display:flex;align-items:center;padding:9px 12px 7px;border-left:1px solid var(--rule)}
  .tree .tree-scroll .tree-b,.tree .presety{min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
  .tree .tree-scroll .tree-b{grid-area:2/1;padding-top:0}
  .tree .presety{grid-area:2/2;flex-wrap:nowrap;padding:4px 10px 14px;border-left:1px solid var(--rule)}
  .tree .pre{flex:none;height:40px}
  .tree .tnode>button{padding:10px 8px 10px 12px;gap:6px;white-space:normal}
  .tree .lyr{padding:8px 8px 8px 14px;gap:7px}
  .tree .lyr .lb{white-space:normal;line-height:1.25}
  @media(max-width:360px){#grid.tryb-ai>.czat textarea::placeholder{font-size:14px}
    #grid.tryb-ai>.czat .czat-f{padding-left:12px;padding-right:12px}#grid.tryb-ai>.czat form{gap:10px}
    #grid.tryb-ai>.czat textarea{padding-left:10px;padding-right:6px}#grid.tryb-ai>.czat #czatWyslij{min-width:0;padding:8px 10px}
    .tree .tree-h{letter-spacing:.02em;padding-left:10px;padding-right:4px}
    .tree .tree-h .lnkbtn{padding:4px 6px;font-size:10px}.tree .tree-h-r{gap:2px}}
  .tree .tlo-karty{grid-template-columns:repeat(2,minmax(0,1fr))}

  /* Skala i atrybucja zawsze nad arkuszem. */
  .maplibregl-ctrl-bottom-left,.maplibregl-ctrl-bottom-right{bottom:var(--dol,0px)}

  /* Szczegóły i pełny czat zajmują cały obszar mapy. */
  #grid>aside{inset:0;width:100%;z-index:60;border:0}
  #grid.z-czatem>.czat{inset:0;width:100%;z-index:50;border:0}

  .menubar .mb{position:static}
  .menubar .mb>button{padding:0 9px}
  .menubar .menu{left:8px;right:8px;min-width:0}
  .menubar .mi{padding:10px}
  .statusbar{height:calc(32px + env(safe-area-inset-bottom));padding-bottom:env(safe-area-inset-bottom)}
}`;
  document.head.appendChild(s);
})();

(function arkusz() {
  const g = $("#grid"), t = $("#tree"), cz = $("#czat");
  const u = document.createElement("button");
  u.type = "button"; u.className = "ark-uchwyt"; u.id = "arkUchwyt";
  u.setAttribute("aria-controls", "tree");
  g.insertBefore(u, cz);
  WOLNO_PRZEWIJAC.push("presety", "czatKarta", "czatPasek", "czatIn");

  const ZAMKNIJ = 80, MIN = 130;
  const wysDolu = () => u.offsetHeight + (TRYB_AI.on ? cz.offsetHeight : 0);
  const maks = () => Math.max(MIN, g.clientHeight - wysDolu() - 70);   // nad arkuszem zostaje pasek mapy
  const przytnij = h => Math.round(Math.max(MIN, Math.min(maks(), h)));
  // Zapis to część wysokości ekranu, nie piksele: inny telefon, ta sama proporcja.
  let czesc = store.get("ark", .34);
  const ustaw = h => g.style.setProperty("--ark", h + "px");
  const otwarty = () => !t.classList.contains("hide");
  const opisz = () => {
    const o = otwarty();
    u.setAttribute("aria-expanded", o);
    u.setAttribute("aria-label", o ? "Schowaj widoki i warstwy" : "Pokaż widoki i warstwy");
    u.title = o ? "Przeciągnij, aby zmienić wysokość. Stuknij, aby schować" : "Przeciągnij w górę albo stuknij, aby pokazać widoki i warstwy";
  };

  // Margines mapy: „środek” i dopasowania liczą się od części nad arkuszem.
  function marginesMapy(ms = 220) {
    const dol = PION.matches ? Math.min(wysDolu() + (otwarty() ? przytnij(czesc * g.clientHeight) : 0), g.clientHeight * .6) : 0;
    map.easeTo({padding: {top: 0, left: 0, right: 0, bottom: dol}, duration: ms});
  }
  function pokaz(on) {
    if (on) ustaw(przytnij(czesc * g.clientHeight));
    if (on !== otwarty()) showTree(on);
    marginesMapy();
  }

  let c = null, stukniecieObsluzone = false;
  const start = e => {
    if (!PION.matches || e.button !== 0 || c) return;
    if (e.currentTarget === cz && (!TRYB_AI.on || e.target.closest("textarea,button,a,iframe,.czat-karta"))) return;
    if (e.currentTarget === t && (!e.target.closest(".pre-h,.tree-h") || e.target.closest("button"))) return;
    c = {id: e.pointerId, y: e.clientY, h: otwarty() ? t.offsetHeight : 0, byl: otwarty(), ruch: false, slad: [[e.timeStamp, e.clientY]]};
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const ruch = e => {
    if (!c || e.pointerId !== c.id) return;
    const dy = c.y - e.clientY;
    if (!c.ruch) {
      if (Math.abs(dy) < 6) return;
      c.ruch = true;
      g.classList.add("ark-ciagnie");
      if (!c.byl) { ustaw(0); t.classList.remove("hide"); }
    }
    c.slad.push([e.timeStamp, e.clientY]);
    ustaw(Math.max(0, Math.min(maks(), c.h + dy)));
  };
  const koniec = e => {
    if (!c || e.pointerId !== c.id) return;
    const k = c; c = null;
    if (!k.ruch) return;
    // Po przeciągnięciu przeglądarka wysyła też click; bez tego uchwyt od razu by się przełączył.
    stukniecieObsluzone = true; setTimeout(() => { stukniecieObsluzone = false; }, 0);
    // Machnięcie: prędkość z ostatnich 120 ms, w px/ms, w górę dodatnia.
    const slad = k.slad.filter(p => e.timeStamp - p[0] < 120), [t0, y0] = slad[0] || [0, 0];
    const h = t.offsetHeight, v = slad.length > 1 ? (y0 - slad.at(-1)[1]) / Math.max(16, e.timeStamp - t0) : 0;
    g.classList.remove("ark-ciagnie");
    const zamknij = v < -.6 || (v < .6 && h < ZAMKNIJ);
    if (!zamknij) {
      czesc = przytnij(v > .6 ? Math.max(h, g.clientHeight * .6) : h) / g.clientHeight;
      store.set("ark", czesc);
    }
    if (zamknij) { t.classList.add("hide"); refreshChecks(); marginesMapy(); }
    else pokaz(true);
  };
  for (const el of [u, cz, t]) {
    el.addEventListener("pointerdown", start);
    el.addEventListener("pointermove", ruch);
    el.addEventListener("pointerup", koniec);
    el.addEventListener("pointercancel", koniec);
  }
  u.addEventListener("click", () => { if (!stukniecieObsluzone) pokaz(!otwarty()); });

  // Panel można też przełączyć z menu Widok, stąd obserwacja klasy, a nie samych zdarzeń.
  new MutationObserver(opisz).observe(t, {attributes: true, attributeFilter: ["class"]});
  // Karta klikniętego obiektu razem z otwartym arkuszem zasłoniłaby całą mapę,
  // więc na czas karty arkusz się chowa i wraca po jej zamknięciu.
  let schowanyDlaKarty = false, bylaKarta = false;
  new MutationObserver(() => {
    const karta = PION.matches && cz.classList.contains("z-karta");
    if (karta === bylaKarta) return;
    bylaKarta = karta;
    if (karta) { schowanyDlaKarty = otwarty(); if (schowanyDlaKarty) showTree(false); }
    else { if (schowanyDlaKarty && !otwarty() && PION.matches) showTree(true); schowanyDlaKarty = false; }
  }).observe(cz, {attributes: true, attributeFilter: ["class"]});
  // Pole po wysłaniu jest puste, więc podpowiedź mówi, że trwa praca.
  const pole = $("#czatIn"), podpowiedz = pole.placeholder;
  new MutationObserver(() => {
    const p = $("#czatPasek").classList, praca = PION.matches && p.contains("on") && p.contains("praca");
    pole.placeholder = praca ? "Trwa zmiana…" : podpowiedz;
  }).observe($("#czatPasek"), {attributes: true, attributeFilter: ["class"]});
  const mierz = new ResizeObserver(() => {
    if (PION.matches) g.style.setProperty("--dol", Math.round(g.getBoundingClientRect().bottom - u.getBoundingClientRect().top) + "px");
  });
  [t, cz, g].forEach(el => mierz.observe(el));

  // Klawiatura ekranowa zwykle nie zmienia wysokości strony, tylko ją zasłania, więc pasek
  // do pisania trzeba podnieść samemu. Mierzymy, ile siatki wystaje pod widoczny obszar.
  // Nie z window.innerHeight: Chrome na Androidzie liczy je razem z paskiem adresu
  // i pasek do pisania wisiał kilkadziesiąt pikseli nad klawiaturą.
  const vv = window.visualViewport;
  function klawiatura() {
    const zas = PION.matches && vv.scale < 1.05 ? Math.round(g.getBoundingClientRect().bottom - vv.offsetTop - vv.height) : 0;
    // Drugi warunek: przeglądarki, które przy klawiaturze zmniejszają samą stronę.
    const jest = zas > 60 || (PION.matches && document.activeElement === pole && vv.height < screen.height * .7);
    g.classList.toggle("z-klaw", jest);
    g.style.setProperty("--klaw", (jest ? Math.max(0, zas) : 0) + "px");
  }
  if (vv) {
    // Układ strony dogania klawiaturę z opóźnieniem, stąd ponowne pomiary.
    const zmierz = () => { klawiatura(); for (const ms of [60, 250, 600]) setTimeout(klawiatura, ms); };
    vv.addEventListener("resize", zmierz); vv.addEventListener("scroll", klawiatura);
    pole.addEventListener("focus", zmierz); pole.addEventListener("blur", zmierz);
    new ResizeObserver(klawiatura).observe(document.querySelector(".app"));
  }
  // 10-czat.js ustawia wysokość bez ramki pola, więc przy grubej ramce brakowało kilku pikseli.
  pole.addEventListener("input", () => {
    if (PION.matches) pole.style.height = parseFloat(pole.style.height) + pole.offsetHeight - pole.clientHeight + "px";
  });

  // Stały kadr startowy jest pod szeroki ekran; w pionie dopasowujemy całe województwo.
  const obrys = new maplibregl.LngLatBounds();
  const zbierz = p => typeof p[0] === "number" ? obrys.extend(p) : p.forEach(zbierz);
  D.layers["woj-obrys"].features.forEach(f => zbierz(f.geometry.coordinates));
  const calyRegion = ms => map.fitBounds(obrys, {padding: 14, pitch: 0, bearing: 0, duration: ms});
  const homeSzeroki = ACT.home;
  ACT.home = () => { if (!PION.matches) return homeSzeroki(); if (S.globe) setGlobe(false); calyRegion(800); };

  function uklad() {
    opisz();
    if (PION.matches) ustaw(przytnij(czesc * g.clientHeight));
    if (vv) klawiatura();
    marginesMapy(0);
    map.resize();
  }
  PION.addEventListener("change", () => requestAnimationFrame(uklad));
  uklad();
  if (PION.matches) calyRegion(0);
})();
