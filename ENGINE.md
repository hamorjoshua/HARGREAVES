# Chords engine

The public API lives in `src/engine/index.ts`. Import it directly in Node 22.18+ or Vite. The engine reads no browser or clock state. Seeded states, actions, and event lists are JSON data.

```ts
import { initial, wind, simulateAction } from './src/engine/index.ts'

const before = initial(20)
const preview = wind(before, 2)
const scoreAction = preview.actions.find(a => a.type === 'draw')!
const { state, events } = simulateAction(before, scoreAction)
```

A turn consists of a clockwise notch count (1–11) and a gate action. Peg and Pull take a zero-based hole index. Slack takes a zero-based string index. Decline is always available. `legalActions` lists complete turns. `wind` returns the intermediate board, event frames and available gate actions. Pass the chosen complete action to `simulateAction` with the **original** board. Neither operation mutates its input. Only completed positions and the end of a notch have a gate aligned to a ring position. Catch and release frames can have fractional rotations.

## Slack

Landing on any spool lets the player loosen one string that survived winding. The spool still works if its own string broke. While Slack uses remain, `wind` offers one action per intact string. For example, `{ type: 'slack', notches: 1, string: 2 }` spends one of two uses on the third string. Slack pays out yarn until the string rests at its current length: its rest and snap lengths both increase by its stretch, so its tension returns to zero and it regains its full snap margin. A string at or above `TIGHT_AT` therefore loses its doubled pay. The same string can receive Slack again on a later turn.

In the first version each use added 0.2 to both lengths. Among strings due to snap within six notches, that bought no extra notch 46% of the time and one notch 35% of the time, because a catch often stretches a string by more than 0.2 at once. Snaps cost 8 points, so a planner with a wider search snapped about 1.5 strings a game on purpose, and removing Slack did not lower its scores. With the full loosening and a snap cost of 16, two uses performed as well as four for that planner.

The first active turn is 1. End checks run after the action and any knot, even when several strings snap in one notch. `isTerminal` identifies a finished position. The Earned counter shows points from bends (`state.drawn`). The Score counter shows `score(state)`, which subtracts effort and snap costs from those points.

## Geometry and rule decisions

Coordinates use an upward y-axis, a unit radius, and clockwise angles from the top. Each substep tests signed distance against both moving end segments or the unbent rotating chord. A sign change with projection inside the segment gives contact. The test also includes a hit on the endpoint of the sweep. Subdivision separates multiple events, including two contacts less than one tenth of a degree apart. Exact ties on a diameter are ordered along the string. A new bend touching at the end of a step keeps its incoming contact side. An old bend that straightens releases. A pulled segment contracts along the convex boundary of the pegs it sweeps.

The seeded matching is redrawn if fewer than three legal starting holes exist. This handles the all-diameters case. Post-setup randomness uses the repeating shuffled knot order.

## Scoring

The Score action (`type: 'draw'` in the engine) counts bends on every intact string. Each bend pays `DRAW_BASE`, plus `DEEP_BONUS` when it turns 90° or more, and a string at or above `TIGHT_AT` tension pays `TIGHT_MULTIPLIER` times its bends. Each snap costs `SNAP_COST` points. There is no intact-string bonus. An early end at three snaps keeps the score so far.

This replaces the first version, where only the gate's own string could score and each intact string was worth 2 points at the end. Under those rules only three of the six strings could ever score, since the ring has three stars, and the intact bonus made up most of every score. The calibration bot scored a median of about 12, of which about 10 came from strings left intact, and spent 9 of its 24 turns pulling pegs. Winding, the game's core, was not worth doing.

## Pegs

A peg placed in a hole within `PIN_RANGE` of exactly one string segment presses into that string, which bends around it on the far side at once. The hole must lie in the middle 90% of the segment, and no other peg may sit in the triangle the pushed string sweeps. Other legal holes keep the clearance rule. A pin can snap its string.

Pegs are the player's investment. Knots arrive only every eighth turn and two notches are free, so the player cannot reach a star for free every turn and the strings need the player's own pegs to gain bends. Under the earlier settings, three free notches and a knot every fourth turn, even the beam solver chose Score on 15 or 16 of 24 turns and placed about one peg a game. It now places about four.

The snap margin is 75%. At 50%, strings snapped before the player could score their bends. Geometry still uses point pegs, strings may cross, and the player can choose Score on consecutive turns.

## Calibration and verification

Run `npm run balance` to evaluate seeds 1–128 and the 24 offered boards. An optional integer argument changes the population size. Targets are calibrated against a planner: the beam search below at width 3. The one-move bot is still reported, but it never sees a peg's delayed value and scores a median of about 22. The bot scores each legal complete turn after resolving its snaps and knot. Every turn must wind at least one notch, so its evaluation looks one forced turn ahead and penalizes snaps that even the gentlest next turn cannot avoid. It also penalizes tension and snaps taken.

| Target | Points | Planner wins on seeds 1–128 | Planner wins on offered boards |
| --- | ---: | ---: | ---: |
| Lesson | 47 | 71.9% | 83.3% |
| Standard | 65 | 34.4% | 41.7% |
| Distinction | 85 | 10.9% | 20.8% |

The targets keep the planner's win rates from before the Slack change. Under the new rules the planner snaps 0.46 strings a game, down from 0.71, and uses 1.6 of its 2 Slacks. Wider beams are not a better reference: the planner's median rises from 57 at width 3 to 128 at width 12 and 151 at width 16 without levelling off, so a wider beam measures search effort rather than a strong player. Board 22 was replaced by 46 because the verification solver no longer finds a full-length Standard win on it.

Human difficulty remains to be tested. The verification solver keeps 16 candidate positions per turn to accommodate the extra Slack choices. It considers the two free turns and the first paid turn. Run `node scripts/solve.ts 41` to see a winning replay. Search is bounded and does not establish optimality. The test suite regenerates every offered solution and replays it through the public API. All 24 reach Standard over 24 turns.

`npm test` covers contact, release, simultaneous catches, ordered catches, a full revolution, Pull, Slack targeting and snaps. `npm run check` runs strict TypeScript checking.

## Experiments

Link payment is implemented and defaults off. Each time the player chooses Score, every bend around a player-placed peg earns one extra point. Preview visibility belongs to the interface and does not change winding.

Other switches remain open pending rules for their effects.

- No crossing needs a definition of crossing length and release.
- Majority needs kind assignment, ties and scoring ownership.
- Enclosure needs a definition of a closed region and points per hole.
- Restring needs a timing rule and an action cost or explicit free activation.
- Counter-turn has no specified counter cost.
