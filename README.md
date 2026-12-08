# Decodify: Decode the Static

**Decodify** is a 2D platformer about a broadcast that is falling apart. You play **Pix**, a small decoder robot sent into a radio signal that has been split in two. Cross five sectors, flip the world between its **cyan** and **pink** phases, and collect the **cipher shards** that decode the last clear message.

**▶ Play it live: https://pulseparadigm.github.io/Forkship-Hackathon/**

Built for the **Decode December: Online Preliminary Hackathon** on the Decodify starter (Phaser 3 + TypeScript + Vite).

```bash
npm install
npm run dev        # open the printed URL, press Enter twice
npm run check      # identity check + secret scan + validate + typecheck + tests + build
```

On Windows PowerShell, use `npm.cmd` if script execution is blocked. Node **22.12+** is required.

---

## Controls

| Action                                       | Keys                                            |
| :------------------------------------------- | :---------------------------------------------- |
| Move                                         | `A` / `D` or `←` / `→`                          |
| Jump (hold for higher)                       | `Space`, `W`, `Z`, or `↑`                       |
| Drop through a one-way platform              | `S` or `↓`                                      |
| **Dash** (once per airtime)                  | `C`, `Shift`, or `K`                            |
| **Phase shift** (swap cyan/pink)             | `X`, `E`, or `J`                                |
| Pause / resume                               | `Esc` or `P` (then `Q` to quit, `R` to restart) |
| Restart level                                | `R`                                             |
| **Mute / unmute** (remembered, any screen)   | `M`                                             |
| Tuning panel                                 | `` ` `` / `~`                                   |
| Unlock all levels (Level Select, for judges) | `U`                                             |
| Quick play from Level Select                 | `1`–`5`                                         |
| Erase saved progress                         | `R` twice on the title screen                   |

Touch devices get on-screen buttons for move, jump, dash (`»`) and phase (`◐`).

---

## What changed from the starter

### New levels (World 2: The Static)

| Sector | Name            | What it teaches                                                                                                                                                                                           |
| :----- | :-------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2-1    | **Signal Lost** | The phase shift. A cyan wall that only disappears when you shift, a pink bridge that only exists after you do, a mid-air shift over a spike pit, and a shard vault you can only enter in the right phase. |
| 2-2    | **Crosstalk**   | The dash and the laser gates. A dash gap, a corridor of three lasers firing as a wave you can follow, a pink/cyan stepping-stone pit, and a wide dash jump through a pulsing laser.                       |
| 2-3    | **The Core**    | Everything at once, vertically. A transmitter tower climb with mid-air phase hops, a laser ledge, a phase-bound enemy, spike floors and an optional dash branch to the hidden third shard.                |

World 1 is reworked too. **1-1 First Contact** and **1-2 Interference** now have new names, story NPCs, three cipher shards each and a cipher message.

### Original mechanics and entities

- **Phase shift** (`X`): every `a` tile is solid in phase A and every `b` tile in phase B, and only one set exists at a time. The shift is refused, with a "jammed" buzz and shake, if the incoming blocks would appear inside you, so it can never crush the player. Shifting in mid-air is the core skill.
- **Signal dash** (`C`): a short burst that ignores gravity and leaves pink after-images. It recharges on landing _and_ on a stomp, so stomp, dash, stomp chains work.
- **Glitch** (`enemy.glitch`): a corrupted packet that only exists in one phase. In its own colour it is fast, solid and dangerous; in the other phase it is a harmless ghost. Shift to dodge it, or shift to make it real and stomp it.
- **Drone** (`enemy.drone`): hovers, patrols a lane and bobs on a sine wave, so the stomp window moves.
- **Laser gate** (`hazard.laser`): pulses on and off and always flickers a warning line first. Lasers have per-gate offsets, so a row of them fires as a wave.
- **Relay beacon** (`checkpoint`): respawn here after a death, in the phase you were in when you reached it. Shards you already found stay found.
- **Cipher shards** (`shard`): three per sector. Find all three and the result screen decodes that sector's line of the story; miss one and it stays scrambled.

### Polish and feedback

- **Synthesised audio**: jump, coin, shard, stomp, hurt, death, spring, dash, phase shift, jammed shift, checkpoint, laser, win and menu blips, plus a looping chiptune track. Everything is generated with the Web Audio API, so there are no audio files and nothing to fail to load. The music ducks on pause, and `M` mutes and is remembered.
- **Juice**: hitstop on stomps and hits, a screen flash and shock ring on phase shifts, dash after-images, landing dust, a shard pickup flash and pop-in animation on phase blocks.
- **HUD**: a run timer, a shard tracker (◆◇◇), a phase indicator that changes colour, a dash-ready indicator, respawn messages with a death count, and hints shown under the top bar so they never cover the play area.
- **Result screen**: time, shards, coins, score, lives or deaths, the decoded (or scrambled) cipher message, and best time per level.
- **Level select**: two worlds, with best shards and best time on each card.
- **New look**: Pix (a recoloured hero with antenna and visor), circuit-board tiles, three night themes (`static`, `signal`, `core`) with stars and scanlines, and a title screen whose colour-split logo glitches like a weak signal.

### AI Bonus: the Oracle (works fully offline)

The **Oracle** (`npc.oracle`, the purple NPC at the start of 2-1 and 2-3) is the one character whose lines are written at runtime by a language model. It reacts to **this attempt**: the sector name, how many times you have died (fresh, trying or struggling) and how many shards you have found.

- **What the model decides:** the wording of three short lines.
- **What the game guarantees:**
  - The Oracle always speaks its authored lines first.
  - The request never blocks play; it runs in the background with the client's 25 s timeout.
  - Replies are sanitised: quotes and markdown are stripped, chatty preambles are dropped, lines are capped at 3 and at 90 characters each, and an empty reply is discarded.
  - Results are cached per situation, so a respawn never asks again.
- **Offline behaviour:** with no `VITE_AI_BASE_URL` in `.env.local`, the game makes **no network requests at all**: no console errors, and the authored lines are used. If an endpoint is configured but down, slow or returns garbage, the result is the same: authored lines and no crash or stall.
- When live lines arrive, the Oracle's name tag changes to **"Oracle ◉ live"** so you can see it on screen.

To try it: `cp .env.example .env.local`, fill in your OpenAI-compatible gateway (see [docs/AI.md](docs/AI.md)), and restart `npm run dev`. A real provider key (Groq, OpenAI, ...) goes in `AI_API_KEY`, **without** the `VITE_` prefix: the dev proxy attaches it to `/llm` requests, so it never reaches the browser or a build. Tested live with Groq (`openai/gpt-oss-120b`). You can also open the page with `?ai=1` to force it on for a single session.

Code: [src/ai/oracle.ts](src/ai/oracle.ts) (prompt, guard, cache) and the `npc.oracle` factory in [src/content/index.ts](src/content/index.ts).

---

## Architecture notes

| Piece                                                                                                 | Where                                                                                 |
| :---------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------ |
| Phase blocks (tiles, merged bodies, colliders toggled per phase, "would this crush the player" check) | [src/systems/LevelManager.ts](src/systems/LevelManager.ts), `GameScene.tryPhaseShift` |
| Dash (a `Player` subclass, no changes to the base controller's movement)                              | [src/content/player.ts](src/content/player.ts)                                        |
| Per-attempt state that survives a respawn (checkpoint, shards, deaths, timer)                         | [src/systems/LevelSession.ts](src/systems/LevelSession.ts)                            |
| New entities, registered through the starter's entity registry                                        | [src/entities/](src/entities/), [src/content/index.ts](src/content/index.ts)          |
| Synth audio and music sequencer                                                                       | [src/core/sfx.ts](src/core/sfx.ts)                                                    |
| Generated art (tiles, phase blocks, Drone, Glitch, shard, beacon, Pix)                                | [src/core/textures.ts](src/core/textures.ts)                                          |
| Levels                                                                                                | [src/levels/world2/](src/levels/world2/)                                              |

New level-JSON fields: `"startPhase": 0 | 1`, `"cipher": "..."`, legend kinds `phaseA` / `phaseB`, and objects `enemy.glitch` (`"phase": "a" | "b"`), `enemy.drone` (`range`, `speed`, `bob`), `hazard.laser` (`length`, `onMs`, `offMs`, `offset`), `checkpoint`, `shard`, `npc.oracle`, `npc.tally`, `npc.relay`. `npm run validate` checks the new fields.

## Tests

Full QA pass, bug log and test matrix: **[docs/QA_REPORT.md](docs/QA_REPORT.md)** (25 bugs found and fixed, each with a regression test).

- `npm test`: unit tests, including new ones for the level session, the phase-overlap safety check, the Oracle's reply guard and prompt, best time and shards in saves, and that every shipped level is valid, hides exactly three shards and has a cipher line.
- `npm run test:e2e` (run `npx playwright install chromium` once):
  - the starter smoke tests;
  - World 2 tests: each new level boots, shifts phase, dashes and completes, and death respawns at the beacon;
  - **reachability probes** that replay real key presses to prove the hardest jumps, mid-air phase hops and the dash gap are possible.

## Asset credits

Everything in this build was made for it, so nothing needs third-party credit:

- **Art:** all sprites, tiles and backgrounds are drawn at runtime with the Canvas API in `src/core/textures.ts` and `src/core/background.ts`. The `public/assets/demo-*.png` files come from the starter and are not used.
- **Audio:** all sound effects and music are synthesised at runtime with the Web Audio API in `src/core/sfx.ts`. There are no audio files.
- **Fonts:** system fonts only.
- **Engine:** [Phaser 3](https://phaser.io) (MIT). Starter kit: Decodify (Decode December).

## For judges

- Press **`U`** on Level Select to unlock every sector, or `1`–`5` to jump straight in.
- The game is complete with no AI gateway: the Oracle simply uses its authored lines.
- `npm run check` passes (identity, secret scan, validate, typecheck, tests, build).

## What I would add next

A boss in the Core that alternates phases on its own, a level editor that exports level JSON, and an Oracle that generates a bonus sector's layout, run through `validateLevel` before it is playable.
