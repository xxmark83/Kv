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

## Další iterace hratelného E1M1

Předchozí tabulka zaznamenává první milník. V této iteraci jsme porovnali skutečný obraz šesti kamer při vypnutých a zapnutých detailech. Hra otevřela přibalený shareware bez uživatelského importu. Test použil WebGPU texturu s odečtem pixelů a hardwarové rozhraní WebGL pro zbývající vrstvy na softwarovém adaptéru Chromia.

| Pohled | Pozorování |
| --- | --- |
| Spawn | U plechových panelů jsou čitelné spáry a upevnění. Spoje stěn s podlahou mají zaoblený profil. Průchod a zaměřovací linie zůstávají volné. |
| Most | Okraje mostu mají zakulacené kovové lemy. Nová skála má vrstvení a mech, poblíž vody je tmavší. |
| Hladina | Úhel pohledu mění podíl odlesku a průhlednosti. Kontrola zachytila tři vykreslovací příkazy průhledné vody z břehu. Podvodní geometrii vybírá renderer z viditelnosti skutečných propojených vodních prostorů. |
| Nádvoří | Barevné světlo skutečných svítidel dopadá na povrchy, zejména na podlahu u stěn. |
| Servisní část | Kyselina má vlastní zakalenou barvu a klidnější odlesk. Průhlednost je zapnuta u čisté vody. |
| Závěrečný pohled | Hrany rámů a ochozů se odlišují od hlubokého stínu. Svítidla a záře respektují hloubku scény. |

V načtené mapě vzniklo 3 073 zaoblených spojů, 48 dvojic stropních rozvodů a šest míst s párou. Renderer našel 64 světelných ploch pro lokální osvětlení, vybere až čtyři blízké zdroje. Přidané tvarové detaily mají dohromady 41 484 trojúhelníků před ořezem podle viditelnosti. Všech dvanáct testovacích snímků prošlo kontrolou WebGL bez chyby a WebGPU bez ztráty zařízení.

Desktopový scénář znovu ověřil pohyb, uložení a následné načtení po obnově stránky, skutečný trigger tajemství a koncový trigger. Dotykový scénář přes WebGL změnil pozici a snížil munici z 25 na 24. Kontrola PAK/BSP a manifestu původního E1M1 prošla. Automatizace nepokrývá nepřerušený ruční průchod a měření na fyzickém iPhonu nebo MacBooku.

Hlavní prostorové členění je stále pravoúhlé podle originálu. Nová geometrie změkčuje lokální siluetu rámů a spojů. Scéna si zachovává opakování některých povrchů a původní modely zbraní i nepřátel. Odlesky kapalin jsou aproximované, pára používá průhledné plochy. Celkový vzhled má nadále rezervy vůči cílové AAA produkci.

## Prostorové poškození a architektura

Porovnání této iterace s předchozí grafickou verzí používá totožné pozice na schodišti, v galerii, u mostu, v servisní části a u východu. U vstupu jde v obou verzích o běžný pohled z místa spawnu. Po prvním srovnání jsme snížili četnost lomených oblouků a vystřídali je s opěrami a prostými panely.

Nový vykreslovací mesh obsahuje 26 poškozených společných hran schodišť, 944 modelovaných stěnových panelů, z toho 124 s lomenou nikou a 256 s opěrou. Na podlahách vzniklo 1 811 viditelných částí desek. U 334 z nich renderer rozděluje dlažbu zalomenou spárou. Skála má modelovaný reliéf na 355 plochách. Počty částí zahrnují členění ploch původním BSP.

V jednom běhu Chromia příprava vrcholů této vrstvy při načtení trvala 478 ms. Vzniklo 129 018 trojúhelníků před ořezem podle viditelnosti a 18 578 592 bajtů dat vrcholů před přenosem na GPU. Tento objem popisuje přidaný mesh. Ustálenou snímkovou frekvenci na telefonu ani celkovou spotřebu paměti nemáme změřenou.

Test pořídil 16 snímků z osmi kamer při vypnutých a zapnutých detailech bez hlášené chyby WebGL či ztráty zařízení WebGPU. Pět svislých stop serverové kolize na schodišti u kyseliny dopadlo na výšky −96, −112, −128, −144 a −160 jednotek, shodně s pevnými podlahami originálního BSP. Pohled na tytéž stupně ukazuje odlomené hrany. Poškození je stálou součástí výtvarného zpracování. Při dalším spuštění jsme v nastavení vypnuli samotné prostorové úpravy. Renderer ponechal materiály předchozí verze, vynechal tvorbu nové sítě a všech pět stop dopadlo do stejných výšek.

Desktopový scénář z přibalené distribuce ověřil pohyb po otevření hry, uložení a následné načtení po obnově stránky. Trigger tajemství zvýšil počítadlo na 1 a výstup spustil intermission. Při testu v emulovaném mobilním zobrazení přes WebGL se hráč dotykem posunul po ose Y z −352 na −252,375 a výstřel snížil stav munice z 25 na 24.

## Mobilní ovládání, kamera a načítání

Chromium s emulací dotykového displeje ověřilo pohyb levou páčkou, změnu směru pohledu během střelby, úbytek munice a odraz se zvýšením výšky hráče ze 72 na 98,75 jednotky ve vzorku během skoku. Test také ověřil přistání a číselnou hodnotu FPS. Softwarový prohlížeč ukázal 4 FPS v okamžiku odečtu. Plynulost na fyzickém telefonu zůstává neověřená. WebGPU desktopový scénář znovu prošel načtením, pohybem, uložením, obnovením a původními triggery tajemství a výstupu.

## Duplicitní vykreslení a nové trhliny

Stejný test osmi původních kamer a jednoho detailu podlahy porovnal produkční buildy před a po deduplikaci. WebGPU kreslí barvu světa a WebGL používá stejný seznam dávek pro zakrytí modelů a kapalin. Počty níže zachycují příkazy a vrcholy neprůhledné geometrie v jednom průchodu, bez modelů, oblohy a kapalin.

| Kamera | Příkazy před | Příkazy po | Vrcholy před | Vrcholy po |
| --- | ---: | ---: | ---: | ---: |
| Galerie | 401 | 156 | 108 510 | 65 553 |
| Most | 505 | 191 | 52 602 | 37 557 |
| Servisní část | 289 | 119 | 53 619 | 36 474 |
| Výstup | 688 | 227 | 106 401 | 87 012 |

Statický mesh má 64 nových zalomených stěnových trhlin. Všechny porovnávané kamery prošly beze ztráty zařízení WebGPU a chyby WebGL. WebGPU kopíruje atlas dynamických světel celý při načtení a za hry přenáší zasažené řádky. Adaptivní rozlišení na dotykových zařízeních volí 100, 82 nebo 65 procent rozlišení v CSS pixelech podle průběžně měřené snímkové frekvence. Počty příkazů a vrcholů samy o sobě neurčují FPS na konkrétním telefonu.

## Volné míření a záblesky

Dotykový test v Chromiu ověřil otočení i zvednutí pohledu při držení střelby, úbytek munice, pohyb a skok. Syntetický záblesk v prostředí s aktivními efekty předal shaderu světlo s poloměrem 196 a nepřidal žádnou plochu k přepočtu dynamického světelného atlasu. Měření konkrétního poklesu FPS během střelby na fyzickém telefonu zbývá. Renderovací test zachytil devět dvojic kamer bez ztráty GPU, včetně míst s širšími vyztuženými prasklinami. Z celkových 64 prasklin má 23 odhalenou výztuž.
