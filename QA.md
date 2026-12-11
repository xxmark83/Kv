# Ověření prvního milníku

## Referenční obrazy

Přiložený Python skript stáhl 6/6 souborů. Obrázky jsem zkontroloval ve společné kontaktní kopii. Následující rozhodnutí se týkají původní studie brány.

| Zdroj | Pozorování a rozhodnutí |
| --- | --- |
| Quake | Nízký strop, opakování nosníků a světlý otvor na konci chodby vedou pohled hráče. Dispozice hratelné mapy přichází z BSP. |
| Quake s ray tracingem | Srovnání ukazuje, jak blízká světelná plocha obarvuje okolní povrch. U portálu používám lokální oranžové osvětlení. |
| Dead Space | Oranžový zadní zdroj vykresluje postavu skrze páru. Ve studii soustřeďuji páru u patek stroje a střed průchodu udržuji čitelný. |
| DOOM | Dopad má velmi jasné jádro před velkými tmavšími siluetami. Modernizace bojových VFX zůstává otevřená. |
| Metro | Mokrá plocha má členitý odlesk a čitelnou drsnost v okolí. Dlaždice studie používají samostatnou mapu drsnosti. Plošné odrazy a počasí zbývají. |
| Callisto | Chladné boční světlo popisuje hrany přístrojů a hloubku konstrukce. Prstenec má vystouplé nosné bloky, šrouby, kabeláž a měděné profily. |

## Provedené kontroly

- Produkční build prošel TypeScriptem a Vite. Gated import přijímá přesně ověřený shareware 1.06. Nový build přibaluje původní quake106.zip včetně licence.
- Pět testů prošlo v Node.js 24 včetně porovnání celého manifestu. E1M1 má 5 516 BSP ploch, 7 358 vrcholů, 58 modelů, šest triggerů tajemství a jediný trigger změny levelu. Počty tříd zahrnují všechny příznaky obtížnosti a multiplayerové entity před filtrováním při spawnu.
- Chromium načetlo ZIP lokálně přes WASM, ověřilo PAK a dokončilo čtyři fáze připojení k lokálnímu serveru. Po stisku W se změnila pozice. Hra uložila stav ve formátu enginu a načetla tentýž slot. Zvlášť byl vyzkoušen přímý import PAKu.
- Integrace WebGPU vykreslila komoru a neprůhlednou architekturu původní mapy. Při kontrole jsem si prohlédl obraz komory i hráčův pohled od spawnu, včetně vystředěné zbraně, průchozí chodby a HUD. V jednom běhu bylo do kontroly obrazu odesláno 84 průchodů světa bez ztráty zařízení. Snímek v qa/chamber.jpg je render vlastní scény.
- Test vložil hráče prostřednictvím serverových souřadnic do objemu skutečného tajemství a výstupu, vyvolal kolizní propojení a původní QuakeC obsluhu. Počítadlo tajemství se zvýšilo a server přešel na závěrečnou obrazovku. Tento fixture neprověřuje cestu od začátku ke konci, všech šest tajemství, každé dveře ani výtah.
- Na cloudovém softwarovém adaptéru nativní swap chain ztrácel zařízení při sdílení obrazu s kompozitorem Chromia. Pro vizuální test jsme stejný WebGPU draw pass nasměrovali do textury a četli výsledné pixely. Kompatibilní WebGL 2 cesta vykreslila viditelnou scénu i běžným kompozitorem. Na podporovaném zařízení produkční aplikace používá standardní swap chain. Na telefonu a MacBooku chybí měření.
- Výstup v qa/baseline.json chrání skutečnou geometrii a počty entit pomocí hashe celého BSP. Porovnání časování AI, deterministického dema s původním DOS enginem a bitová shoda herních stavů zbývají.

## Vizuální hodnocení

Pracovní hodnocení odhaduje stav proti požadavkům moderního remaku. Rozsah a cíle hardware zůstávají širší než provedený test.

| Oblast | Body ze 100 | Co je vidět nebo ověřeno |
| --- | ---: | --- |
| Geometrie | 45 | Segmentovaná brána a skutečná kabeláž ve studii. V hratelném levelu původní BSP. |
| PBR | 40 | Kov má proměnlivou drsnost a normálovou mapu. Plochy jsou místy opakující se. |
| Osvětlení | 48 | Hala má čitelný teplý zdroj, chladný okraj a stíny. E1M1 má přenesené původní lightmapy. |
| Reflexe | 20 | Lokální odlesky kovu. Chybí SSR a planární odrazy. |
| Atmosféra | 44 | Vrstvený portál, mlha, částice a pára. Pára je aproximována sprites. |
| Voda / počasí | 15 / 0 | Originální deformace vody. Nový shader vody a venkovní bouře zbývají. |
| Zbraně / nepřátelé / animace | 28 / 28 / 25 | Fungují původní modely a animační snímky. Moderní skiny, GLB a kostry zbývají. |
| Bojové VFX / výbuchy | 20 / 15 | Původní efekty enginu. Žádná nová simulace vícevrstvých výbuchů. |
| Zvuk | N/A | Během automatizace jsem ověřil běh zvukového kódu. Poslechový test a prostorový mix chybějí. |
| UI / ovládání | 65 / 55 | Funkční menu, nastavení, prohlídka, pauza, save/load, myš a dotyková vrstva. Fyzický gamepad dosud neověřen. |
| Výkon | N/A | Běh na softwarovém Vulkan adaptéru s odečtem textury neumožňuje hodnotit cílové GPU. |
| Věrnost originálu | 78 | Skutečná data, VM, herní triggery a kolizní struktura. Ověření všech tras a pravidel zůstává otevřené. |
| Celková vizuální kvalita | 39 | Výtvarná studie má vlastní vizuální identitu. Samotné E1M1 stále vzhledem odpovídá převážně původní hře. |

Další podmínkou pro room-by-room modernizaci původního herního obsahu je vyjasnění odpovídajících práv. Nezávislé práce na rendereru, výkonu a regresních testech mohou pokračovat.

## Záznam závěrečného běhu

Playwright v dodaném Chromium Headless Shell 151 prošel desktopovým scénářem z ZIPu. Po fixture konce hlásil E1M1, zdraví 100, jedno tajemství, intermission 1, 47 nativních průchodů světa a 117 simulačních kroků. Na krátkém vzorku zahřívání studie při rozlišení 960 × 600 byl p95 intervalu vykreslených snímků 749,9 ms a 40 draw calls v posledním snímku. Jde o softwarový adaptér, test zahrnoval čtení pixelů a souběžnou automatizaci. GPU čas, ustálené FPS, tepelná stabilita a výkon na cílovém hardwaru jsou nezměřené.

Samostatný test qa/touch.py spustil hru z PAKu při emulovaném viewportu 844 × 390. Tažení levé páčky přes nativní dotykové události změnilo pozici z (480, −352, 88) na (480; −245,625; 72). Stiskem dotykové střelby poklesla munice z 25 na 24.

## Automatické spuštění přibalené distribuce

V čistém kontextu Chromium načetlo New game archiv z /shareware/quake106.zip a otevřelo maps/e1m1.bsp bez volby souboru. Po uložení a obnovení stránky prošlo Load saved game i test tajemství a koncového triggeru. V samostatném testu dotykového rozhraní se hráč pohnul z (480; −352; 88) na (480; −244,875; 72) a po výstřelu poklesla munice z 25 na 24.

## Ironstorm · kontrola nad verzí bb280b3

Základní nabídka zůstala zachována. Sestavení Vite a kontrola TypeScriptu prošly. Osm testů s volbou QUAKE_TEST_PAK ověřilo mimo jiné shodu manifestu BSP, masku krytých míst a souřadnice ručně umístěných detailů. Měření na serveru vrátilo stejné výšky pěti stupňů −96, −112, −128, −144 a −160.

V Chromium se vykreslilo jedenáct pohledů se zapnutými a vypnutými efekty. Test zaznamenal nulové chyby WebGL i nulové ztráty zařízení. Na začátku převádí renderer 418 odkazů na 335 unikátních ploch a 133 dávek. Na celou mapu připadá 169 036 trojúhelníků kovových detailů a 131 981 trojúhelníků členěných povrchů před omezením viditelnosti. Mechanické prvky, štítky a světla nezasahují do dat serveru. Test celkového průchodu mapou nebyl proveden.

V testu s myší prošlo svislé míření, pohyb, uložení a načtení. Přemístění do triggerů přičetlo tajemství a vyvolalo závěrečné statistiky. V dotykové emulaci s WebGL fungovaly pohyb, otočení, svislé míření, výstřel (25 → 24) a skok s návratem na zem. Tyto kontroly proběhly v průběhu úprav. Po posledních změnách materiálů se zopakovalo měření a všech jedenáct kamer.

Software SwiftShader při rozlišení světa 960 × 552, 12 intervalů na úroveň po třech zahřívacích snímcích. Doba od SCR.UpdateScreen po dokončení fronty WebGPU zahrnuje práci CPU a nezachycuje plnou dobu zobrazení druhého kontextu WebGL. Úroveň efektů 0 měla medián 628 ms a p95 802 ms, úroveň 2 medián 810 ms a p95 990 ms, úroveň 4 medián 794 ms a p95 958 ms. Na tomto adaptéru hra není plynulá. Výsledky nelze přepočítat na výkon fyzického GPU. M4 Pro a iPhone nebyly k dispozici. Na snímcích přetrvávají opakující se desky, jednodušší boční stěny a ostré hrany některých detailů. Snímky neprokazují shodu s výtvarným konceptem.
