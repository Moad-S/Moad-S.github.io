# moad sati, personal website

A static site with no build step and no framework: HTML, CSS and ES modules.

## Look at it on your computer

- **Windows:** double-click `Start website.bat`. It opens http://localhost:8080 in your browser. Keep its window open while you look, and close it to stop. Nothing needs to be installed.
- **Mac or Linux:** run `python3 -m http.server 8080` in this folder, then open http://localhost:8080.

Opening `index.html` directly does not work, because browsers block modules and models on `file://` pages.

Any static host works (GitHub Pages, Netlify, Cloudflare Pages). Upload the folder as it is.

## The idea

A model sees a picture as small squares with one value each. Zellige, the mosaic on Moroccan walls, is made of small cut tiles. So the site is a tiled wall: six glazes, eight-pointed stars, edges that climb in steps, and letters built from tiles. Each project has its own glaze.

## What is where

| Path | What it does |
|---|---|
| `index.html` | All the words on the page, in English |
| `js/language.js`, `js/words/` | Switches between English, French and Arabic. The French and Arabic words are in `fr.js` and `ar.js` |
| `styles/base.css` | The glazes, type, stepped corners and edges |
| `styles/sections.css` | One block per section, then the tablet and phone layouts |
| `js/main.js` | Starts each section; a section that fails leaves the others running |
| `js/theme.js` | Hands the glazes to the canvases |
| `js/mosaic.js` | The star tiling, and tiles that turn under the pointer |
| `js/rail.js` | The menu beside the page, with a strip of tiles that fills up as you read |
| `js/title.js` | The wall and the name in the opening |
| `js/field.js`, `js/field-shader.js` | The lines in the opening: a WebGL shader that redraws a clip as lines the pointer can push |
| `js/room.js` | The courtyard around About (its walls are left out on phones) |
| `js/wheel.js`, `js/lens.js` | The words in four languages with the project cards between them, and the drawings on the cards |
| `js/retina.js` | The retina that grows as you scroll |
| `js/digits.js` | Drawing pad and the logistic regression |
| `js/dogs.js`, `js/dog-worker.js` | Dog photos, and the YOLOv5 model in a web worker |
| `js/cough.js`, `js/intake.js`, `js/work.js`, `js/contact.js`, `js/foot.js` | The other sections |
| `assets/clips/` | The eye, dog and cough clips that the lines are drawn from |
| `tools/` | The local server for Windows, and the scripts that made `assets/data/retina.json` and `assets/data/cough.json` |

To change the colours, edit the glazes at the top of `styles/base.css`. The `.g-…` lines below them say which project uses which.

## Languages

To change a sentence, edit it in `index.html` (English), `js/words/fr.js` and `js/words/ar.js`. The `data-t` name on an element in `index.html` is the name of its line in the other two files. Words in `{braces}` go inside the link or button at that place. Words that scripts write, such as "Copied", are under `live` in all three files of `js/words/`.

The choice is remembered. A link can also ask for a language: add `?lang=fr` or `?lang=ar` to the address.

## The models

- **Digits.** The weights of `model/logi-reg-100.sav` from [logistic-regression-MNIST](https://github.com/Moad-S/logistic-regression-MNIST), with the weights rounded to eight decimals. 9,255 of the 10,000 MNIST test digits right.
- **Dogs.** `dogModel.pt` from [Dog-Specie-GUI-Detector](https://github.com/Moad-S/Dog-Specie-GUI-Detector) (YOLOv5s, 120 breeds), exported to ONNX. The weights are stored as 8-bit integers and expanded in the browser.

The three clips, the samoyed, beagle and corgi photos, and the cough sound are generated. The Rottweiler photo is `resources/demo.jpg` from the dog repository.

## Licences

Handjet, Atkinson Hyperlegible Next and Readex Pro (Arabic): SIL Open Font License (`assets/fonts`). The Arabic part of Handjet has its joining rules listed under Arabic too, because iPhones and Macs leave the letters apart without that. ONNX Runtime Web and Lenis: MIT.
YOLOv5, which the dog model was trained with, is by Ultralytics; that repository's copy is under GPL-3.0.
