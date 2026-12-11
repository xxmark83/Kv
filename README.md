# Quake Reborn

První hratelná implementace E1M1 a samostatná studie průmyslové brány pro WebGPU. Původní mapu a pravidla čte aplikace z místní distribuce Quake Shareware 1.06. Jde o nezávislý projekt.

## Spuštění

1. Spusťte `npm ci` a `npm run build` v Node.js 24. Lze také použít přiloženou složku `dist` v distribučním ZIPu.
2. Spusťte `python3 tools/preview.py` a otevřete `http://localhost:3000`. Mimo localhost potřebuje WebGPU HTTPS.
3. Zvolte **New game → Choose local file** a vyberte původní **quake106.zip** nebo **pak0.pak** z verze 1.06. Odkaz na distribuci je přímo v dialogu. Data zůstávají v paměti prohlížeče. Po zavření stránky je bude třeba zvolit znovu.

WASD ovládá pohyb, klik do hry zachytí myš, levé tlačítko střílí, mezerník skáče a číselné klávesy mění zbraň. Esc otevře pauzu, uložení, načtení a restart. Pozice je uložena v localStorage stejného webového původu. Dotyková verze má analogovou páčku pro pohyb, pravou plochu pro rozhlížení a akční tlačítka. Standardní gamepad používá levou a pravou páčku, RT pro střelbu, A pro skok a RB pro další zbraň.

**Inspect chamber** umožňuje tažením obhlížet vlastní studijní scénu. V nastavení se mění obtížnost, FOV, hlasitost, citlivost, rozlišení studie a pohyb kamery. Přepínač **WebGPU world surfaces** umožňuje srovnání s referenčním vykreslením E1M1 při příštím spuštění.

## Architektura

- `src/archive.ts` ověřuje hranice adresáře PAK a všech 15 sekcí BSP29. Před předáním souboru historickému enginu vyžaduje přesný SHA-256 originálního balíku. `src/distribution.ts` používá WASM libarchive ve workeru a vybírá známé členy ověřeného souboru. Instalační EXE se nespouštějí. Pro export PAKu do soukromé složky je k dispozici také `python3 tools/import_shareware.py quake106.zip /cesta/k/soukromym-datum` na systému s libarchive.
- `public/runtime/WebQuake` poskytuje port enginu, server, QuakeC VM, predikci klienta, kolize, zvuky a původní animace. `bridge.js` připojí read-only soubory v paměti a spustí `map e1m1`. Pevný krok této integrace je 1/72 s. Mezivýsledky simulace při dohánění času nevyžadují nový snímek. Časování nebylo porovnáno s DOS verzí po jednotlivých ticích.
- `world-gpu.js` a `world.wgsl` kreslí neprůhledné povrchy světa z rozsahů vrcholů zvolených originálním BSP/PVS. Čtou skutečné paletové mipmapy, atlas osvětlení, animované světelné styly, kameru a dynamický lightmap kanál. V druhém canvasu WebGL zachová hloubku světa pro správné zakrytí nepřátel a vykreslí modely, pohyblivé objekty, kapaliny, částice a HUD. Podvodní deformaci obsluhuje celý referenční průchod. Tato smíšená cesta vyžaduje oba kontexty a dosud zdvojuje část geometrické práce.
- `src/chamber.ts` vytváří halu, segmentovaný prstenec, šrouby, vedení, servisní lávku, mlžné sprites a světelné filamenty. Geometrii seskupuje podle materiálu. Three.js WebGPURenderer používá TSL pro energetické pole. Barevné, normálové a drsnostní mapy vznikají ze stejného reprodukovatelného generátoru. Při ztrátě zařízení se menu pokusí obnovit přes WebGL 2. Při výpadku pouze nativní vrstvy světa přebírá její práci referenční renderer.
- Nezávislá hala představuje výtvarnou studii. V E1M1 zůstává původní obsah. Vývoj nové sady výtvarných assetů a oprávnění k odvozenému zpracování jsou otevřené. Vizuální a výkonové cíle AAA nejsou splněny.

## Ověření

`npm test` spouští syntetické testy hranic. `QUAKE_TEST_PAK=/cesta/pak0.pak npm test` přidá porovnání původního E1M1 s `qa/baseline.json`. Pro integrační test je potřeba Python Playwright, Chromium a běžící náhled. Příkaz je `python3 qa/browser.py /cesta/quake106.zip`. Volitelný argument `--chromium` nastaví systémový prohlížeč. Test může vytvořit snímek vlastní haly.

Při použití softwarového Vulkan adaptéru bez sdílení obrazových bufferů s kompozitorem lze nastavit `QUAKE_OFFSCREEN=1`. Test přečte pixely vyrenderované WebGPU pomocí copyTextureToBuffer. Testovací vrstva je pouze v qa a není součástí produkčního buildu. Výsledky, meze ověření a vizuální rozbor jsou v QA.md. Původ dat a licence jsou v SOURCES.md.
