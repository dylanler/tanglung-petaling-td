# The Last Tanglung: Petaling Street

A single-player 2.5D tower defense game built with Vite, TypeScript, Canvas 2D and the Web Audio API. The illuminated Petaling Arch is the goal at the far end of the lane. Defend it for ten waves to unlock endless mode.

## Run locally

Use Node.js 22.13+ or 24 and npm.

```sh
npm install
npm run dev
```

`npm test` runs the simulation tests using Node’s TypeScript support. `npm run build` type-checks the project and writes the static site to `dist/`. Use `npm run preview` to serve it locally. For Vercel, import this directory as a Vite project with the default build command and output directory. The game needs no server functions or API credentials.

## Play

The street starts with a Tanglung Api and Meriam Buluh, RM 320 and 20 shrine health. On touch, tap a tower card to preview its stats, then tap a plus to build. If you select a plot first, tap the card again to confirm. You can also drag a card onto the street. Select a placed tower to inspect its range, buy up to two upgrades, or sell for 70% of its total cost.

Tap Start Wave to scout the lineup, then Launch Wave to begin. On desktop, hover to scout and click to start. Before wave two, tap a suggested tower above a plot to preview its range and cost.

Every wave carries an **Ang Pau**. Leave it sealed for RM 45 on clear, or tap it once during combat to trade RM 20 of that reward for RM 10 immediately per lit spirit. The burst deals half of each target’s maximum health (12% on bosses). Catch three or more to turn a profit. Select a Tanglung Api to see its stretch of road, spread lanterns to cover more ground, or use Teh Tarik to hold a crowd in the light. Each spirit counts once, even where lanterns overlap.

The lion starts ready. Trigger it in battle to send a shockwave from the arch toward the entrance. Kills and time in combat recharge it. Take a moment between waves to build or check the field guide. Endless mode keeps your defenses, funds and remaining health. The result screen can save a PNG scorecard locally.

| Key | Action |
| --- | --- |
| 1–5 | Select a tower |
| Space | Start the next wave |
| Q | Lion Dance Awakening |
| E | Open Ang Pau |
| F | Switch between 1× and 2× |
| P | Pause or resume |
| H | Field guide |
| M | Mute or unmute |
| Escape | Cancel selection or toggle pause |

Audio starts after a user gesture. The simulation pauses when the tab is hidden during a wave. Reloading starts a new run.

## Project layout

- `src/world.ts` holds the lane spline, ground projection and build sites.
- `src/game.ts` implements the fixed-step simulation, economy, targeting, upgrades and waves.
- `src/scene.ts` draws depth-sorted units, mist, lights, ranges and combat effects.
- `src/audio.ts` synthesizes effects and plays `/score.mp3`, `/intro.mp3` and `/payoff.mp3` from the public directory. A synthesized melody takes over if the score fails to load.
- `src/main.ts`, `src/style.css` and `index.html` handle interaction and layout.
- `src/scorecard.ts` renders the end-of-run souvenir.

## Artwork

The game uses original artwork generated with the requested OpenAI image CLI, `openai_image.py`, using `gpt-image-2`. The background was converted to WebP. Sprite sheets and the wordmark were cropped, masked and optimized for local use. Generation is independent of game execution and the build.

| Generation prompt | Source size | Final assets in [public/art](public/art/) |
| --- | --- | --- |
| [Street](art/prompts/petaling.txt) | 2048 × 1152 | petaling.webp |
| [Towers and lion](art/prompts/towers.txt) | 1536 × 1024 | api, bamboo, tea, drum, spire, lion |
| [Spirits](art/prompts/spirits.txt) | 2048 × 1024 | bayang, wisp, toyol and galah in poses 0 and 1 |
| [Icons](art/prompts/icons.txt) | 1536 × 1024 | heart, coin, mask, lantern, pad, swords |
| [Title](art/prompts/title.txt) | 1536 × 576 | title.webp |

Fontsource packages supply the locally hosted Lora, Cinzel and Nunito Sans variable fonts. Their licenses are included in `public/licenses/`.
