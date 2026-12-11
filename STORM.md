# Cinematic Storm · technický a vizuální audit

Výchozí verze je commit 7963e1f. Z historie projektu jsem převzal zejména vykreslování po plochách BSP, členění stěn, opravy ovládání a dotyková tlačítka z 97442d8. Nové systémy počasí, odrazů, atmosféry a světel se zapojují přímo při hraní. Jde o rozpracovanou grafickou aktualizaci. Výtvarný cíl z dodané reference zatím není splněn.

## Převod reference do rendereru

Nízká kamera v předloze nechává přibližně spodní čtvrtinu obrazu pro rozlámané odlesky. Tmavé boční stěny rámují modré ohnisko vpravo. Krátké úseky jantarového světla u schodů a na ochozech udávají měřítko. V nabídce tento vztah vytváří šikmý pohled přes mokré dlaždice, dvojice výměníků, odstupňované stupně, světlík a membrána TSL. Podlaha dostává obraz z druhé kamery přes Three.js ReflectorNode. Nastavení resolutionScale odpovídá [dokumentaci](https://threejs.org/docs/pages/ReflectorNode.html) a připnuté verzi r180. Rozptyl mění mapa drsnosti a normály.

Ve hře zůstávají původní úzké chodby, rozměry průchodů i obě polohy portálů. Studené světlo doplňuje původní atlas a teplé světlo vychází z krytých svítidel. Vyšší profily kombinují více renderovacích cílů, HDR mezivýsledek RGBA16F, krátké trasování odrazů v obrazovém prostoru, osm vzorků lokálního zastínění a filmovou kompresi jasů. Vstupní barvy palety i část výpočtu osvětlení zůstávají ve starším barevném prostoru. Materiály světa jsou hybridní. Menu využívá i fyzikální materiál s clearcoat.

První porovnání ukázalo příliš tmavé chodby. Po změně expozice se na strmých stěnách objevily pruhy z mapy deště. Stěny nyní vzorkují viditelnost oblohy před povrchem. Ve třetí iteraci jsem přenesl svítidla a dekorace do WebGPU, aby vstupovaly do odrazů. WebGL zachovává jejich hloubku pro zakrytí objektů. Při vypnutém WebGPU zajišťuje celou kresbu včetně obou energetických ploch. Při výběru jiného backendu mohou být jas i odlesky odlišné.

## Rozsah v mapě

Manifest ověřuje SHA-256 celého BSP včetně kolizních dat. Z 5 516 ploch patří 5 059 statickému světu. Analýza čte trojúhelníky, normály, textury a viditelné listy BSP. Osm pracovních oblastí určuje poloha plochy. Počty ploch se vztahují k prvnímu vrcholu. Příslušnost svítidla určuje jeho střed. Jde o hrubé rozdělení pro osvětlení. Nezaručuje samostatnou výtvarnou úpravu každé místnosti.

| Oblast | Plochy | Přidané lampy | Zvolený charakter |
| --- | ---: | ---: | --- |
| Vstup | 282 | 15 | Teplé klece podél portálů, chladná ocel |
| Most a spojovací chodby | 417 | 13 | Déšť nad otevřeným prostorem, studený kámen |
| Zatopené prostory | 996 | 12 | Tyrkysové světlo, průhledná voda podle PVS |
| Výtah a schody | 1 071 | 39 | Jantarové světlo na poškozených hranách |
| Řídicí ochoz | 438 | 37 | Červené servisní světlo, kovové výklenky |
| Šachta | 690 | 23 | Zvýraznění svislic a průchodů |
| Dolní chodby | 861 | 29 | Bledé bodové osvětlení, studené spáry |
| Výstupní brána | 304 | 18 | Modré pulzy, teplé okraje, prostorový brum |

Celkem 186 nových lamp doplňuje 64 zdrojů určených z mapy. Do dynamického osvětlení povrchu vstupují nejvýše čtyři zdroje, přednost má blízký záblesk a portál. Celá dekorativní vrstva obsahuje 114 388 trojúhelníků a členěné povrchy 131 981. PVS a frustum omezují skutečnou kresbu. Při kontrole vstupu se ze 418 odkazů na plochy vykreslilo 335 unikátních povrchů ve 133 dávkách. Hloubka ve druhém kontextu pořád stojí další práci.

## Efekty a profily

Pole 384 × 512 buněk po osmi jednotkách rozlišuje 8 908 otevřených sloupců. Nejvyšší pevná plocha nebo hladina ukončuje déšť. Přesnost u šikmých okrajů je omezená a pole se nepřepočítává při pohybu dveří. Vítr a délku kapek počítá vertex shader. Výpočetní shader WebGPU integruje světlo podél paprsku do hloubky scény v rastru s čtvrtinovou šířkou a výškou. Předchozí mlhu promítá podle pohybu kamery a odmítá historii při změně hloubky. Tato stabilizace se týká mlhy. Odrazy nemají vlastní časový filtr.

| Profil | Strop pixel ratio hry | Podíl sloupců před změnou intenzity | Kroky SSR | Vzorky mlhy | Rozlišení odrazu menu |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mobile Performance | 1 | 21 % | 0 | 0 | 22 % |
| Mobile Ultra | 1,35 | 36 % | 7 | 7 | 36 % |
| M4 Pro Ultra | 1,6 | 56 % | 14 | 10 | 52 % |
| Desktop Extreme | 2 | 78 % | 21 | 13 | 70 % |
| Cinematic Reference | 2,5 | 100 % | 28 | 16 | 100 % |

První čtyři profily po dvou pomalých intervalech snižují nejprve sekundární efekty a následně rozlišení. Po čtyřech rychlých intervalech kvalitu postupně vracejí. Současně čekají nejvýše dva snímky WebGPU. Profil Cinematic nemá dynamické snižování rozlišení. Ve hře je mapa opotřebení 2K, u prvních dvou profilů se redukuje na 512². Ostatní samostatné vrstvy mají 512² nebo 1K. Jde o procedurální sady bez KTX2, GLB a 4K produkčních materiálů.

## Reprodukce kontrol

Spusťte produkční build podle README. Následující příklady předpokládají port 3031, Python s Playwright a nainstalované Chromium. Snímky z mapy patří do soukromého adresáře mimo repozitář.

```sh
npm run build
python3 tools/preview.py --bind 127.0.0.1 --port 3031
```

V jiném terminálu lze spustit následující příkazy. Proměnná QUAKE_TEST_PAK má ukazovat na místní ověřený pak0.pak. Bez ní se kontrola manifestu přeskočí.

```sh
npm test
export QUAKE_URL=http://127.0.0.1:3031
QUAKE_OFFSCREEN=1 python3 qa/browser.py --url "$QUAKE_URL"
python3 qa/touch.py
python3 qa/menu.py ../private/menu --url "$QUAKE_URL"
python3 qa/environment.py ../private/world --url "$QUAKE_URL"
python3 qa/gallery.py ../private/world ../private/menu ../private/porovnani.html
```

Při použití softwarového adaptéru překračoval jeden souběžný běh testů původní limit 90 sekund. Opakované samostatné měření doběhlo. Testovací vrstva nahrazuje nefunkční sdílení obrazu s kompozitorem offscreen texturou a čte skutečné pixely WebGPU. Herní snímek kombinuje oba kontexty. Vlevo a vpravo v galerii je stejný build s přepínačem detailů prostředí. Střídání větví se netýká všech úprav modelů.

## Vizuální hodnocení

Pracovní skóre z porovnání snímků v jedenácti kamerách, nabídky ve dvou poměrech stran a funkčních kontrol. Číslo je subjektivní odhad vůči dodané předloze. U zvuku chybí poslechový test, proto by bodové hodnocení bylo zavádějící.

| Oblast | Stav / cíl | Pozorovaný přínos | Rozdíl proti cíli a omezení |
| --- | --- | --- | --- |
| Architektura | 61 / 95 | Členěné vstupní rámy, niky, čitelné pilíře | Boční prostory mají stále podobné siluety. Chybí individuální zařízení jednotlivých místností. |
| Geometrie | 63 / 95 | Stupně s odštěpky, rozlomené desky, kulaté spoje, výztuhy | Opakují se shodné rozměry svítidel. Mezi plochami jsou viditelná ostrá napojení. |
| Materiály | 56 / 95 | Na detailu schodů je vidět rez, rýhy a rozdílná drsnost. | Na velkých plochách zůstává zrnitost a opakování. Chybí parallax occlusion mapping. |
| Světlo | 64 / 95 | Teplé lampy v chladném vstupu a odražená modř brány | Větší šachta je podsvětlená. Výběr zdrojů se může při chůzi změnit skokem. Chybí plné dynamické stíny světa a SSGI. |
| Odrazy | 56 / 95 | Zrcadlení brány na deskách, odlesk klecí v chodbě a dynamický planární odraz v nabídce | Odrazy světa mizí na okrajích obrazu. Chybí historie SSR a lokální sondy. Postavy kreslené ve WebGL se v SSR neodrážejí. |
| Atmosféra | 59 / 98 | Světelný závoj u lamp, pára a studená hloubka | Slabší objem paprsků než u světlíku v předloze. Hloubková maska nezahrnuje všechny pohyblivé objekty. |
| Počasí | 55 / 95 | Déšť u mostu, změny jasu oblohy a vlny na vodě | Stopy kapek místy připomínají rovnoběžné čáry. Stékání po zdech a skutečné vrstvené mraky chybí. |
| Energie | 74 / 98 | Obě brány mají proměnlivé modré proudy. V nabídce se před membránou pohybují prostorová vlákna. | Chybí lom obrazu přes portál a samostatně animované mechanické okolí. |
| Bojové efekty | 44 / 95 | Záblesk se dostane do shaderu bez přepočtu atlasu. Částice mají omezenou frontu se samostatným pohybem jisker a kouře. | Izolovaný test efektu neověřuje celou bojovou sekvenci. Chybí tepelné zkreslení, povrchové stopy i specifické reakce materiálů. |
| Animace | 35 / 90 | Plynulejší přechody mezi existujícími pózami a stabilnější pohled při skoku | Původní modely a načasování, bez nové kostry, animovaných rukou a IK. |
| Zvuk | bez skóre / 90 | Nová syntéza deště, hromu a brumu brány s bočním panorámováním | Prohlížeč testoval běh kódu bez poslechu. Prostorová akustika místností a finální mix chybí. |
| Menu | 78 / 95 | Planární odrazy, osvětlené schody, živé jádro, ověřené široké i úzké rozložení | Příliš rovnoměrné osvětlení rámu, opakování modulů, slabá vzdušná perspektiva za portálem. |
| Konzistence | 57 / 95 | Společná úprava ploch mapy a lokální barevné varianty | Stěny u vody a vzdálené chodby jsou oproti vstupu chudší. Jedenáct pohledů neprokazuje stav všech místností. |
| Dispozice | 100 / 100 pro data | Shoda SHA-256 původního souboru, šest tajných triggerů, pět ověřených výšek schodů | Shoda dat neprokazuje průchod každou cestou ani přesné vizuální kontakty dekorací s kolizní obálkou. |

## Výsledky kontrol

- Build prošel kontrolou TypeScriptu a sestavením Vite. Sedm testů pokrývá čtení PAK a BSP, shodu s manifestem, krytí deště a limit událostí. SHA-256 celého quake106.zip zůstává ec6c9d34b1ae0252ac0066045b6611a7919c2a0d78a3a66d9387a8f597553239.
- Headless Chromium vykreslilo živé menu přes WebGPU při 1280 × 720 i 390 × 844. Test uložil všech pět profilů do nastavení. Na softwarovém adaptéru se první snímek načítal dlouho. V desktopovém testu na 960 × 600 hlásilo menu 77 draw calls a interval p95 516,7 ms. Hlášená hodnota nezahrnuje intervaly nad sekundu a má jen orientační význam.
- Jedenáct kamer po dvou průchodech prošlo bez ztráty zařízení nebo chyb WebGL. U vody se aktivovaly tři průhledné dávky. Ověřené výšky pěti serverových stupňů jsou −96, −112, −128, −144, −160. Při testovacím záblesku byla fronta povrchů pro přepočet světelných map prázdná. Izolovaná událost výbuchu vyzkoušela limit 20 efektů a vykreslení částic.
- Test dotyků v Chromium s vynuceným WebGL ověřil pohyb, svislé i vodorovné míření při střelbě, pokles zásoby z 25 na 24 a výskok z výšky 72 na pozorovaných 93,875 s návratem na zem. Jednorázový odečet byl 5 FPS. Jde o emulaci dotyku na CPU.
- Na desktopu byl vyzkoušen zámek myši, pohled oběma směry, pohyb, pauza, uložená pozice a obnovení. Test přemístil hráče do objemu jednoho tajemství a výstupu. Původní logika přičetla jedno tajemství a otevřela závěrečné statistiky. Celý průchod každou místností, všech šest tajemství, pohyblivé objekty, smrt, gamepad, obnova po ztrátě zařízení a delší herní relace zůstávají bez kompletního ověření.

### Čas snímku u vstupu

Cloudové Chromium se softwarovým adaptérem SwiftShader. Rozměr světa je 960 × 552, zbytek z 960 × 600 tvoří HUD. Pro každou úroveň efektů se zahodily tři zahřívací vzorky a zaznamenalo se dvanáct intervalů od začátku SCR.UpdateScreen do splnění WebGPU queue.onSubmittedWorkDone. Časy obsahují práci CPU a čekání na frontu WebGPU. Nezahrnují spolehlivou synchronizaci dokončení samostatné fronty WebGL a kompozitoru. Nejde o měření hardwarovým GPU časovačem.

| Úroveň efektů při shodném rozlišení | Medián v ms | p95 v ms |
| --- | ---: | ---: |
| 0 | 663,9 | 732,9 |
| 2 | 765,4 | 832,8 |
| 4 | 747,3 | 841,3 |

Malý počet vzorků a proměnlivá zátěž CPU neumožňují spolehlivě seřadit dvě vyšší úrovně podle rychlosti. Rozpočet 16,67 ms zde nesplnila žádná úroveň. Na M4 Pro, iPhonu 17 Pro Max ani fyzické desktopové GPU se výkon neměřil. Teploty, spotřeba a dlouhodobá stabilita proto zůstávají neznámé.
