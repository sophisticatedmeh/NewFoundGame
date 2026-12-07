# Newfound: Mayor of the Frontier

A small browser city builder with procedural pixel art. The States of the Frontier Republic have appointed you mayor of an empty stretch of land between the mountains, the sea and the railway. Lay roads, house settlers, keep the factions on side and win re-election as the bar keeps rising.

## Play

It's plain HTML, CSS and JavaScript with no build step. Serve the folder and open `index.html`:

```
python -m http.server 8765
```

Then go to http://localhost:8765.

## Layout

- `index.html`, `style.css`: page and HUD
- `js/util.js`: helpers and timing constants
- `js/sprites.js`, `js/borders.js`: procedural pixel-art sprites, map edges and the train
- `js/data.js`: buildings, petitions and decisions
- `js/world.js`: map generation
- `js/sim.js`, `js/dark.js`: simulation, approval and the darker storylines
- `js/time.js`: day and night, build timers and builders, crews and lighting
- `js/folk.js`: the regular townsfolk, their traits and memories, the notice board and street talk
- `js/render.js`, `js/ui.js`, `js/tutorial.js`, `js/main.js`: drawing, interface, first-time tutorial and game loop
