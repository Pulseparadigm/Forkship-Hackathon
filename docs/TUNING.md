# Tuning the feel

The game's feel is not scattered through the code. Every number that matters
lives in one mutable object:

```ts
// src/config/physics.ts
export const TUNING = {
  gravity: 1900,
  jumpVelocity: 650,
  maxRun: 265,
  // …
};
```

The player reads it every frame and `GameScene` writes `TUNING.gravity` into the
Arcade world every frame. Change a value and it takes effect immediately.

## The live tuning panel

Press **`~`** (backtick) during a level.

```
TUNING PANEL   ~ to close

▶ gravity               1900
  max fall speed         900
  run accel             2400
  …

[ ] select    - = adjust    0 reset
```

| Key       | Action                         |
| --------- | ------------------------------ |
| `[` / `]` | select the previous/next value |
| `-`       | decrease by one step           |
| `=`       | increase by one step           |
| `0`       | reset everything to defaults   |
| `~`       | close the panel                |

Changes are saved to `localStorage` under `decodify.tuning.v1`, so they
survive a reload. `0` clears the overrides and restores the defaults in code.

> The panel is a development tool. It is available in production builds too —
> harmless, and useful for a workshop demo. Remove the key binding in
> `GameScene.bindKeys()` if you do not want players finding it.

### The workflow that actually works

1. Play the level with the panel open.
2. Change **one** value at a time.
3. When it feels right, write the numbers back into
   `src/config/physics.ts` (the `TUNING` object).
4. Press `0` to clear overrides so you are testing the source of truth again.

If a value feels good locally but wrong on a fresh load, it is still only in
`localStorage` and not in the file. That is the classic gotcha.

---

## Every knob

| Key              | Default | What it does                                                    | If you raise it…                                                                           |
| ---------------- | ------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `gravity`        | 1900    | Downward acceleration, px/s².                                   | Snappier falls, shorter jumps.                                                             |
| `maxFall`        | 900     | Terminal fall speed, px/s.                                      | Faster, heavier falls; harder to react.                                                    |
| `runAccel`       | 2400    | Ground acceleration toward top speed, px/s².                    | Reaches top speed faster; twitchier.                                                       |
| `runDecel`       | 3000    | Ground deceleration when no direction is held, px/s².           | Stops faster; more “sticky”.                                                               |
| `airAccel`       | 1700    | Acceleration while airborne, px/s².                             | More mid-air control.                                                                      |
| `maxRun`         | 265     | Top horizontal speed, px/s.                                     | Faster movement; levels feel smaller.                                                      |
| `jumpVelocity`   | 650     | Instant upward speed on jump, px/s.                             | Taller jump.                                                                               |
| `jumpCut`        | 0.45    | Multiplier applied to upward speed when jump is released early. | Smaller multiplier = bigger difference between tap and hold; `1` disables variable height. |
| `coyoteMs`       | 110     | Grace window to jump after walking off a ledge, ms.             | More forgiving edges.                                                                      |
| `jumpBufferMs`   | 130     | How early a jump press is remembered before landing, ms.        | More forgiving landings.                                                                   |
| `stompBounce`    | 430     | Upward speed after stomping an enemy, px/s.                     | Bigger bounce chains.                                                                      |
| `springVelocity` | 900     | Upward speed from a spring, px/s.                               | Higher launches.                                                                           |
| `invulnMs`       | 1200    | Invulnerability after a hit, ms.                                | More forgiving after mistakes.                                                             |
| `knockbackX`     | 210     | Horizontal knockback away from a hit, px/s.                     | More dramatic hits; can throw you into pits.                                               |
| `knockbackY`     | 300     | Upward knockback when hit, px/s.                                | More “popped up” feel.                                                                     |

### The jump-height formula

Jump height in pixels is approximately:

```
height ≈ jumpVelocity² / (2 × gravity)
```

At the defaults: `650² / (2 × 1900) ≈ 111 px`, about 3.5 tiles. A tile is 32 px.

To make a jump exactly **4 tiles** (128 px) at the default gravity, solve for
velocity:

```
v = sqrt(2 × 1900 × 128) ≈ 697
```

That is why `jumpVelocity` is the first knob to reach for when a level feels
impossible. Check the jump arc before redesigning the map.

---

## Three starting recipes

These are not “correct”; they are useful contrasts to try in the panel.

### Snappy and precise (the default)

```
gravity        1900
maxFall         900
runAccel       2400
runDecel       3000
airAccel       1700
maxRun          265
jumpVelocity    650
jumpCut        0.45
coyoteMs        110
jumpBufferMs    130
```

### Floaty and forgiving

```
gravity        1250
maxFall         650
runAccel       1800
runDecel       2200
airAccel       1500
maxRun          240
jumpVelocity    620
jumpCut        0.35
coyoteMs        160
jumpBufferMs    180
```

### Heavy and fast

```
gravity        2600
maxFall        1200
runAccel       3200
runDecel       4200
airAccel       1900
maxRun          310
jumpVelocity    780
jumpCut        0.55
coyoteMs         80
jumpBufferMs    100
```

Heavy gravity with a high jump velocity gives a fast rise and a hard fall —
great for a dash-heavy character, terrible for precise platforming.

---

## What is _not_ in `TUNING`

Some numbers are structural and live where they are used:

| Number                      | Where                   | Why not tuning?                      |
| --------------------------- | ----------------------- | ------------------------------------ |
| Enemy patrol speed          | `Walker.speed = 62`     | Per-enemy, not global feel.          |
| Moving platform speed       | level JSON `speed`      | Per-platform.                        |
| Coin bob speed              | `Coin` tween            | Cosmetic.                            |
| Camera follow lerp/deadzone | `GameScene.setupCamera` | Changing it mid-run is disorienting. |
| Invulnerability blink rate  | `Player.update`         | Cosmetic.                            |
| World size / tile size      | `GAME` and level JSON   | Layout, not feel.                    |

If you want those live too, add them to `TUNING` and `TUNING_META` — the panel
picks up any key in `TUNING_META` automatically.

---

## Adding a new tunable

1. Add the field to `TUNING` with a comment.
2. Add its metadata to `TUNING_META`: `label`, `step`, `min`, `max`.
3. Read `TUNING.myValue` where it is used.

That is it. It appears in the panel in the order of `TUNING_META`, is clamped,
persisted, and reset with `0`.

```ts
export const TUNING = {
  // …
  dashSpeed: 520,
};

export const TUNING_META = {
  // …
  dashSpeed: { label: 'dash speed', step: 20, min: 100, max: 1200 },
};
```

---

## Tests and tuning

The tuning object is plain data, so a unit test can assert defaults or math
without Phaser. There is intentionally no test that asserts a specific jump
height in pixels — that would make experimentation annoying. Test the
_behavior_ you care about (for example, `approach()` clamps correctly) and tune
by feel.
