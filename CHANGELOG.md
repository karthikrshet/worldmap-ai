# Changelog

## 1.0.0

WorldMap AI is rebuilt around one idea: see what a map does to the size of a country.

### New

- A slider that turns Mercator into Equal Earth or another projection, with the enlargement of a country as you go
- Countries can be picked up and dragged, and change on the map as they should
- Colors for how much each country is enlarged, and circles of the same real size
- A quiz, links that show the same map, and pictures to save
- Your own AI, which can only use the calculations of the map. Every number it writes is checked.
- A choice of borders, as several countries officially draw them
- Works on phones, in the dark, and with the keyboard
- The site is plain files. It needs no server and no database.
- Tests, among them a comparison with PROJ

### Corrected

- The distortion of Robinson, Winkel Tripel, Mollweide and Equal Earth came from made-up formulas. It is now calculated.
- "Verified facts" about eight countries were written into the code, with invented dates of retrieval. They are gone.
- The question box was called an AI, but there was none. Now the page says when an answer comes from an AI, and when it does not.
- Names were found inside other names, such as Niger in Nigeria and Oman in Romania
- Areas were called ellipsoidal, but were measured on a sphere and on coarse borders
- `npm run build` failed

### Removed

- The FastAPI server with its PostGIS database. The site never used it, and it could no longer be installed.
- MapLibre, Turf, Tailwind and Zustand
