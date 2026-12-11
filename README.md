# Quake Reborn

První hratelná implementace E1M1 a samostatná studie průmyslové brány pro WebGPU. Původní mapu a pravidla čte aplikace z přibalené distribuce Quake Shareware 1.06. Jde o nezávislý projekt.

## Spuštění

1. Spusťte `npm ci` a `npm run build` v Node.js 24. Lze také použít přiloženou složku `dist` v distribučním ZIPu.
2. Spusťte `python3 tools/preview.py` a otevřete `http://localhost:3000`. Mimo localhost potřebuje WebGPU HTTPS.
3. Zvolte **New game**. Prohlížeč automaticky načte přibalený archiv Quake Shareware 1.06 (9,1 MB), ověří jej a otevře E1M1. Tlačítko **Load saved game** stejným způsobem obnoví uloženou pozici po návratu na stránku.

WASD ovládá pohyb, klik do hry zachytí myš, levé tlačítko střílí, mezerník skáče a číselné klávesy mění zbraň. Esc otevře pauzu, uložení, načtení a restart. Pozice je uložena v localStorage stejného webového původu. Dotyková verze má vlevo analogovou páčku a vpravo plochu pro rozhlížení. Při držení tlačítka Fire lze jeho tažením zároveň mířit. Jump a Weapon mají vlastní tlačítka. Nastavení **Show in-game FPS** ovládá ukazatel snímkové frekvence. Standardní gamepad používá levou a pravou páčku, RT pro střelbu, A pro skok a RB pro další zbraň.

**Inspect chamber** umožňuje tažením obhlížet vlastní studijní scénu. V nastavení se mění obtížnost, FOV, hlasitost, citlivost, rozlišení studie a pohyb kamery. **Enhanced level materials and effects** přepíná novou výtvarnou vrstvu při příštím spuštění hry. **Sculpted architecture and damage** v rámci této vrstvy zapíná prostorové poškození při dalším spuštění. **WebGPU world surfaces** vybírá backend pro pevné povrchy mapy. Backend je možné zvolit nezávisle.

## Architektura

- `src/archive.ts` ověřuje hranice adresáře PAK a všech 15 sekcí BSP29. Před předáním souboru historickému enginu vyžaduje přesný SHA-256 originálního balíku. `src/distribution.ts` používá WASM libarchive ve workeru a vybírá známé členy ověřeného souboru. Instalační EXE se nespouštějí. Pro export PAKu do soukromé složky je k dispozici také `python3 tools/import_shareware.py quake106.zip /cesta/k/soukromym-datum` na systému s libarchive.
- `public/runtime/WebQuake` poskytuje port enginu, server, QuakeC VM, predikci klienta, kolize, zvuky a původní animace. `bridge.js` připojí read-only soubory v paměti a spustí `map e1m1`. Pevný krok této integrace je 1/72 s. Obraz se vykresluje v rytmu displeje s interpolovanou polohou kamery a zbraně mezi posledními dvěma kroky simulace. Časování nebylo porovnáno s DOS verzí po jednotlivých ticích.
- `world-gpu.js` a `world.wgsl` kreslí neprůhledné povrchy světa z rozsahů vrcholů zvolených originálním BSP/PVS. Čtou skutečné paletové mipmapy, atlas osvětlení, animované světelné styly, kameru a dynamický lightmap kanál. V druhém canvasu WebGL zachová hloubku světa pro správné zakrytí nepřátel a vykreslí modely, pohyblivé objekty, kapaliny, částice a HUD. Podvodní deformaci obsluhuje celý referenční průchod. Tato smíšená cesta vyžaduje oba kontexty a dosud zdvojuje část geometrické práce.
- `src/chamber.ts` vytváří halu, segmentovaný prstenec, šrouby, vedení, servisní lávku, mlžné sprites a světelné filamenty. Geometrii seskupuje podle materiálu. Three.js WebGPURenderer používá TSL pro energetické pole. Barevné, normálové a drsnostní mapy vznikají ze stejného reprodukovatelného generátoru. Při ztrátě zařízení se menu pokusí obnovit přes WebGL 2. Při výpadku pouze nativní vrstvy světa přebírá její práci referenční renderer.
- V hratelném E1M1 renderer vrství čtyři nové sady povrchů přes původní materiály. Ocelové panely, protiskluzové podlahy, kryty strojů a vrstevnatá skála mají samostatný reliéf a drsnost. Povrchy kolem kapalin tmavnou a zachytávají odlesky. Blízké zdroje světla přebírají umístění ze skutečných svítidel.
- `level-art.js` staví zaoblené profily ze společných hran statických BSP ploch a zavěšuje potrubí pod dostatečně velké stropní díly. Hladina vody kombinuje pohyblivé normály, odlesk závislý na úhlu a průhlednost do vykresleného podvodního prostoru. Jemné světelné záře a pára se kreslí s hloubkovým testem. Geometrie, materiály a efekty existují pouze ve vykreslovací vrstvě.
- `public/runtime/sculpt.js` staví členitý povrch pevných stěn a podlah. Zapuštěné panely mají vystouplá ostění a část stěn má lomené oblouky nebo zkosené opěry. Desky mají boky, klínové praskliny a výškově posunuté části. Na schodišti společnou hranu stupnice a podstupnice nahrazuje stejný profil lomu. Server používá původní kolizní model.
- Lokální snímky osmi shodných kamer před a po zapnutí detailů pořídí `python3 qa/environment.py /cesta/ke/snimkum` při běžícím náhledu s Chromium a Playwright. Volba `--flat-architecture` vypne prostorové poškození přes herní menu. Test zahrnuje skutečné zpracování obou shaderů, kontrolu GPU zařízení a vykreslení průhledné vody.

## Ověření

`npm test` spouští syntetické testy hranic. `QUAKE_TEST_PAK=/cesta/pak0.pak npm test` přidá porovnání původního E1M1 s `qa/baseline.json`. Pro integrační test je potřeba Python Playwright, Chromium a běžící náhled. Příkaz je `python3 qa/browser.py`. Volitelný argument `--chromium` nastaví systémový prohlížeč. Test může vytvořit snímek vlastní haly.

Při použití softwarového Vulkan adaptéru bez sdílení obrazových bufferů s kompozitorem lze nastavit `QUAKE_OFFSCREEN=1`. Test přečte pixely vyrenderované WebGPU pomocí copyTextureToBuffer. Testovací vrstva je pouze v qa a není součástí produkčního buildu. Výsledky, meze ověření a vizuální rozbor jsou v QA.md. Původ dat a licence jsou v SOURCES.md.
