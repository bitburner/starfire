# STARFIRE

A classic vertical-scrolling arcade space shooter in the spirit of Xevious,
built with plain HTML5 canvas and the art in `sprite-sheet.png`.

## Run it

Serve the folder over HTTP (the sprite sheet is processed with canvas
`getImageData`, which browsers block on `file://`):

```
python -m http.server 8641
```

Then open http://localhost:8641

## Controls

| Key | Action |
|---|---|
| Arrows / WASD | Move |
| Space | Fire (hold for autofire) |
| X | Smart bomb (clears bullets, damages everything) |
| P | Pause |
| M | Mute |

## Gameplay

- Endless waves of enemies in scripted patterns: sine columns of fighters,
  drone V-formations and loop swarms, slow bomber rows, aimed-fire turrets,
  corner swoopers, and dive bombers. Difficulty scales with the wave number.
- Every 5th wave is a boss with a health bar, ring and fan bullet patterns,
  and an enraged phase below half health.
- Power-ups: RAPID FIRE (stacks ×3), SPREAD SHOT (stacks ×2), SHIELD
  (absorbs one hit), +BOMB. Score gems drop for bonus points.
- 3 lives, extra life at 20k then periodically after. Hi-score is saved in
  `localStorage`.

## Dev extras

- `?wave=N` — start at wave N (e.g. `?wave=5` to jump to the first boss).
- `?debug` — exposes `window.__game` with `state`, `hurtBoss(n)`, `godMode()`.

## Files

- `index.html` — page shell and canvas
- `js/atlas.js` — sprite-sheet coordinates and background-keying loader
- `js/audio.js` — synthesized WebAudio sound effects and music loop
- `js/game.js` — game logic, wave scripting, rendering
