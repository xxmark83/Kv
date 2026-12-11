# Původ dat a assetů

## Původní distribuce

| Soubor | Bajty | SHA-256 |
| --- | ---: | --- |
| quake106.zip | 9094045 | ec6c9d34b1ae0252ac0066045b6611a7919c2a0d78a3a66d9387a8f597553239 |
| id1/pak0.pak | 18689235 | 35a9c55e5e5a284a159ad2a62e0e8def23d829561fe2f54eb402dbc0a9a946af |
| maps/e1m1.bsp | 1365176 | 7b7061ec63c3e8ecb9c0e0a8075f18823efea6578666d57d601c191bcaf16c26 |

SHA-256 distribuce souhlasí po samostatném stažení z Gamers.org a zrcadla Freie Universität Berlin. PAK a BSP mají lokálně vypočtený otisk. Souhlas zrcadel není digitální podpis výrobce. [Gamers.org](https://www.gamers.org/pub/idgames/idstuff/quake/quake106.zip) · [FU Berlin](https://ftp.fu-berlin.de/pc/games/idgames/idstuff/quake/quake106.zip)

Archiv obsahuje LICINFO.TXT a SLICNSE.TXT v RESOURCE.1. Licence umožňuje hrát první epizodu a omezuje modifikace, odvozená díla a distribuci. John Carmack v readme zdrojového kódu rozlišuje GPL engine od původních dat a popisuje použití stažených demo dat s kódem. Podle bodu 6 SLICNSE.TXT je k bezplatnému předání přiložena celá nezměněná komprimovaná distribuce v public/shareware/quake106.zip, s licencí také v public/shareware/slicnse.txt. Distribuce zůstává pod původními podmínkami id Software. PAK se rozbaluje do paměti prohlížeče. [Vyjádření id Software](https://github.com/id-Software/Quake/blob/master/readme.txt)

## Software a vizuální materiál

| Složka | Zdroj | Licence nebo použití |
| --- | --- | --- |
| Referenční engine | SiPlus/WebQuake, revize 917617ffdfe42fa9dca41bf1762f16a2e71f2d7b, odvozený od enginu id Software | GNU GPL v2, text v public/runtime/COPYING. Dodány čitelné zdroje, změny načítání PAK, modelové buffery, nový světový průchod, ovládání a obsluha zvuku. |
| WebGPU, TSL a generátory základních primitiv | Three.js 0.180.0 | MIT, public/licenses/three.txt |
| Dekódování ZIP/LHA | libarchive.js 2.0.2, WASM libarchive, comlink | MIT wrapper, libarchive BSD a licence jednotlivých komponent, Apache-2.0 comlink |
| Ocel a beton | tools/materials.py, generované v tomto projektu | 2 sady po 3 mapách, 1024², JPEG. Žádné získané herní textury. |
| Komora, prstenec, lávka a kabeláž | src/chamber.ts | Procedurální vlastní geometrie, sloučená podle materiálů. Bez samostatných LOD v tomto milníku. |
| Hra, zvuky a animace | Původní PAK z přibaleného archivu | Proprietární data, čtena za běhu v prohlížeči. |
| Šest referenčních screenshotů | sources v uživatelově references/manifest.json | Pouze studium kompozice a osvětlení. |

[Zdroj portu](https://github.com/SiPlus/WebQuake/tree/917617ffdfe42fa9dca41bf1762f16a2e71f2d7b) · [libarchive.js](https://github.com/nika-begiashvili/libarchivejs) · [libarchive](https://github.com/libarchive/libarchive/blob/master/COPYING)

Nové části projektu a změny portu se poskytují pod GNU GPL v2. Převzaté komponenty si ponechávají své licence. Zdrojový ZIP obsahuje zdroje, lockfile, generátor materiálů a artefakty sestavení.

## Cinematic Storm

- Nová konstrukce menu, programy TSL a WGSL, modelované výztuhy, svítidla a syntetické zvukové vrstvy vznikly v projektu. Zdrojový obrázek slouží pouze k porovnání. V balíčku se nepoužívá jako textura.
- Renderovací moduly, opravy vstupů a sady `public/materials/world` vycházejí z historie téhož projektu (97442d8). Čtyři sady mají po dvou souborech PNG 512². Znovu je vytvoří `python3 tools/surface_tiles.py`.
- Sdílenou 2048² mapu koroze, vlhkosti a reliéfu v `public/materials/weathering.jpg` reprodukuje `python3 tools/weathering.py`. Oba generátory vyžadují NumPy a Pillow.
- Změny enginu a vlastní materiály zůstávají pod GPL v2 projektu. Licence shareware se tím nemění. Větev nepřidává herní archiv, vybalené modely, PAK, BSP ani snímky z původní hry. Distribuci celého existujícího projektu a případné veřejné vystavení hry posuzujte podle přiložené licence zvlášť.
