# Baggage Battle: design spec (draft)

Status: milestones 0–3 are built (see §9), plus the 10-stage run with its difficulty
dials. The "Open questions" section at the end lists what's still undecided.

Decided so far:
- **Trolleys**: you take one from a bay. A bay refills `DELAY` seconds after its trolley is
  taken (5 s by default). Handing a trolley to a passenger gives the whole trolley away,
  and you can leave a trolley anywhere and pick it up again.
- **Bags**: passengers show what they want in **thought bubbles** (colour, pattern, count).
  Any bag that looks right will do.
- **Wrong bags**: they only cost time.
- **Heavy bags**: the co-op lift needs two trolleys. A solo player can push two at once.
- **Players**: co-op (two devices) or **solo**. One device doesn't drive two players.
- **Controls**: a 4-direction pad on the left of the screen and one **interact** button
  on the right.
- **App**: the splash gets an app name, and Fire & Water moves into `games/` too.

## 1. The game in one paragraph

You work the baggage hall of an airport as porters, alone or with a friend. Bags ride
round a conveyor belt across the middle of the screen, and passengers queue in rows along
the bottom, each with a **thought bubble** showing the bags they're waiting for: "2 green
cases", "1 red-and-grey striped case". Fetch a trolley from a bay at the top, load bags
that match off the belt and push them down to that passenger. They wheel the trolley
away, so you head back up for another, all before anyone loses patience. A run is 10
shifts in the same shape as Fire & Water's Challenge: 4 shifts, a boss, 4 shifts, a boss.
Between shifts you pick drops (trolley upgrades, team gadgets), and each shift is harder
than the last.

## 2. Screen layout

One fixed landscape screen, top-down view, on a tile grid of **32 × 15 tiles** (40 px per
tile, so 1280 × 600 logical px, about a landscape phone's shape). The canvas fills the
screen below the HUD; the hall is scaled to fit and centred, with the wall colour round
any spare edge. Each lane shows its front passenger and one person behind them.

```
 ┌────────────────────────────────────────────────────────────┐
 │  [🛒]      [🛒]                           [ ⟳ ]    [🛒]      │  trolley bays (top band)
 │                                                            │
 │      ╔══►══════►═══════╗          ╔═══►════╗               │
 │  CHUTE ▼               ▼          ▲        ▼               │  conveyor belt (middle):
 │      ║    ░░ walkway ░░ ║◄═══◄════╝        ║               │  a loop of some shape, with
 │      ╚══◄═══════◄══════╝                   ╚══◄═══ …       │  walkways to cross it
 │                                                            │
 │  (2🟩)      (1▦)      (1🟥 1🟦)     (3🟨)                    │  thought bubbles
 │   🧍🧍🧍     🧍🧍      🧍🧍🧍🧍       🧍🧍                      │  passenger queues (bottom):
 │   lane A    lane B    lane C      lane D                   │  the front of each queue waits
 └────────────────────────────────────────────────────────────┘
```

- **Trolley bays** (top band): each bay holds **one trolley**. Take it and the bay starts
  a refill timer (a ring round the empty bay); after `DELAY` seconds (5 s by default) a
  new trolley rolls in. With few bays and a long delay, which bay you head for matters.
- **The belt** (middle band): a closed loop of belt tiles in a shape that changes per
  shift: oval, U, S, double loop, belts with junctions. Bags come out of a **chute** onto
  the belt and ride round at belt speed until someone takes them. Porters and trolleys
  can't cross belt tiles, only **walkways** (gaps), so the shape of the belt is the maze
  you route through between the bays and the queues.
- **Off screen**: with the follow camera, a passenger you can't see still shows their
  thought bubble at the edge of the screen (the bottom, mostly), on the straight line from
  the middle of the screen to them, with its tail pointing their way and a patience bar.
- **Passenger queues** (bottom band): 2–6 lanes. A lane spot the shift doesn't use is
  hidden and is plain floor; a passenger only blocks their spot while standing in it. Only the passenger at the front of a
  lane can be served, and only they show a full thought bubble. When served (or when they
  give up) the queue shuffles forward and someone new may join at the back.

## 3. Thought bubbles: how you know who wants what

Bags aren't tagged to one person. Every bag has a **look**, and a passenger's thought
bubble lists the looks they want and how many of each. Any bag with the right look will
do, so two passengers can both be waiting for green cases and either green case serves
either of them.

**A bag's look** is a colour, optionally with a pattern in a second colour:

| Look | In the bubble | Example |
|---|---|---|
| Plain colour | a filled square | 🟩 green |
| Pattern | a square drawn with the pattern | red × grey (red crosses on grey), blue stripes on white, yellow checks on black |

**The bubble** shows one entry per look, each with a count: `2 🟩` means two green cases;
`1 🟥 + 1 🟦` means one red and one blue; `1 [red×grey]` means one red-and-grey patterned
case. A passenger wants **1–3 bags** in total.

- **What's in play**: early shifts use 3–4 plain colours. Later shifts add patterns and
  look-alikes (red × grey next to grey × red, stripes next to checks), so you have to
  look properly.
- **Matching the belt**: each passenger's wants are drawn from bags already on the belt
  or about to come out of the chute, so every order can be filled. More bags come out
  than are needed, as decoys.
- **Bag shapes**: from shift 6 a bubble entry can show a shape (backpack, long golf bag)
  as well as the look, and only that shape counts.
- **Colour-blind friendly**: the palette avoids the usual confusable pairs, and a
  setting adds a letter (G, R, B…) to every square and bag.
- **Feedback**: once the right bags are on your trolley, each entry in that passenger's
  bubble ticks off (dimmed) when your trolley is near them, so you can see what's still
  missing. Only you see your own ticks.

## 4. Core loop and controls

**Phone** (landscape): a **4-direction pad on the left** (up, down, left, right) and one
big **interact** button on the right. When you have active items, a smaller ✦ button
sits above interact (tap: use; swipe: switch, like Fire & Water).
**Keyboard**: arrows or WASD to move (the last direction pressed wins, so movement stays
4-way), Space to interact, E to use the active item, Z / C to switch it.

**Interact** reaches all four sides of you (and your trolley), front first, so a bag or
passenger beside you counts. **Holding** interact for 2 s drops the top bag off your
trolley (it's left for lost-and-found; keep holding for the next), with a ring that fills
as you hold. Otherwise it does the obvious thing for where you are, in this order:

| You are… | Interact |
|---|---|
| on foot, next to a bay with a trolley or a parked trolley | take the trolley |
| pushing a trolley, facing the front passenger of a lane | hand the trolley over |
| pushing a trolley, next to the belt with a bag in reach | load the bag nearest the trolley's front |
| pushing a trolley, next to the belt with nothing in reach | put the top bag back on the belt |
| pushing a trolley anywhere else | leave the trolley here |
| solo, pushing one trolley, next to a parked or bay trolley | hook it on (push two side by side) |

- **Moving**: on foot you walk quickly. Pushing a trolley is slower, with a little
  momentum (quick to start, slow to turn when loaded). Movement is 4-way, along the grid
  directions, but continuous, not tile-to-tile. On foot you can't carry bags. Two porters
  (or trolleys) can overlap a little and are gently pushed apart: there are no hard
  collisions between them (see §7, lesson 6).
- **Leaving trolleys**: you can leave a trolley anywhere, with or without bags, and anyone
  can pick it up again. That's handy for staging a half-filled order, or for handing a
  trolley to your partner. A parked trolley is solid: walk round it. An **empty** trolley
  left alone for 15 s is wheeled away by staff (it disappears), so the hall doesn't
  silt up. A loaded one stays.
- **Capacity**: a trolley holds 3 slots to start.
- **Hand over**: the passenger accepts the trolley only when it carries **exactly what
  their bubble shows**: every bag, the right looks and counts, nothing extra. Then they
  wheel it away, the trolley's gone, and you're on foot again. Anything else is refused
  with a short shake of the head and costs nothing but time.
- **Patience**: each front passenger has a patience ring that drains. When it runs out
  they storm off and the team **loses a heart**. Passengers further back in a queue don't
  drain until they reach the front.
- **Shift goal**: serve the shift's quota of passengers (e.g. 8) before the shift clock
  ends. Meet the quota and the shift is cleared. If the clock runs out first, you lose a
  heart and the shift restarts. Run out of hearts and the run is over.
- **Lost bags**: a bag that goes round the belt 3 times drops into lost-and-found and is
  gone (orders never depend on it alone: a replacement comes out of the chute).

### Solo

Solo is the same game for one porter:
- quotas and the number of lanes are scaled down (about 60%), and patience is longer;
- you can push **two trolleys at once**, side by side: interact next to a second trolley
  while pushing one hooks it on. The pair is slower and turns wide, and holds both
  trolleys' slots;
- **heavy bags** need the pair: load one with both trolleys hooked;
- handing over gives the passenger the trolley holding their order. If that's the pair,
  they take both.

### Bag types (added as difficulty rises)

| Bag | Behaviour |
|---|---|
| Suitcase | Plain |
| Backpack | Small: takes half a slot |
| Golf bag / skis | Long: takes 2 slots |
| Fragile ⚠ | Breaks (lose a heart) if your trolley hits a wall or a hazard hard while carrying it |
| Heavy 🏋 | Needs two trolleys side by side at the belt. Co-op: both porters press interact within ½ s. Solo: your hooked pair. It goes onto one trolley, which then moves at half speed |
| Pet carrier 🐾 | Its passenger has short patience |
| Mystery 🎁 | Gift-wrapped, so its look is hidden. Any passenger accepts it as an extra on top of their order, and it gives a drop at the end of the shift |

## 5. A run

```
Shift 1  Shift 2  Shift 3  Shift 4  BOSS 1  Shift 6  Shift 7  Shift 8  Shift 9  BOSS 2
```

- **Hearts**: shared by the team, start at 5, like Fire & Water's Challenge.
- **Shift 1** is gentle: an oval belt, 2 lanes, 3 plain colours, one bag each.
- **Shifts 2–4** and **6–9** are drawn from belt layouts tagged by tier, with rising
  difficulty dials (see the table below).
- **Between shifts** comes the **drop screen**, the equivalent of the map: each player picks
  1 of 2 personal drops, and the team picks 1 of 2 team drops after a boss or a delivered
  Mystery bag. Rarity works like Challenge: common normally, uncommon with a chance raised
  by on-time deliveries, rare after a boss.

### Difficulty dials per stage

| Dial | Shift 1 | Shifts 2–4 | Shifts 6–9 |
|---|---|---|---|
| Belt speed (tiles/s) | 1.0 | 1.2 → 1.6 | 1.8 → 2.4 |
| Lanes | 2 | 3–4 | 4–6 |
| Bags per passenger | 1 | 1–2 | 1–3 |
| Looks | 3 plain colours | 4–5 colours, + simple patterns | + look-alike patterns, bag shapes |
| Quota (passengers) | 6 | 7–10 | 10–14 |
| Bays / refill `DELAY` (s) | 3 / 5 | 3 / 5 → 7 | 2–3 / 7 → 10 |
| Patience (s) | 40 | 35 → 28 | 26 → 20 |
| Bag types | suitcase | + backpack, long, fragile | + heavy, pet, mystery |
| Belt shapes | oval | U, S, double loop | junctions, reversing belts |
| Hazards | – | cleaner robot | + wet floor, rogue trolley, pigeons |

### Hazards (the "enemies")

- **Cleaner robot**: a roomba on a fixed patrol. Bumping into it stuns you for 1 s.
- **Wet floor**: tiles where porters and trolleys slide and can't steer.
- **Rogue trolley**: an unattended trolley that rolls down a slope lane and knocks bags
  off trolleys it hits.
- **Pigeon**: lands on a bag on the belt and hides it, so you can't see its look until
  you shoo it (walk at it).
- **Belt jam**: a belt segment stops for a few seconds and bags pile up behind it.

### Bosses

- **Boss 1, Rush Hour**: one huge flight lands. The belt speeds up in waves, every lane is
  full and a **VIP lane** (gold bubble) has very short patience. Clear the quota while the
  belt goes through 3 speed surges.
- **Boss 2, The Baggage Gremlin**: a creature that lives in the chute. It throws bags off
  the belt across the hall, repaints bags (a repainted bag drips paint for a few seconds)
  and sometimes rides the belt. Ram it with a trolley 3 times (it's stunned between rams)
  while keeping passengers happy.

### Drops

Modelled on Fire & Water's Challenge bonuses. After every cleared shift each porter picks
1 of 2 **personal** drops: common, or uncommon with a chance equal to the share of the
clock left when you cleared it. After a boss they're **rare**, and the team also votes
on 1 of 2 **team** drops (a split vote is a coin toss). Repeatable drops stay on offer and
stack; others are offered once.

**Actives** fire on interact when you're on foot with nothing else to interact with (a
bay, a parked trolley, a passenger…), so normal interacts always come first. The equipped
active shows on the interact button; tap another in the items bar (keys Z / C) to equip
it. Team actives can be equipped by either of you and are used up for both. Actives
recharge every shift. In dev mode, ⚙ → "Debug: give a drop" gives any of them.

| Drop | Scope | Rarity | Kind | Effect |
|---|---|---|---|---|
| 🛞 Turbo Wheels | personal | common | passive | You push trolleys 15% faster. Stacks. |
| 👟 Running Shoes | personal | common | passive | You walk 20% faster. Stacks. |
| 🦾 Grabber Arm | personal | common | passive | You can load bags from half a tile further away. Stacks. |
| 🛒 Bigger Trolley | personal | common | passive | Trolleys you push hold one more bag. Stacks. |
| ↩ Recall | personal | common | active (once per shift) | Back to your starting spot by the bays. Once per shift. |
| 💨 Dash | personal | common | active (every 1.5 s) | A burst forward, about 3 tiles. Every 1.5 seconds. |
| ⚡ Sprint | personal | uncommon | active (every 8 s) | 60% faster for 3 seconds, walking or pushing. Every 8 seconds. |
| 📣 Trolley Call | personal | uncommon | active (once per shift) | An empty trolley rolls up right in front of you. Once per shift. |
| 📍 Beacon | personal | uncommon | active (once per shift) | Teleport to your partner. Once per shift. Co-op only. |
| 😊 Charm | personal | uncommon | passive | Front passengers within 2 tiles of you lose patience half as fast. |
| 🦅 Eagle Eye | personal | uncommon | passive | Bags on the belt that a front passenger is waiting for glow (for you). |
| 🎯 Steady Wheels | personal | uncommon | passive | Trolleys start, stop and turn 50% quicker for you. |
| 🔗 Twin Hitch | personal | rare | passive | Hook a second trolley on and push two at once, like in solo. Co-op only. |
| 🙌 Long Arms | personal | rare | passive | Load bags and hand trolleys over from twice as far away. |
| 🔥 Afterburner | personal | rare | passive | Your actives with a cooldown recharge twice as fast. |
| ⏸ Belt Brake | team | rare | active (once per shift) | The belt stops for 5 seconds. Once per shift, for the team. |
| ☕ Coffee Round | team | rare | active (once per shift) | Every front passenger's patience is refilled. Once per shift, for the team. |
| 📶 Free Wi-Fi | team | rare | passive | Passengers are 25% more patient. |
| 🧑‍✈️ Extra Staff | team | rare | instant | One more heart, and hearts refilled. |
| 🤠 Trolley Wrangler | team | rare | passive | Bays refill twice as fast. |
| 🐢 Slow Belt | team | rare | passive | The belt runs 15% slower. Stacks. |
| 😮‍💨 Catch Your Breath | team | rare | passive | One heart back after every shift. |

## 6. Code layout and separation between the games

The rule: **neither game imports the other's code.** They share only the web server
process, the splash menu and the room-code registry. That way a change to Fire & Water
gameplay (physics, levels, Challenge) can't break Baggage Battle, and the other way round.

Fire & Water moves into `games/` as well (milestone 0), so both games sit side by side
and the root holds only the app: the server, the splash and the code registry.

```
<repo>/                         (the repo keeps its name for now)
├─ server.js                    the app: splash, code registry, mounts each game
├─ public/                      the splash: app name, Host / Join, game picker
├─ test/app.test.js             splash routing, code registry, isolation guard
├─ package.json  render.yaml  run.sh
└─ games/
   ├─ fire-and-water/           everything Fire & Water: src/ shared/ levels/ public/ test/ tools/
   │  └─ index.js               mount(app, io, opts), its loop and socket handlers (from today's server.js)
   └─ baggage-battle/
      ├─ spec.md                this file
      ├─ index.js               mount(app, io, opts): routes, socket namespace, loop
      ├─ server/
      │  ├─ room.js             room lifecycle: create, join, leave, roles, inputs, step, snapshot
      │  ├─ run.js              the roguelike run: stages, hearts, drops, difficulty, bosses
      │  ├─ orders.js           thought bubbles: drawing passengers' wants from the belt's bags
      │  ├─ hazards.js          cleaner, pigeon, rogue trolley, gremlin
      │  └─ rng.js              seeded RNG (its own copy, not Fire & Water's)
      ├─ shared/                UMD modules used by the server and, for prediction, the client
      │  ├─ sim.js              porter and trolley movement, collisions, the interact rules
      │  ├─ belt.js             parse a belt layout into a path; where each bag is at time t
      │  ├─ looks.js            bag looks (colours, patterns) and matching an order
      │  └─ drops.js            the drop catalogue (names, icons, rules)
      ├─ data/
      │  └─ belts/*.json        belt layouts (format below), tagged by tier
      ├─ public/                served at /baggage/
      │  ├─ index.html  client.js  style.css
      │  └─ assets/             sprites and sounds, when there are any (vector-drawn at first)
      ├─ tools/
      │  └─ beltcheck.js        validates layouts: loop closed, walkways, bays and lanes reachable
      └─ test/*.test.js         picked up by `npm test` (node --test finds them)
```

- **The isolation guard** (`test/app.test.js`) fails if any file under one game requires
  anything under the other, or anything at the root except what `mount` is given. This
  makes the separation enforced, not just a convention.
- **Duplication is deliberate**: small helpers such as the seeded RNG and the
  socket/controller plumbing are copied, not shared. If a third game needs the same
  plumbing, that's the time to pull a `common/` folder of non-gameplay infrastructure out.

### Moving Fire & Water (milestone 0)

- A pure move (`git mv`) plus path fixes, in a commit of its own, with no gameplay
  changes. The full test suite must pass before and after, unchanged apart from paths.
- Today's `server.js` Fire & Water logic moves into `games/fire-and-water/index.js` as
  `mount(app, io, opts)`. The root `server.js` keeps only the app.
- Fire & Water is served at `/fire-and-water/`. Old links (`/?room=CODE`) redirect to
  the right game, so links already shared keep working.
- `render.yaml` still runs `node server.js` from the root, so the Render deploy doesn't
  change. `run.sh` and `npm test` keep working from the root.

### How the app ties the games together

1. **`server.js`**: serves the splash and calls each game's `mount(app, io, { dev, codes })`.
2. **One code registry**: a `codes` map (`code → 'fire-and-water' | 'baggage'`) that every
   game uses when creating a room, so codes never collide, and a `GET /api/room/:code`
   endpoint returning which game a code belongs to.
3. **The splash**: the app name, then Host or Join. Host → pick a game → that game's own
   options (Fire & Water: Campaign or Challenge; Baggage Battle: Co-op or Solo).
   **Join** asks `/api/room/:code` and goes to the right game's page, so friends never
   need to know which game it is.
4. **Networking**: each game has its own socket.io namespace (`/fire-and-water`,
   `/baggage`), so messages, rooms and events never mix.
5. **Loops**: each game runs its own 60 Hz loop inside `mount`, stepping only its rooms.

## 7. Technical design: simulation, prediction and netcode

The server is authoritative. It steps every room at a fixed **60 Hz** and sends
snapshots at **30 Hz**. The client predicts what it safely can, so your own trolley
responds instantly even at 150 ms ping, and draws everything else from snapshots.
This is the model Fire & Water settled on after some trial and error. The lessons
below are what this design takes from it.

### Lessons from Fire & Water

1. **One input per tick, one step per input.** Fire & Water's client sends one input per
   60 Hz tick (`{ seq, dir, jump }`), and the server applies exactly one physics step per
   input, in order, then reports the last `seq` it applied (`ack`). That contract is what
   makes prediction exact: the client restarts from the server's state and replays
   un-acked inputs, and lands where the server will. Baggage Battle keeps the same
   contract: `{ s, d, act, use }` per tick, where `d` is the direction held (none, up,
   down, left, right), `act` means interact was pressed this tick and `use` the item button.
2. **Wait for a late input; never guess.** When an input is late the server holds that
   porter still (up to 0.5 s) instead of repeating the last input. Repeating a "forward"
   is how a lag spike drives you into a wall or drops a fragile bag. A backlog is caught
   up two inputs per tick. A stalled player is stopped, not steered.
3. **Discrete actions ride in the input stream.** Jump is a flag on the tick's input, not
   a separate message, so it happens on exactly the step the player pressed it, on both
   sides. Interact and item use work the same way here: as flags on that tick's input,
   never as separate socket events that can overtake or lag behind movement. What
   interact does (take, load, hand over, leave…) is decided by the same shared function
   on both sides, from the state on that step.
4. **Shared code is the only code.** Prediction only works if the client runs literally
   the same function as the server, so `shared/sim.js` (UMD) is the one implementation of
   movement, the interact rules and reach checks, `belt.js` of belt positions and
   `looks.js` of order matching. A rule that's only in server code
   can't be predicted, and that's a decision to make on purpose, not by accident.
5. **Predict what follows fixed rules; smooth what depends on others or chance.** Fire &
   Water predicts fixed-rule enemies (patrols, sentries, shots) alongside your character,
   so what touches you on screen is what touches you on the server. Things that react to
   players or roll dice (chargers, burrowers, who got hit) stay server-only and are drawn
   about 100 ms in the past, blended between snapshots. The same split here:
   - **Predicted**: you and your trolley (or solo pair); belt bags (a pure function of
     time); bay refill and patience rings (clocks); fixed-rule hazards such as the
     cleaner robot's patrol and wet floor.
   - **Server-only, interpolated**: your partner; reactive hazards (pigeons picking a
     bag, the Gremlin); everything random (which bag the chute sends, new passengers and
     their thought bubbles).
6. **Don't collide hard with something you're interpolating.** You see your partner
   ~100 ms in the past, so a hard collision against them is judged against a position
   that's wrong. That causes snapping on one side and unfair blocking on the other.
   Fire & Water ended up letting players pass through each other. Here porters and
   their trolleys get a soft push-apart on the server only, so prediction ignores the
   partner and the push eases in as a small correction. Nothing important (fragile
   breaks, stuns) hangs on contact with your partner. Parked trolleys are different:
   they don't move on their own, so they're solid and predicted exactly.
7. **Interacts are predicted; contested ones correct themselves.** The interact rules
   live in `shared/actions.js`. The client rebuilds its world (bays, parked trolleys, belt
   bags, passengers) from every snapshot and replays its un-acked inputs through the same
   function, interacts included, so taking, loading, leaving and handing over show the
   moment you press. If the server decided differently (both reached for the last trolley
   in a bay and your partner's press arrived first), the next replay comes out different
   and the picture corrects. The one thing the client can't know is the next passenger's
   order (it's random), so after a handover that bubble stays empty until the server
   says. The heavy-bag lift (both pressing within ½ s) will be decided by the server alone.
8. **Stamp snapshots with the server's step count.** Each snapshot carries `st`, the
   server step number. The client places snapshots on a server clock (the least-delayed
   arrival over the last 3 s, eased) rather than by arrival time, so the other trolley
   moves evenly even when the network delivers snapshots in bursts. Fire & Water added
   this late, after the partner was visibly stuttering on mobile networks.
9. **Ease small corrections, snap big ones.** After reconciling, any gap between where
   you were drawn and where the replay put you is kept as a visual offset that decays
   over a few frames, unless it's larger than 2 tiles (a respawn or teleport), which
   snaps. The same applies to predicted hazards.
10. **Version skew happens during deploys.** A client from the old build talking to the
    new server (or the reverse) once made the partner vanish (snapshots without `st`
    gave NaN positions). Here `join` carries a protocol version, a mismatch shows "new
    version, tap to reload", and every snapshot field the client reads has a fallback.
11. **A hidden tab stops ticking.** Browsers pause timers in background tabs. When
    `visibilitychange` hides the page, the client sends a final "stop" input and drops
    its pending inputs, so the server doesn't wait for or replay stale ones.
12. **Copy snapshots defensively.** Fire & Water hit older Safari lacking newer APIs, so
    deep copies use a JSON round-trip rather than `structuredClone`.
13. **Rooms wait to start.** A shift's clock and hazards start when someone first moves,
    so joining, loading and reading the layout cost nothing.
14. **Harden from day one** (Fire & Water's security backlog, built in rather than added
    later):
    - server-generated room codes (`crypto.randomInt`, 6+ characters), and join only
      works for rooms that exist;
    - a cap on total rooms, plus per-IP and per-socket rate limits;
    - socket.io `maxHttpBufferSize` set to a few KB;
    - a `try/catch` around each room's step, snapshot and events and around every socket
      handler, so one bad room or message resets that room, not the process.
15. **Test the contract, not just the rules.** Fire & Water's `netcode.test.js` checks
    that prediction matches the server exactly under jittered and bursty delivery. The
    equivalent here drives the server and a simulated client with the same inputs
    through a delay/jitter model, then asserts that they agree on the trolley, the held
    bags and belt positions after every reconcile.

### What goes where

| Thing | Where it's simulated | What the snapshot carries | How the client draws it |
|---|---|---|---|
| You (on foot or pushing a trolley, or a solo pair) | server + client (`sim.js`) | position, velocity, trolley(s) and their bags, `ack` | predicted, replaying un-acked inputs |
| Trolley bays | server | has a trolley, or the step it refills at | refill ring drawn from that step and the server clock |
| Parked trolleys | server + client | id, position, bags, step it's wheeled away at (if empty) | drawn as sent; solid in prediction |
| Your partner | server | position, velocity, trolley and its bags | interpolated ~100 ms back by `st` |
| Belt bags | server + client (`belt.js`) | bag list `{ id, look, shape, type, enteredAt, offset }` plus speed segments | a pure function of server time: exact, no positions sent |
| Bag in flight (load, put back, thrown) | server | from, to, start step | animated client-side from the start step |
| Passengers and queues | server | lanes, each front passenger's wants (looks, shapes, counts), patience deadline (a server step) | thought bubbles and patience rings drawn from that and the server clock |
| Fixed-rule hazards | server + client | state at `st` | predicted alongside your trolley |
| Reactive hazards, bosses | server | state | interpolated by `st` |
| Run: hearts, quota, clock, drops | server | values | as sent; events for banners and sounds |

- **Bags on the belt** have no per-bag physics. `belt.js` turns the layout into a looped
  path. A bag's distance along it is `speed × (now − enteredAt) + offset`, modulo the loop
  length. Jams and speed surges are stored as time segments, so this stays an exact
  function of time that the client computes for itself. Snapshots only send the bag list
  when it changes.
- **Determinism**: a seeded RNG per run drives layouts, bag looks and order, passengers'
  wants and drops, so a seed reproduces a run, which tests rely on. Only the server rolls
  dice.
- **Orders are always fillable**: `orders.js` draws a new front passenger's wants from
  bags on the belt or queued in the chute that no other front passenger is counting on,
  and tops the chute up if needed. A test checks this holds over whole runs.
- **Rendering**: canvas, vector shapes first (trolleys, bags, passengers drawn in code), so
  there's no asset pipeline to begin with. Sprites in `public/assets/` can replace them later.

### Belt layout format (`data/belts/*.json`)

```json
{
  "id": "s-bend",
  "name": "S-Bend",
  "tier": 2,
  "rows": [
    "################################",
    "#..BB....BB...........BB....BB.#",
    "#..............................#",
    "#...C>>>>>>>>>v.......>>>>v....#",
    "#...^.........v.......^...v....#",
    "#...^...==....>>>>>>>>^...v....#",
    "#...^<<<<<<<<<<<<<<<<<<<<<<....#",
    "#..............................#",
    "#..PPPP....PPPP....PPPP....PPPP#",
    "################################"
  ]
}
```

- **Belt**: `> < ^ v` are belt tiles (the arrow is the direction of travel) and `C` is the
  chute where bags enter.
- **Hall**: `=` is a walkway across the belt, `#` is a wall or pillar, `B` is a trolley bay
  (one trolley each), and `P` is a passenger lane's front spot (the person behind stands on the `_` row below).

`beltcheck.js` verifies that the arrows form one closed loop from the chute, that every
bay can reach every lane, and that every belt tile can be reached by a trolley from some
side.

## 8. Tests

- **`sim`**: walking and pushing (4-way, momentum, capacity); walls and parked trolleys;
  the interact rules in priority order; leaving and retaking trolleys; the solo pair and
  the heavy lift.
- **`looks` and `orders`**: matching an order exactly (counts, look-alike patterns,
  shapes, the mystery extra); every order fillable from the belt across whole runs.
- **`belt`**: parsing, loop length, position at time t (including jams and surges), laps
  before lost-and-found.
- **`run`**: stage order, quota and clock, hearts, drop offers by rarity, both bosses.
- **Layouts**: `beltcheck` passes on every layout in `data/belts`.
- **Isolation**: the guard tests above.
- **Room**: join and leave, co-op and solo, a reconnect keeping the room.
- **App**: the splash and old `/?room=` links route to the right game; codes never collide.
- **Netcode**: prediction matches the server exactly under jittered and bursty delivery;
  late inputs make the server wait, not guess; a contested grab resolves to one player
  and the other's prediction corrects; a client with the wrong protocol version is told
  to reload.

## 9. Milestones

0. ✅ **Move Fire & Water into `games/`**: the pure move described in §6, the app splash
   with its name, code registry and join routing, and the isolation guard. All Fire &
   Water tests pass unchanged.
1. ✅ **Scaffold**: the Baggage Battle folder, `mount`, `/baggage/` page, `/baggage`
   namespace, Co-op / Solo in the menu, and the hardening from lesson 14. Ends with an
   empty hall you can join from two devices.
2. ✅ **Netcode feel**: porters and trolleys moving with the 4-way pad and interact, with
   prediction, reconciliation, interpolation and the `st` clock, plus the netcode tests,
   before any game rules. Fire & Water did this as its own milestone because controls
   over a network make or break the game.
3. ✅ **One shift, playable**: bays and refills, one belt layout, chute, bags and looks,
   passengers with thought bubbles, loading and hand-over, leaving trolleys, patience,
   quota and clock, in co-op and solo.
4. **The run**: 10 stages, hearts, difficulty dials (✅ built, bosses play as hard
   shifts for now), 6–8 belt layouts (3 so far), drop screen with the first drops (✅ built: 22 drops).
5. **Variety**: bag types, hazards, more drops.
6. **Bosses**: Rush Hour, then The Baggage Gremlin.
7. **Polish**: sounds, sprites, phone controls tuning, dev tools (go to stage, reroll,
   invincible, like Fire & Water's).

## 10. Open questions

1. **App name**: what's the app called on the splash (above Host / Join)?
2. **Carrying by hand**: I've assumed a porter on foot can't carry bags at all; a trolley
   is always needed. OK?
3. **Two trolleys in co-op**: only solo players can hook two trolleys together. Should a
   co-op player be able to as well?
4. **Look palette**: are 6 colours (red, blue, green, yellow, purple, grey) and 3
   patterns (stripes, checks, crosses) about right, or do you have specific looks in mind?
