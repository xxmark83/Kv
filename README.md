# Quake Reborn · Ironstorm

Ironstorm přidává vizuální vrstvu do hratelného E1M1. Hlavní nabídka zachovává samostatnou studii průmyslové brány. Původní mapu a pravidla čte aplikace z přibalené distribuce Quake Shareware 1.06. Jde o nezávislý projekt.

## Spuštění

1. Spusťte `npm ci` a `npm run build` v Node.js 24. Lze také použít přiloženou složku `dist` v distribučním ZIPu.
2. Spusťte `python3 tools/preview.py` a otevřete `http://localhost:3000`. Mimo localhost potřebuje WebGPU HTTPS.
3. Zvolte **New game**. Prohlížeč automaticky načte přibalený archiv Quake Shareware 1.06 (9,1 MB), ověří jej a otevře E1M1. Tlačítko **Load saved game** stejným způsobem obnoví uloženou pozici po návratu na stránku.

WASD ovládá pohyb, klik do hry zachytí myš, levé tlačítko střílí, mezerník skáče a číselné klávesy mění zbraň. Esc otevře pauzu, uložení, načtení a restart. Pozice je uložena v localStorage stejného webového původu. Dotyková verze má analogovou páčku pro pohyb, pravou plochu pro rozhlížení a akční tlačítka. Standardní gamepad používá levou a pravou páčku, RT pro střelbu, A pro skok a RB pro další zbraň.

**Inspect chamber** umožňuje tažením obhlížet vlastní studijní scénu. V nastavení se mění obtížnost, FOV, hlasitost, citlivost, rozlišení studie a pohyb kamery. Při příštím spuštění hry platí nastavení **Ironstorm · level materials and effects** pro celkovou úpravu prostředí. **Sculpted architecture and damage** ovládá členění povrchů a speciální kovové konstrukce. **WebGPU world surfaces** vybírá vykreslování světa. Po vypnutí WebGPU zůstane zjednodušená verze efektů ve WebGL. Volba Graphics platí pro hru, rozlišení nabídky má vlastní nastavení.

## Architektura

- `src/archive.ts` ověřuje hranice adresáře PAK a všech 15 sekcí BSP29. Před předáním souboru historickému enginu vyžaduje přesný SHA-256 originálního balíku. `src/distribution.ts` používá WASM libarchive ve workeru a vybírá známé členy ověřeného souboru. Instalační EXE se nespouštějí. Pro export PAKu do soukromé složky je k dispozici také `python3 tools/import_shareware.py quake106.zip /cesta/k/soukromym-datum` na systému s libarchive.
- `public/runtime/WebQuake` poskytuje port enginu, server, QuakeC VM, predikci klienta, kolize, zvuky a původní animace. `bridge.js` připojí read-only soubory v paměti a spustí `map e1m1`. Pevný krok této integrace je 1/72 s. Mezivýsledky simulace při dohánění času nevyžadují nový snímek. Časování nebylo porovnáno s DOS verzí po jednotlivých ticích.
- `world-gpu.js` a `world.wgsl` kreslí neprůhledné povrchy světa z rozsahů vrcholů zvolených originálním BSP/PVS. Čtou skutečné paletové mipmapy, atlas osvětlení, animované světelné styly, kameru a dynamický lightmap kanál. V druhém canvasu WebGL zachová hloubku světa pro správné zakrytí nepřátel a vykreslí modely, pohyblivé objekty, kapaliny, částice a HUD. Podvodní deformaci obsluhuje celý referenční průchod. Tato smíšená cesta vyžaduje oba kontexty a dosud zdvojuje část geometrické práce.
- `src/chamber.ts` vytváří halu, segmentovaný prstenec, šrouby, vedení, servisní lávku, mlžné sprites a světelné filamenty. Geometrii seskupuje podle materiálu. Three.js WebGPURenderer používá TSL pro energetické pole. Barevné, normálové a drsnostní mapy vznikají ze stejného reprodukovatelného generátoru. Při ztrátě zařízení se menu pokusí obnovit přes WebGL 2. Při výpadku pouze nativní vrstvy světa přebírá její práci referenční renderer.
- Nezávislá hala představuje výtvarnou studii. Pro E1M1 přidávají moduly `sculpt.js` a `level-art.js` renderovací geometrii nad viditelnými plochami. `ironstorm.js` osazuje vstup, most, komoru brány a stěny podle regionu. Ruční umístění využívá indexy ploch výhradně v ověřené verzi E1M1. Při změně dat je nutné kotvy znovu zkontrolovat.
- `storm.js` předpočítá otevřené sloupce podle horních ploch BSP. Pohyblivé střechy se do masky za běhu nepromítnou. `world.wgsl` používá osvětlení z atlasu, čtyři místní světla, mapy koroze a vlhkosti a na vyšších profilech odrazy v obrazovém prostoru a výpočetní průchod mlhy. Modely z WebGL se do těchto odrazů nedostanou. Detaily nemění kolizní obálku, při pohledu zblízka se proto mohou částečně překrývat s hráčem.
- Na prvních čtyřech profilech řídí hra podle rychlosti snímků kvalitu efektů a poté rozlišení. Cinematic Reference ponechává plnou kvalitu. Volba Reduce lightning potlačuje záblesky bouřky.

## Ověření

`npm test` spouští syntetické testy hranic. `QUAKE_TEST_PAK=/cesta/pak0.pak npm test` přidá porovnání původního E1M1 s `qa/baseline.json`. Pro integrační test je potřeba Python Playwright, Chromium a běžící náhled. Příkaz je `python3 qa/browser.py`. Volitelný argument `--chromium` nastaví systémový prohlížeč. Test může vytvořit snímek vlastní haly.

Při použití softwarového Vulkan adaptéru bez sdílení obrazových bufferů s kompozitorem lze nastavit `QUAKE_OFFSCREEN=1`. Test přečte pixely vyrenderované WebGPU pomocí copyTextureToBuffer. Testovací vrstva je pouze v qa a není součástí produkčního buildu. Výsledky, meze ověření a vizuální rozbor jsou v QA.md. Původ dat a licence jsou v SOURCES.md.


### Kontrola Ironstorm

Při spuštěném lokálním serveru lze zaznamenat jedenáct shodných pohledů při vypnutých a zapnutých detailech, pak sestavit soukromou galerii. Kontrola používá Chromium a Python Playwright, testovací režim čte výstup WebGPU mimo kompozitor. Snímky uchovávejte mimo veřejný adresář.

```sh
python3 qa/environment.py ../private/ironstorm --url http://127.0.0.1:3000
node qa/iron-gallery.mjs ../private/ironstorm ../Ironstorm.html
QUAKE_URL=http://127.0.0.1:3000 python3 qa/touch.py
```
