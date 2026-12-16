# Divine Odds · PoE 2 weapon calculator

Paste a Path of Exile 2 weapon and see the exact chance that a Divine Orb raises its
physical, elemental or total DPS.

The app has two tabs, each with its own address so you can keep both open in separate
browser tabs:

- **Divine Orb odds** (`#/`, the default): the Divine Orb calculator described below.
- **Rune calculator** (`#/rune`): the original rune calculator. Enter a total, its percentage
  increase and a rune percentage to get the total with runes; results are kept in a history.

## Using it

1. In game, hover the weapon and press **Ctrl + C**. Since patch 0.5 the copy includes
   modifier tiers and roll ranges (Ctrl + Alt + C gives the same text).
2. Open the app and press **Ctrl + V** anywhere on the page.
3. Pick what to improve (Physical / Elemental / Chaos / Total DPS, plus per-element DPS when
   the weapon has several elements), then a goal: beat your current number or reach a target.

Modifiers are marked by the role they play for the chosen DPS:

| Role | Meaning |
| --- | --- |
| **Required** (locked) | The DPS is built from this roll, e.g. flat and % increased Physical Damage for pDPS. It can't be excluded. |
| **Counted / Ignored** | Attack speed. Ignoring it holds it at its current value, so you compare damage per hit. It can also take a condition (e.g. max roll). |
| **Fixed** | Changes the DPS but a Divine Orb doesn't reroll it: runes, soul cores, enchantments, fractured mods, values without a range. |
| **Not in pDPS** | Damage of a type that isn't part of the chosen DPS. |
| **Add condition** | Any other rerolled number can be required to stay at least (or at most) a value; its odds multiply in. |

Older copies without roll ranges (before patch 0.5, or from other sites) also work: ranges
for rare and magic DPS modifiers are then estimated from the bundled PoE 2 tier tables
(`src/lib/tierData.ts`) and marked with ≈. Unique modifiers aren't in those tables.

For weapons below 20% quality, physical damage is calculated at 20% quality by default, which
is how the trade site shows pDPS. You can switch back to the tooltip's own quality.

Attack speed can also take a condition while it's counted, e.g. "only results where attack
speed rolls its max". Because attack speed changes the DPS, that condition is counted
together with the DPS goal rather than multiplied in.

## How the odds are calculated

- A Divine Orb rerolls the numbers on every implicit and explicit modifier at once. Each
  number is uniform over its range; the min and max of `Adds X to Y` roll independently, as do
  the lines of a hybrid modifier. Fractured mods, runes / soul cores and enchantments keep their
  values. Crafted (essence) mods reroll by default; there's a switch in case they don't.
- Physical damage = round((base + added) × (1 + increased%/100) × (1 + quality/100)), rounded
  half up once at the end. Elemental and chaos damage are added flat.
- Attacks per second = base × (1 + increased attack speed%/100), shown to 2 decimals.
  DPS = (min + max) / 2 × shown attacks per second, like the in-game tooltip and trade site.
  Chaos counts towards total DPS, never elemental DPS.
- Base damage and base attack time are worked back out from the tooltip, so no base-item
  database is needed. If the rebuilt numbers don't match the tooltip, the app says so.
- It is not a simulation: every possible combination of rolls is counted (by convolving the
  rolls together, with the game's rounding), so the odds are exact. The tests check it against brute-force enumeration and against
  real copied items with known bases (`tests/fixtures`).

Code map:

- `src/App.tsx`: tab bar and hash routing; `src/DivineCalculator.tsx`: the Divine Orb tab;
  `src/rune/`: the rune calculator tab.
- `src/lib/parseItem.ts`: parses copied item text (current and older formats).
- `src/lib/weapon.ts`: weapon damage model (base, fixed parts, rerolled rolls).
- `src/lib/odds.ts`: exact outcome distribution and probability helpers.
- `src/lib/metrics.ts`: available DPS metrics and modifier roles.
- `src/lib/tiers.ts`, `src/lib/tierData.ts`: tier lookup for copies without ranges (patch 1.0.0b data).

## Development

```bash
npm install
npm run dev     # start the app
npm test        # engine tests (Node's built-in runner, Node 22.6+)
npm run build   # type-check and build
npm run lint
```
