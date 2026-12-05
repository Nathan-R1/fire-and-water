# Rummy Club: design spec (draft)

Status: playable. Milestones 1–5 are built, and 6 except tags and two bosses (§9). Section 10
lists what's still open.

Decided so far:
- **Turns** alternate between the two players.
- **One shared bag** for the team.
- **Draws** reset each combat. Running out of draws **loses the run**.
- **Score** is the total value of everything on the board, shown top left, Balatro-style.
  A meld's value is its **points** (the chips' numbers) × its mult, steeper for harder melds:
  set of 3 × 5, set of 4 × 10, flush × 12, big flush × 30, run × 3 / 6 / 10 / 15 / 21… by
  length (the triangular numbers). A **wild is worth 1**.
- **Scoring happens at End turn**: points are only counted when a turn is ended, and a
  combat is won when, at the end of a turn, the board's score reaches the target.
- **Run length**: 12 combats (4 antes).
- **Shop prices** are all 0 for now, until they're set.

A co-op (or solo) roguelike rummy game. You and a partner lay sets and runs of numbered
chips on a shared board to build its total value up to a target before your draws run out.
Between combats you visit a shop to reshape the bag and buy **power strings** with abilities
that bend the rules. The genre is rummy tile games; the run structure, economy and
rule-bending power-ups take their cue from deck-building roguelikes like Balatro. The
names, art and specific cards are our own.

## 1. The game in one paragraph

The team shares one **bag** of chips: numbers 1–13 in four colours, two of each, plus 2
wilds. A **combat** deals each of you 14 chips. Take turns laying **melds** on the shared
**board**: **sets** (3–4 of a number, all different colours) and **runs** (3+ in a row, one
colour). You can add to any meld and rearrange the board, as long as everything is valid
when you end your turn. The board's **score** is the total value of its melds, counted
when a turn ends. Reach the combat's **target** at the end of a turn and you win. If you can't play, you **draw**, and draws
are limited. Run out and the run is over. Rearranging can raise the score or lower it, so
every edit is a choice.

## 2. Chips, melds and the board

**Words**: a **chip** is a tile; its **points** are its value (its number; a wild is 1). A meld
scores **points × mult**; the board's total is the **score**.

- **A chip** has a number (1–13) and a colour (red, blue, yellow, black), or is a **wild**
  (any number and colour, decided by where it's played). Chips can carry an
  **enhancement** from the shop (§5).
- **The bag**: shared by the team, starting with one of each number in each colour
  (52 chips) and 2 wilds, 54 in all: small, so a chip you change turns up often (one
  changed chip: ~31% of combats solo, ~57% co-op, against 16% / 29% with the old 106). For a steadier opening, wilds start with the
  **Starting** enhancement: one in solo, both in co-op (so each player opens with one). Both players draw from it, and the shop changes it.
- **Starting bags** (picked when hosting, after co-op or solo; a new run keeps it):
  **Classic** (above); **Big Bag** (two of everything, 106; max hand 18); **Wild Bag** (Classic
  + 4 more wilds); **Black Bag** (black and blue, two of each, no wilds, 2 bricks; 4 power
  string slots; starts with Colour Blind); **Court** (7–13, two of each colour); **Gilded** (8 random chips enhanced);
  **Gold** (start with 10 coins); **Powerhouse** (6 power string slots, 6 draws a combat);
  **Creative** (Classic + 2 bricks; the first shop is 3 free Level Ups and nothing else; no Remove,
  ever); **Splattered**, last (54 chips, each one of the 53 kinds at random: 52 numbers or a
  wild, no bricks; the first shop's power string row is a free 🎁 Starter pack: pick 📏 Long
  Arm (runs can skip a number) or 🎨 Colour Blind (sets may repeat a colour); its only
  Starting chip is one extra wild on a ⏲ Timer, gone for good after the first combat). Each
  player gets a Starting wild when the bag has wilds.
- **Bricks**: duds. A brick takes a place in your hand and can't go in any meld; put it back
  when your hand is full, pass it, Refresh it, or Remove it in the shop.
- **Difficulty** (picked after the bag; each level adds its rule to all those above; shown in
  ⚙ → Difficulty): **Sofa** (none) · **Dining Chair** (the Small blind pays no reward) · **Lawn
  Chair** (targets grow faster by ante, final boss 10,000) · **Airline Seat** (power strings
  1 in 4 permanent: can't be sold) · **Brick Wall** (2 bricks to start) · **Glass** (power
  strings 1 in 4 glass: break after 3 combats) · **Diamond Spike** (each purchase costs a draw
  next combat, at least 1 left).
- **Co-op**: who starts alternates each combat.
- **Melds**:
  - **Set**: 3 or 4 chips of the same number, all different colours.
  - **Run**: 3 or more consecutive numbers in one colour (no wrapping 13 → 1 unless a power
    chip says so).
  - **Flush**: 3 to 6 chips of the same number, all the **same** colour. The starting bag
    has only one of each, so flushes come from wilds, Glass, Plastic, Clone and Duplicate:
    the payoff for deck-building.
- **The board** is shared. On your turn you can:
  - lay new melds from your hand;
  - add chips from your hand to any meld;
  - rearrange the board: split, join and move chips between melds, including your
    partner's.

  When you end your turn, every meld must be valid, and you must have played at least one
  chip from your hand. If you can't do both, you **draw** instead, and the board goes back
  to how it was.
- **No opening threshold**: there's no "first meld must total 30" rule.

## 3. Scoring

The **score** is the total value of every meld on the board, shown **top left**, big,
Balatro-style, next to the combat's target. It's calculated **when a turn is ended**: while
you arrange chips nothing is scored, and when you press **End turn** (and the turn is
valid) the board is scored and the total updates.

A meld's value is the **sum of its chips**, multiplied:

| Meld | Value | Examples |
|---|---|---|
| Set of 3 | its points × 5 | three 7s → 21 × 5 = 105 |
| Set of 4 | its points × 10 | four 7s → 28 × 10 = 280 · four 13s → 52 × 10 = 520 |
| Flush (3–4 of a number, **one colour**) | its points × 12 | three blue 8s → 24 × 12 = 288 |
| Big flush (5–6 of a number, one colour) | its points × 30 | five blue 8s → 40 × 30 = 1200 |
| Run | its points × 3 / 6 / 10 / 15 / 21… (length × (length − 1) ÷ 2) | 10-11-12 → 33 × 3 = 99 · 9-10-11-12 → 42 × 6 = 252 · 4-5-6-7-8 → 30 × 10 = 300 |

- A **wild is worth 1**, whatever it stands in for: 7-wild-7 as a set is 15 × 5 = 75.
- Because it's the **board's** value that counts, not points per play, edits matter:
  - a long run is worth more than the same chips split up, so splitting costs points
    (5-6-7-8-9-10 is 45 × 15 = 675; 5-6-7 + 8-9-10 is 54 + 81 = 135);
  - extending a run raises it, more so at the high end;
  - taking a chip out of a long run to complete a set, or using a wild in place of a
    high chip, can cost more than it gains, so every rearrangement is a trade-off.
- **Momentum**: every turn ended by playing adds +0.1 to a team-wide multiplier on the
  board's score (×1.1, ×1.2, …), shown next to the score. Any draw resets it to ×1.0, so
  steady play pays and hoarding chips with draws costs a real share of the score. (The
  Tax's forced draw doesn't reset it: you still played.)
- **Power strings and enhancements** change values (§6), e.g. "red runs ×2".

## 4. A combat, and a run

| | |
|---|---|
| Hands | 14 chips each, from the shared bag |
| Turns | Alternate: player 1, player 2, player 1… (solo: every turn is yours) |
| On your turn | Play (see §2), **or** draw 1 chip from the bag (spending one of the team's draws) |
| Solo free draw | In solo, every End turn where you played draws you a chip, free (no draw spent, Momentum kept; not when your hand is full). The first time in a run, a "Free solo draw" pop-up says so |
| Empty hand | Play out your whole hand and you draw a fresh 14 at the End turn: free (no draw spent, Momentum kept) |
| Max hand | 15 chips. Draw with 15 or more and you put one chip from your hand (the new one too) back in the bag, anywhere, before the turn passes |
| Draws | A shared budget per combat (e.g. 10), shown as pips. **It resets every combat.** |
| Win | At **End turn**, the board is scored; if it reaches the target, you win the combat. |
| Lose | The team needs to draw with none left, or the bag is empty. **The run is over.** |
| Pass a chip | Up to 2 times per combat, hand your partner one chip from your hand (not in solo) |
| AI partner | ⚙ → 🤖 AI partner: in co-op, the AI plays your partner's seat while it's empty (greedy: lays its best melds, adds to the board, else draws; never uses action chips or shops; always ready for the next combat). A player joining takes the seat over. |
| Partner's hand | Either player can look at their partner's hand (the 👁 button; tap again to hide it); by default you see only the count. |
| Turn timer | Optional, off by default. |

**Unused draws** when you win become coins, Balatro-style.

**The run**: 4 antes of 3 combats, each with a target score:

| Ante | Small | Big | Boss |
|---|---|---|---|
| 1 | **300** | 450 | 600 |
| 2 | 750 | 1050 | 1350 |
| 3 | 1650 | 2100 | 2550 |
| 4 | 3000 | 3750 | 4500 (final boss) |

**Endless**: beat the final boss and you can choose to keep going. Each endless ante's boss
target is the final boss (4500) × 10 for the first (45,000), × 500 three antes later
(2,250,000), growing evenly between (× ~3.68 an ante); Small and Big keep the ⅔ and ⅚
shares; 8 draws; a new boss rolled each ante. It ends when you lose.

These are placeholders to tune by playing. The draw budget also tightens with the antes
(12 → 8).

- **Skipping**: a Small or Big combat can be **skipped** for a **tag** (a free reward, e.g.
  "next shop: a free power string").
- **Boss combats** bend a rule, one per ante. Antes 1–3 draw from the **normal** pool
  (no repeats in a run); the last ante draws from the **final** pool (the build breakers);
  endless antes draw from either.

| Boss | Pool | Rule |
|---|---|---|
| The Miser | normal | Every draw costs 2 draws (with 1 left, a draw takes the last one) |
| The Purist | normal | Wilds can't be played |
| The Long Way | normal | Runs must be 4 or more |
| The Splitter | normal | No sets (flushes and runs still count) |
| The Tax | normal | Every 3rd turn costs a draw, even if you play |
| The Stop Sign | normal | Red chips are worth 0 points |
| The Cold Shoulder | normal | Blue chips are worth 0 points |
| The Coward | normal | Yellow chips are worth 0 points |
| The Blackout | normal | Black chips are worth 0 points (wilds have no colour) |
| The Heartbreaker | final | Each turn, one random power string is switched off (greyed with 💔) |
| The Wither | final | Every meld type you play loses a level until the combat is over |
| The Grindstone | final | Every meld type's mult and bonus points are halved (the chips' own points count in full) |

## 5. The shop

After every won combat. Coins are the team's (one shared purse). Either player can buy,
and both see the shop live. Prices are **on** (PRICES_ON in the catalogue; first pass, priced by impact on the final
boss, about 100 coins a run): the costs below may be older placeholders, the catalogue has the real ones
to set later.

- **Income** (kept now so the economy is ready when prices are set):
  - a base reward per combat (Small 3, Big 4, Boss 5);
  - +1 per 2 unused draws (Banker: +1 more per draw);
  - interest of +1 per 5 coins held (up to +5, from 25 held). When you win, a cash-out sits
    under "Target beaten" with the winning board (each of these in turn, then the total)
    until you tap To the shop; the score breakdown still opens meanwhile. The shop shows
    what the coins you keep will earn.
- **Layout**, top to bottom, each offer a square box with its icon (tap to buy, hold for
  what it does):
  1. 2 random **power strings**; each slot has a 1 in 4 chance to be a **Level Up** instead
     (pick a meld type: +1 mult and +20 points for it for the rest of the run; stacks, no rack slot),
     or (rare, 1 in 20) a **Level Up All** (cost 8: every meld type +1 level, no rack slot);
  2. 2 **packs** (either can come **Big**, 1 in 10: 5 to choose from for 1.5 × the price: a Big Chip Pack picks 2 of them, a Big Power Pack 1), each a **Power Pack** 1 in 5 (cost 5) (pick 1 of 3 power strings rolled like the shop's;
     needs a free slot) or otherwise a **chip pack**: open one and pick 1 of 3 chips for the bag (hold a chip to see what
     it does). Each is an action chip (1 in 4), a wild (1 in 10) or an enhanced number chip;
  3. 2 random **services**, each good once. Buying one opens the bag to pick the chip
     (then the colour, ±1 or enhancement where it needs one).
  Along the bottom: **Reroll** (new power strings, packs and services; a pack opened but not yet picked from is kept), **Bag**, **Next combat**.
- **The bag view** (shop and combat): your power strings along the top (tap for details;
  sell one from its card in the shop), then the chips (hold one for details). In a combat,
  tap the title to switch between what's left in the bag and the full bag (every chip,
  in play or not).
- **Services** (2 of these on offer each shop). Each deals 14 random chips from the bag
  (Balatro-style), 1 more for each chip of max hand above 15 (e.g. 20 with Deep Pockets), and
  you pick one of those. The deal is fixed for the visit: closing and
  reopening a service shows the same deal. A reroll deals again.

| Service | Cost | Effect |
|---|---|---|
| Remove | 3 | Take a chip out of the bag for good (not below the opening hands + 12 draws: 26 solo, 40 co-op) |
| Duplicate | 5 | Add a copy of a chip (the copy doesn't keep Starting) |
| Enhance | 5 | Give a chip an enhancement (choose 1 of 2 offered) |

- **Enhancements** (a meld is worth (points + 20 per Bonus) × (its mult + 5 per Mult) × 2 per Glass, then power strings):

| Enhancement | Effect |
|---|---|
| Bonus | +20 points in the meld it's in |
| Mult | +5 mult for the meld it's in |
| Gold | +2 coins when the combat is won with it on the board |
| Glass | Counts as any colour, and ×2 mult for its meld; 1 in 4 chance it shatters (leaves the bag) after the combat |
| Plastic | Counts as any colour |
| Starting | Always dealt into your or your partner's opening hand; with more starting chips than fit (14 solo, 28 in co-op) a random pick |
| Replay (action chips only) | The first time you use it in a combat it goes back into the bag (anywhere) instead of being used up |
| Fire (action chips only) | +0.5 Momentum when you use it |
| Exploding (action chips only, rare) | When you use it, pick a chip in your hand: it leaves the bag for good (or close to keep them all); nothing else happens until you've picked |
| Growth (action chips only, rare) | When you use it, draw until your hand is full: no draws spent, Momentum kept |

An action chip takes Starting or one of the action enhancements; a number chip or wild takes
any of the others. The rare ones are in the running for an Enhance offer 30% of the time.

## 5b. Action chips

Chips in the bag like any other, played **on their own** from your hand (tap it, then
**Use**) for an effect. Using one doesn't end your turn, spend a draw, change Momentum
(except Stoke) or count as your turn's play. It's **used up for this combat only** and is
back in the bag for the next. They turn up in chip packs, and the only enhancement they take is Starting (so one can be guaranteed in an
opening hand). They can't go in melds.

| Action chip | Effect |
|---|---|
| 🔎 Tutor | Pick any chip left in the bag and take it into your hand |
| 🔭 Scout | Look at the top 5 chips of the bag and take 1 (the rest stay on top) |
| 🔄 Refresh | Put 1–3 chips from your hand back in the bag (anywhere) and draw that many |
| 🔥 Stoke | +0.5 Momentum |
| 🪞 Clone | A copy of a chip in your hand, for this combat only |

The 👜 Bag button shows what's left in the bag (sorted, never in order), so you can plan.

## 6. Power strings

(Renamed from power chips: they're bag modifiers, not chips.)

They sit in the team's **rack** (5 slots), always on. Selling one gets half its price
back. Rarities: common, uncommon, rare.

| Power string | Rarity | Ability |
|---|---|---|
| Red Hot | common | Red runs are worth ×2 (and the same for each colour: Blue Moon, Yellow Belly, Black Tie) |
| High Roller | common | A meld made only of 11s, 12s and 13s (wilds count too): +10 points (so × its mult) |
| Hot Hand | common | Your first draw each combat: draw 2, keep 1, put the other back |
| Banker | common | +1 extra coin per unused draw |
| Peek | common | See the top 3 chips of the bag |
| Generous | common | The first pass each turn is free (doesn't use up the 2 a combat) |
| Long Arm | uncommon | Runs can skip one number inside: 4-5-7-8 is a run of 4 (× 4, by its chips) |
| Lucky Seven | uncommon | 7s are wild |
| Wraparound | uncommon | Runs can wrap 13 → 1 |
| Colour Blind | uncommon | Sets may repeat one colour |
| Recycler | uncommon | Once per combat, swap a chip in your hand for the top of the bag (no draw spent) |
| Second Wind | uncommon | The first time you'd run out of draws, get 2 more |
| Rainbow | rare | A set of all 4 colours is worth ×2 |
| Multiplier | rare | The whole board is worth ×1.25 |
| Dealer's Error | rare | Boss rules don't apply |
| Short Hop / Four Steps / Long Road | common | Runs of 3 / 4 / 5+: +5 mult |
| Three of a Kind / Four of a Kind | common | Sets of 3 / 4: +5 mult |
| Flush Fund / Flood | common | Flushes (3–4) / big flushes (5–6): +5 mult |
| Hopscotch, Staircase, Marathon, Triplets, Quads, Tidepool, Tsunami | rare | ×1 board mult, +0.1 for every meld of its type (Tidepool +0.2, Tsunami +0.5: flushes are rarer) (run of 3, 4, 5+; set of 3, 4; flush; big flush) played from when you get it |
| Tenner | common | +10 points to every meld |
| Fast Lane / Matching Set | common | +20 points to every run / set |
| Runner / Collector | uncommon | +1 point to every run / set, growing +5 for every run / set played from when you get it |

| Pogo / Escalator / Express | uncommon | ×1 board mult, +0.2 (Express +0.5) per run of 3 / 4 / 5+ played this combat (back to ×1 each combat) |
| Triad / Quartet / Ripple / Deluge | uncommon | Sets of 3 / sets of 4 / flushes / big flushes: +20 points, +10 (Deluge +100) per one played this combat (back to +20 each combat) |
| Spotlight | rare | Every enhanced chip counts as Starting |
| Polisher | uncommon | Each chip you play: 1 in 5 chance to gain +10 points for good |
| Tempered | common | Glass never shatters |
| Big Grip | uncommon | Max hand +2 (17) |
| Open House | uncommon | Max hand +1 per meld on the board |
| Deep Pockets | common | Max hand +6, but 6 fewer draws a combat (at least 1) |
| Trophy Case | uncommon | Max hand +1 per boss beaten since you got it |
| Big Catch | uncommon | Max hand +0, +1 per new big flush played since you got it (lasts the run) |
| Encore | uncommon | The free fresh hand comes at 2 chips or fewer, not just 0 |
| Crowd | uncommon | ×1 board mult, +0.1 per meld on the board |
| Steady Hands | uncommon | A draw halves Momentum's gain instead of resetting it |

**Meld types** (the score breakdown's rows, what Level Up and these power strings name): runs
of 3, runs of 4, runs of 5+, sets of 3, sets of 4, flushes (3–4), big flushes (5–6). A meld
**counts as played** at an End turn that put a chip into it, but **each chip counts toward a
meld type only once a combat**: a meld whose chips already counted for that type this combat
(the same wilds re-formed around a new chip) isn't new. It counts as played (so lengthening a run of 3 to 4
plays a run of 4). A meld's value: (its points + the type's extra points + 20 per Bonus) ×
(the type's mult + 5 per Mult) × 2 per Glass; then the board × Multiplier × the growing
power strings × Momentum.

## 7. Code layout

Like Baggage Battle: its own folder, never importing another game.

```
games/rummy-club/
├─ spec.md          this file
├─ index.js         mount(app, io, opts): /rummy/, the /rummy namespace
├─ shared/          UMD, used by server and client
│  ├─ chips.js      chips and melds: is this a valid set or run (with wilds, power strings, bosses)?
│  ├─ score.js      a meld's value and the board's score (with enhancements and power strings)
│  ├─ turn.js       validating a turn: the board before and after, what left your hand
│  └─ catalogue.js  power strings, enhancements, bosses, services, tags (names, icons, rules, prices)
├─ server/
│  ├─ room.js       players, turns, the deal, draws, the shared bag
│  ├─ run.js        antes, targets, bosses, coins, the shop
│  └─ rng.js        seeded RNG (its own copy)
├─ public/          index.html, client.js, style.css
└─ test/
```

The app's code registry, splash and isolation test cover it like the other games (game id
`rummy`, served at `/rummy/`). The splash's game picker gets **Rummy Club** with Co-op and
Solo.

## 8. Technical design

It's turn-based, so the netcode is much simpler than the action games, but the same
lessons apply.

- **Server-authoritative turns**: the server holds the bag, the hands, the board, the
  draws and the purse. Each player sees only their own hand (and their partner's when
  shown).
- **Shared rules**: `shared/chips.js`, `score.js` and `turn.js` are the one
  implementation of "is this meld valid", "what's it worth" and "is this turn legal",
  with every power string and boss rule. The client uses them to show valid and invalid
  melds as you arrange; the server uses them to accept or reject your turn, score the
  board at End turn and decide the win.
- **Your turn is local until you end it**: you drag chips around a local copy of the board
  and your hand. **End turn** sends the final arrangement, and the server validates it
  against the board it holds. A rejected turn snaps back with the reason. Your partner
  sees a live preview of your arrangement (throttled, view-only), so you can talk it
  through.
- **Nothing hidden leaves the server**: the bag's order is never sent (its contents can
  be, for the shop and Peek). Draws send the drawn chip only to the player who drew it.
  A seeded RNG per run makes deals reproducible in tests.
- **Built in from the start** (from Fire & Water's backlog): server-reserved room codes, a
  room cap, rate limits, a small `maxHttpBufferSize`, try/catch per room and handler, and
  a protocol version check.
- **Screen**: one dark rail around a felt board, split by hairlines. Top rail (one line):
  score, the ante card (tap: the ante panel), ⚙. Seat row: your partner (tag, chips face
  down; tap to see them on a line underneath) and the team's power strings on the right
  (solo: just the strings). The felt: the board, 👜 bottom left. Your side: your hand on a
  recessed rack, a hairline, the buttons. Gold marks what you tap, purple power strings;
  melds show green / red only while a board is being arranged.
- **Controls**: drag a meld (press on it and move) to reorder the board. Tap chips to select
  them, then tap where they go (a meld, + New meld, or your hand). On the board, tapping more
  chips of the same meld selects them too, so any number can move together. Double tap a chip
  on the board to send it back to your hand (only chips from your hand this turn; others say
  so). Sort your rack by colour or number. ⟲ Reset (by Pass, while you have changes on the board) puts this turn's
  arrangement back. Pass shows only with exactly one chip from your hand selected. End turn is
  dimmed while the board isn't a valid turn (tap it to see why). The 👜 bag is an icon at the
  bottom left of the board. Undo (⚙): the last move
  made (End turn, Pass, an action chip…) as long as it drew nothing (no draw, refill, free solo
  draw, Refresh, Scout or Recycle); the dice go back too. In co-op either player can undo the
  last move, whoever made it; an AI reply that drew nothing is undone along with it.

## 9. Milestones

1. ✅ **Rules core**: chips, melds, scoring and turn validation with tests (wilds,
   rearranging, undo-on-draw, score going up and down with edits).
2. ✅ **One combat, playable**: deal, alternate turns, draws, the score top left (updated at
   End turn), target win, out-of-draws loss, co-op and solo, plus the splash entry and
   join routing.
3. ✅ **The run**: antes, Small, Big and Boss combats with their targets, coins.
4. ✅ **The shop**: services, chip packs and enhancements, all at price 0.
5. ✅ **Power strings** (all 20): the rack and the first 10, then the rest.
6. **Bosses and tags**: 6 bosses built (The Miser, Purist, Long Way, Splitter, Tax,
   Leveller); The Fog, The Mirror and skip-for-a-tag still to do.
7. **Polish**: animations, sounds, dev tools (give coins, give a power string, skip a
   combat), and real prices.

## 10. Open questions

1. **Targets**: the targets in §4 (300 for the first combat: the 200 draft scaled ×1.5) are
   placeholders to tune once it's playable.
