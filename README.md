# WorldMap AI

See every country at its true size, and ask the map. Every number is calculated.

![The slider turns a Mercator map into Equal Earth. Greenland shrinks from 16.4 times its size to its true size.](docs/true-size.gif)

**[Open the map](https://karthikrshet.github.io/worldmap-ai/)**

On the map that most people learned at school, Greenland is as large as Africa. In reality, Africa is 14 times as large. In September 2026, the UN General Assembly [voted 164 to 1](https://press.un.org/en/2026/ga12779.doc.htm) to encourage maps that show sizes as they are. WorldMap AI shows what that changes.

## What you can do

- **Slide from Mercator to true sizes**, or to six other projections and a globe. The readout says how much each country is enlarged at that moment.
- **Pick up a country and drag it.** Its real size never changes, so you see what the map does to it.
- **Ask the map.** "Is Greenland larger than India?", "How far is Bengaluru from Tokyo?", "Which countries does Mercator stretch the most?"
- **Use your own AI**, if you want to ask more freely. It can only use the calculations of the map, and every number it writes is checked.
- **Play the quiz**: which of two countries is larger?
- **See the stretching**, as colors, or as circles that all have the same real size.
- **Share** what is on the map as a link, or save it as a picture.

It works on phones, in light and dark, and with the keyboard. There is no server and no account.

| Drag countries | Color them by how much they are enlarged |
| --- | --- |
| ![India and Greenland, picked up and laid over Canada and Africa](docs/drag.png) | ![A dark Mercator map with the most enlarged countries in the brightest colors](docs/stretch.png) |

## Where the numbers come from

| Number | How it is calculated |
| --- | --- |
| Area | On the WGS84 ellipsoid, along the 1:10 million borders of [Natural Earth](https://www.naturalearthdata.com/) 5.1.2 |
| Distance | The shortest way over the ellipsoid, by [Karney's method](https://geographiclib.sourceforge.io/) |
| Enlargement and angles | From the slopes of the projection at each point (Tissot's indicatrix) |
| Neighbours | Shared borders in the data |

The tests compare all of this with [PROJ](https://proj.org/), the library that most map software uses: 224 distortions, 60 distances and the areas of all 253 countries and territories.

Official figures can differ by a few percent, because countries count waters and disputed land differently. Population figures are estimates from Natural Earth, mostly for 2019.

## What the AI may do

Without an AI, simple rules understand the questions that the map can calculate, and say so when they do not understand one.

With your own key (Anthropic, OpenAI, or any server that speaks like OpenAI, such as Ollama), an AI picks the calculations and writes the answer:

1. The AI gets eight tools, and no numbers.
2. It calls a tool, the map calculates, and the AI gets the result.
3. Every number in its answer is compared with the results, without AI. A number that no calculation gave is marked in red.

This does not catch a wrong statement that has no number in it, so the calculated figures always stand below the answer. The key goes from the page straight to the provider, and is forgotten when the page closes. Tests use a stand-in for the providers, not the paid services.

## Borders

The map shows borders as they are controlled on the ground, which is how Natural Earth draws them. In Options, you can also choose how India, Pakistan, China, Ukraine or Morocco officially draw them. Visitors in India start with India's view. WorldMap AI takes no side.

If you publish a copy, check which borders the law of your country asks for.

## Run it

```sh
git clone https://github.com/karthikrshet/worldmap-ai && cd worldmap-ai
npm install
npm run dev
```

It needs Node.js 20.19 or later. `npm run build` writes the finished site to `apps/web/out`, and any web host can serve it. For a site in a folder, set `NEXT_PUBLIC_BASE_PATH=/folder` first.

```sh
npm test                  # calculations, questions, AI and number check
npm run build && npm run test:browser   # the finished site in Chrome, on desktop and phone
npm run data              # builds the map data again from Natural Earth
```

| Folder | What is in it |
| --- | --- |
| `apps/web/lib` | projections, geodesy, the calculations, the questions, the AI and the map engine |
| `apps/web/components` | the interface |
| `apps/web/scripts` | the data and the PROJ reference |

## License

[MIT](LICENSE). Natural Earth is in the public domain. The fonts Archivo and Source Serif 4 are under the SIL Open Font License.
