# Quake Reborn · Cinematic Storm

Nezávislá vizuální úprava existujícího hratelného projektu. Hlavní nabídka zobrazuje vlastní 3D scénu. Ve hře renderer čte původní E1M1 a pravidla z ověřeného archivu Quake Shareware 1.06. Není to oficiální vydání id Software. Aktuální výsledky a omezení shrnuje [audit](STORM.md).

## Spuštění

1. Spusťte `npm ci` a `npm run build` v Node.js 24. Vite vytvoří produkční složku `dist`.
2. Spusťte `python3 tools/preview.py` a otevřete `http://localhost:3000`. Mimo localhost potřebuje WebGPU HTTPS.
3. Zvolte **New game**. Prohlížeč automaticky načte přibalený archiv Quake Shareware 1.06 (9,1 MB), ověří jej a otevře E1M1. Tlačítko **Load saved game** stejným způsobem obnoví uloženou pozici po návratu na stránku.

WASD ovládá pohyb, klik do hry zachytí myš, levé tlačítko střílí, mezerník skáče a číselné klávesy mění zbraň. Esc otevře pauzu, uložení, načtení a restart. Pozice je uložena v localStorage stejného webového původu. Dotyková verze má analogovou páčku pro pohyb, pravou plochu pro rozhlížení a akční tlačítka. Standardní gamepad používá levou a pravou páčku, RT pro střelbu, A pro skok a RB pro další zbraň.

**Inspect chamber** umožňuje tažením obhlížet vlastní studijní scénu. V nastavení se mění obtížnost, FOV, hlasitost, citlivost, grafický profil, detail prostředí, rozlišení nabídky, zobrazení FPS, blesky a pohyb kamery. Přepínač **WebGPU world surfaces** umožňuje srovnání s referenčním vykreslením E1M1 při příštím spuštění.

## Architektura

- `src/archive.ts` ověřuje hranice adresáře PAK a všech 15 sekcí BSP29. Před předáním souboru historickému enginu vyžaduje přesný SHA-256 originálního balíku. `src/distribution.ts` používá WASM libarchive ve workeru a vybírá známé členy ověřeného souboru. Instalační EXE se nespouštějí. Pro export PAKu do soukromé složky je k dispozici také `python3 tools/import_shareware.py quake106.zip /cesta/k/soukromym-datum` na systému s libarchive.
- `public/runtime/WebQuake` poskytuje port enginu, server, QuakeC VM, predikci klienta, kolize, zvuky a původní animace. `bridge.js` připojí read-only soubory v paměti a spustí `map e1m1`. Pevný krok této integrace je 1/72 s. Mezivýsledky simulace při dohánění času nevyžadují nový snímek. Časování nebylo porovnáno s DOS verzí po jednotlivých ticích.
- `world-gpu.js` a `world.wgsl` kreslí viditelné povrchy světa a výstroj budov do barevného, normálového a hloubkového bufferu. Čtou originální světelné mapy, styly světel a dynamické zdroje. Compute shader integruje mlhu. Závěrečný průchod přidává podle profilu odrazy, kontaktní stínování, záři a kompresi jasů.
- WebGL nad světem zachovává hloubku pro vykreslení modelů, pohyblivých objektů, oblohy, kapalin, částic a HUD. Pod vodou, při ztrátě zařízení nebo vypnutí WebGPU přebírá celý obraz. Hybridní cesta vyžaduje druhý průchod geometrií kvůli hloubce.
- `sculpt.js` a `level-art.js` generují samostatnou vizuální geometrii. `storm.js` analyzuje stropy, umístění světel a průchodů. Žádná z těchto vrstev nevkládá dekorace do serverových kolizí.
- `src/chamber.ts` používá Three.js WebGPURenderer, TSL, planární odraz, dávkování geometrie, světla a instancované záře v menu. Při ztrátě zařízení se pokusí obnovit menu přes WebGL 2. `src/sound.ts` generuje déšť, hrom a brum po první interakci uživatele.
- V nastavení vypněte **Enhanced level materials and effects** pro původní vzhled světa. **Sculpted architecture and damage** vypíná tesanou geometrii, **WebGPU world surfaces** přepíná backend hry. Změny světa platí při příštím spuštění z menu.

## Ověření

`npm test` spouští syntetické testy hranic. `QUAKE_TEST_PAK=/cesta/pak0.pak npm test` přidá porovnání původního E1M1 s `qa/baseline.json`. Pro integrační test je potřeba Python Playwright, Chromium a běžící náhled. Příkaz je `python3 qa/browser.py`. Volitelný argument `--chromium` nastaví systémový prohlížeč. Test může vytvořit snímek vlastní haly.

Při použití softwarového Vulkan adaptéru bez sdílení obrazových bufferů s kompozitorem lze nastavit `QUAKE_OFFSCREEN=1`. Test přečte pixely vyrenderované WebGPU pomocí copyTextureToBuffer. Testovací vrstva je pouze v qa a není součástí produkčního buildu. Výsledky této verze a reprodukovatelné příkazy jsou v STORM.md. QA.md popisuje původní vydání. Původ dat a licence jsou v SOURCES.md.
