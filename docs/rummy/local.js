(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // games/rummy-club/shared/chips.js
  var require_chips = __commonJS({
    "games/rummy-club/shared/chips.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory();
        else root.RCChips = factory();
      })(typeof self !== "undefined" ? self : exports, function() {
        const COLORS = ["r", "b", "y", "k"];
        const COLOR_NAME = { r: "red", b: "blue", y: "yellow", k: "black" };
        const TYPES = ["run3", "run4", "run5", "set3", "set4", "flush", "bigflush"];
        const TYPE_NAME = { run3: "Runs of 3", run4: "Runs of 4", run5: "Runs of 5+", set3: "Sets of 3", set4: "Sets of 4", flush: "Flushes (3\u20134)", bigflush: "Big flushes (5\u20136)" };
        const RUNS = ["run3", "run4", "run5"], SETS = ["set3", "set4"];
        const meldType = (kind, len) => kind === "run" ? len >= 5 ? "run5" : `run${len}` : kind === "set" ? `set${len}` : len >= 5 ? "bigflush" : "flush";
        const LEVEL = { chips: 20, mult: 1 };
        const EFFECTS = {
          pogo: { types: ["run3"], cx: 0.2 },
          escalator: { types: ["run4"], cx: 0.2 },
          express: { types: ["run5"], cx: 0.5 },
          triad: { types: ["set3"], chips: 20, cgrow: 10 },
          quartet: { types: ["set4"], chips: 20, cgrow: 10 },
          ripple: { types: ["flush"], chips: 20, cgrow: 10 },
          deluge: { types: ["bigflush"], chips: 20, cgrow: 100 },
          shorthop: { types: ["run3"], mult: 5 },
          threekind: { types: ["set3"], mult: 5 },
          flushfund: { types: ["flush"], mult: 5 },
          hopscotch: { types: ["run3"], x: 0.1 },
          staircase: { types: ["run4"], x: 0.1 },
          marathon: { types: ["run5"], x: 0.1 },
          triplets: { types: ["set3"], x: 0.1 },
          quads: { types: ["set4"], x: 0.1 },
          tidepool: { types: ["flush"], x: 0.2 },
          tsunami: { types: ["bigflush"], x: 0.5 },
          tenner: { types: TYPES, chips: 10 },
          runchips: { types: RUNS, chips: 20 },
          setchips: { types: SETS, chips: 20 },
          runner: { types: RUNS, chips: 1, grow: 5 },
          collector: { types: SETS, chips: 1, grow: 5 }
        };
        const allChips = (t) => t.board.flat();
        const COND = {
          twoup: () => 2,
          packedhouse: (t) => t.board.length >= 6 ? 5 : 0,
          quiettable: (t) => t.board.length < 4 ? 5 : 0,
          roomtospare: (t) => t.freeSlot ? 5 : 0,
          natural: (t) => allChips(t).some((c) => c.wild) ? 0 : 5,
          // (bricks and action chips don't count against it; wilds do)
          blackhand: (t) => t.hand.every((c) => c.brick || c.action || c.c === "k" && !c.wild) ? 10 : 0,
          lightload: (t) => t.hand.length < 5 ? 10 : 0,
          stockpile: (t) => 2 + 2 * Math.floor(allChips(t).length / 10),
          lonewolf: (t) => t.board.length <= 2 ? 10 : 0,
          pennies: (t) => 2 * allChips(t).filter((c) => !c.wild && c.n === 1).length,
          heavypockets: (t) => t.hand.reduce((a, c) => a + chipValue(c), 0) >= 30 ? 5 : 0
        };
        const COND_CHIPS = {
          moneytalks: (t) => Math.max(0, t.coins || 0)
        };
        const round2 = (x) => Math.round(x * 100) / 100;
        const playedSince = (id, prog) => EFFECTS[id].types.reduce((a, t) => a + ((prog.counts || {})[t] || 0), 0) - ((prog.at || {})[id] || 0);
        function powerValue(id, prog = {}) {
          const e = EFFECTS[id];
          if (!e) return null;
          const run = Math.max(0, playedSince(id, prog));
          const now = e.types.reduce((a, t) => a + ((prog.combatCounts || {})[t] || 0), 0);
          if (e.x) return { x: round2(1 + e.x * run), grows: true };
          if (e.cx) return { x: round2(1 + e.cx * now), grows: true, combat: true };
          if (e.grow) return { chips: e.chips + e.grow * run, mult: 0, grows: true };
          if (e.cgrow) return { chips: e.chips + e.cgrow * now, mult: 0, grows: true, combat: true };
          return { chips: e.chips || 0, mult: e.mult || 0 };
        }
        function rulesFor(rack = [], bossId = null, prog = {}, table = null) {
          const has = (id) => rack.includes(id);
          const boss = has("dealerserror") ? null : bossId;
          const addChips = {}, addMult = {};
          for (const t of TYPES) {
            const lv = (prog.levels || {})[t] || 0;
            addChips[t] = lv * LEVEL.chips;
            addMult[t] = lv * LEVEL.mult;
          }
          let boardX = 1;
          const xs = [];
          for (const id of rack) {
            const v = powerValue(id, prog);
            if (!v) continue;
            if (v.x !== void 0) {
              boardX *= v.x;
              xs.push({ id, x: v.x });
              continue;
            }
            for (const t of EFFECTS[id].types) {
              addMult[t] += v.mult;
              addChips[t] += v.chips;
            }
          }
          const tbl = { board: [], hand: [], freeSlot: false, coins: 0, ...table || {} };
          const cond = rack.filter((id) => COND[id] || COND_CHIPS[id]).map((id) => COND[id] ? { id, mult: COND[id](tbl), chips: 0 } : { id, mult: 0, chips: COND_CHIPS[id](tbl) });
          for (const { mult, chips } of cond) for (const t of TYPES) {
            addMult[t] += mult;
            addChips[t] += chips;
          }
          boardX = Math.round(boardX * 1e4) / 1e4;
          return {
            addChips,
            addMult,
            boardX,
            xs,
            cond,
            levels: { ...prog.levels || {} },
            lucky7: has("lucky7"),
            wrap: has("wraparound"),
            colorBlind: has("colorblind"),
            longArm: has("longarm"),
            highRoller: has("highroller"),
            rainbow: has("rainbow"),
            multiplier: has("multiplier"),
            crowd: has("crowd"),
            runX2: { r: has("redhot"), b: has("bluemoon"), y: has("yellowbelly"), k: has("blacktie") },
            minRun: boss === "longway" ? 4 : 3,
            noSets: boss === "splitter",
            purist: boss === "purist",
            // The Grindstone: every meld type's mult and bonus points are halved
            halveBase: boss === "grindstone",
            // the colour bosses: that colour's chips are worth 0 points
            zeroColour: { stopsign: "r", coldshoulder: "b", coward: "y", blackout: "k" }[boss] || null
          };
        }
        const isWild = (ch, rules) => ch.wild || rules.lucky7 && ch.n === 7;
        const anyColour = (ch) => ch.enh === "glass" || ch.enh === "plastic";
        const chipValue = (ch, rules) => rules && rules.zeroColour && !ch.wild && ch.c === rules.zeroColour ? 0 : (ch.brick ? 0 : ch.wild ? 1 : ch.n) + (ch.plus || 0);
        function asSet(chips, rules) {
          if (rules.noSets) return { ok: false, reason: "No sets against The Splitter" };
          if (chips.length < 3 || chips.length > 4) return { ok: false, reason: "A set is 3 or 4 chips" };
          const nat = chips.filter((c) => !isWild(c, rules));
          const n = nat.length ? nat[0].n : null;
          if (nat.some((c) => c.n !== n)) return { ok: false, reason: "A set is one number" };
          const cols = nat.filter((c) => !anyColour(c)).map((c) => c.c);
          const dupes = cols.length - new Set(cols).size;
          if (dupes > (rules.colorBlind ? 1 : 0)) return { ok: false, reason: "A set needs different colours" };
          const num = n || 13;
          return { ok: true, display: chips.map((c) => ({ chip: c, n: isWild(c, rules) ? num : c.n, c: c.wild ? null : c.c })), n: num };
        }
        function asFlush(chips, rules) {
          if (chips.length < 3 || chips.length > 6) return { ok: false, reason: "A flush is 3 to 6 chips" };
          const nat = chips.filter((c) => !isWild(c, rules));
          const n = nat.length ? nat[0].n : null;
          if (nat.some((c) => c.n !== n)) return { ok: false, reason: "A flush is one number" };
          const cols = [...new Set(nat.filter((c) => !anyColour(c)).map((c) => c.c))];
          if (cols.length > 1) return { ok: false, reason: "A flush is one colour" };
          const num = n || 13;
          return { ok: true, display: chips.map((c) => ({ chip: c, n: isWild(c, rules) ? num : c.n, c: cols[0] || null })), colour: cols[0] || null };
        }
        function asRun(chips, rules) {
          const len = chips.length;
          if (len < rules.minRun) return { ok: false, reason: `A run is ${rules.minRun} or more` };
          if (len > 13) return { ok: false, reason: "A run is at most 13" };
          const nat = chips.filter((c) => !isWild(c, rules));
          const cols = [...new Set(nat.filter((c) => !anyColour(c)).map((c) => c.c))];
          if (cols.length > 1) return { ok: false, reason: "A run is one colour" };
          const nums = nat.map((c) => c.n);
          if (new Set(nums).size !== nums.length) return { ok: false, reason: "A run can't repeat a number" };
          let start = null;
          for (let s = 1; s <= 13 && start === null; s++) {
            if (!rules.wrap && s + len - 1 > 13) break;
            if (nums.every((n) => (n - s + 13) % 13 < len)) start = s;
          }
          let gap = null;
          if (start === null && rules.longArm && len + 1 <= 13) {
            for (let s = 1; s <= 13 && gap === null; s++) {
              if (!rules.wrap && s + len > 13) break;
              if (!nums.every((n) => (n - s + 13) % 13 <= len)) continue;
              const at = (i) => (s - 1 + i) % 13 + 1;
              for (let i = 1; i < len && gap === null; i++) if (!nums.includes(at(i))) {
                start = s;
                gap = at(i);
              }
            }
          }
          if (start === null) return { ok: false, reason: "A run is consecutive numbers" };
          const slots = Array.from({ length: len + (gap ? 1 : 0) }, (_, i) => (start - 1 + i) % 13 + 1).filter((n) => n !== gap);
          const wilds = chips.filter((c) => isWild(c, rules));
          const display = slots.map((n) => {
            const at = nat.find((c) => c.n === n);
            return at ? { chip: at, n, c: at.c } : { chip: wilds.shift(), n, c: cols[0] || null };
          });
          return { ok: true, display, colour: cols[0] || null };
        }
        function baseMult(kind, len, rules) {
          if (kind === "set") return len === 4 ? 10 : 5;
          if (kind === "flush") return len >= 5 ? 30 : 12;
          return len * (len - 1) / 2;
        }
        const typeMult = (kind, len, rules) => baseMult(kind, len, rules) + ((rules.addMult || {})[meldType(kind, len)] || 0);
        const typeChips = (kind, len, rules) => (rules.addChips || {})[meldType(kind, len)] || 0;
        const chipSum = (chips, rules) => chips.reduce((a, c) => a + chipValue(c, rules), 0);
        function value(kind, chips, info, rules) {
          const len = chips.length;
          const count = (e) => chips.filter((c) => c.enh === e).length;
          const half = rules.halveBase ? 0.5 : 1;
          const highRoller = rules.highRoller && chips.every((c) => isWild(c, rules) || c.n >= 11);
          const chipsTotal = chipSum(chips, rules) + typeChips(kind, len, rules) * half + 20 * count("bonus") + (highRoller ? 10 : 0);
          let mult = (typeMult(kind, len, rules) * half + 5 * count("mult")) * Math.pow(2, count("glass"));
          if (kind === "run" && info.colour && rules.runX2[info.colour]) mult *= 2;
          if (kind === "set" && rules.rainbow && len === 4 && new Set(chips.map((c) => c.c)).size === 4 && chips.every((c) => !isWild(c, rules))) mult *= 2;
          return Math.round(chipsTotal * mult);
        }
        function analyse(chips, rules) {
          if (chips.some((c) => c.brick)) return { ok: false, reason: "Bricks can't be played in a meld" };
          if (chips.some((c) => c.action)) return { ok: false, reason: "Action chips are used on their own, not in melds" };
          if (rules.purist && chips.some((c) => c.wild)) return { ok: false, reason: "Wilds can't be played against The Purist" };
          const set = asSet(chips, rules), run = asRun(chips, rules), flush = asFlush(chips, rules);
          const opts = [];
          if (set.ok) opts.push({ ok: true, kind: "set", display: set.display, value: value("set", chips, set, rules) });
          if (flush.ok) opts.push({ ok: true, kind: "flush", display: flush.display, value: value("flush", chips, flush, rules) });
          if (run.ok) opts.push({ ok: true, kind: "run", display: run.display, value: value("run", chips, run, rules) });
          if (!opts.length) {
            const nat = chips.filter((c) => !isWild(c, rules));
            const oneNumber = nat.every((c) => c.n === (nat[0] && nat[0].n));
            return { ok: false, reason: chips.length < 3 ? "A meld is at least 3 chips" : oneNumber ? chips.length > 4 ? flush.reason : set.reason : run.reason };
          }
          return opts.sort((a, b) => b.value - a.value)[0];
        }
        const crowdX = (rules, melds) => rules.crowd ? round2(1 + 0.1 * melds) : 1;
        function scoreBoard(board, rules) {
          let total = 0;
          let melds = 0;
          for (const m of board) {
            const a = analyse(m, rules);
            if (a.ok) {
              total += a.value;
              melds++;
            }
          }
          return Math.round(total * (rules.multiplier ? 1.25 : 1) * (rules.boardX || 1) * crowdX(rules, melds));
        }
        const brick = (id) => ({ id, n: null, c: null, wild: false, enh: null, brick: true });
        function splatteredBag(nextId, rand) {
          const bag = [];
          for (let k = 0; k < 54; k++) {
            const i = Math.floor(rand() * 53);
            if (i < 52) bag.push({ id: nextId(), n: i % 13 + 1, c: COLORS[Math.floor(i / 13)], wild: false, enh: null });
            else bag.push({ id: nextId(), n: null, c: null, wild: true, enh: null });
          }
          return bag;
        }
        function startingBag(nextId, type = "classic") {
          const shape = {
            classic: { copies: 1, colours: COLORS, from: 1, wilds: 2 },
            gilded: { copies: 1, colours: COLORS, from: 1, wilds: 2 },
            big: { copies: 2, colours: COLORS, from: 1, wilds: 2 },
            wild: { copies: 1, colours: COLORS, from: 1, wilds: 6 },
            black: { copies: 2, colours: ["k", "b"], from: 1, wilds: 0, bricks: 2 },
            creative: { copies: 1, colours: COLORS, from: 1, wilds: 2, bricks: 2 },
            gold: { copies: 1, colours: COLORS, from: 1, wilds: 2 },
            powerhouse: { copies: 1, colours: COLORS, from: 1, wilds: 2 },
            court: { copies: 2, colours: COLORS, from: 7, wilds: 2 }
          }[type] || { copies: 1, colours: COLORS, from: 1, wilds: 2 };
          const bag = [];
          for (let k = 0; k < shape.copies; k++) for (const c of shape.colours) for (let n = shape.from; n <= 13; n++) bag.push({ id: nextId(), n, c, wild: false, enh: null });
          for (let k = 0; k < shape.wilds; k++) bag.push({ id: nextId(), n: null, c: null, wild: true, enh: null });
          for (let k = 0; k < (shape.bricks || 0); k++) bag.push(brick(nextId()));
          return bag;
        }
        return { COLORS, COLOR_NAME, COND, COND_CHIPS, powerValue, crowdX, TYPES, TYPE_NAME, RUNS, SETS, LEVEL, EFFECTS, meldType, playedSince, typeMult, typeChips, rulesFor, isWild, chipValue, chipSum, baseMult, analyse, scoreBoard, startingBag, splatteredBag, brick };
      });
    }
  });

  // games/rummy-club/shared/turn.js
  var require_turn = __commonJS({
    "games/rummy-club/shared/turn.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory(require_chips());
        else root.RCTurn = factory(root.RCChips);
      })(typeof self !== "undefined" ? self : exports, function(Chips) {
        function validate({ before, hand, after, chips, rules }) {
          if (!Array.isArray(after) || after.some((m) => !Array.isArray(m))) return { ok: false, reason: "Bad board" };
          const seen = /* @__PURE__ */ new Set();
          for (const m of after) for (const id of m) {
            if (seen.has(id)) return { ok: false, reason: "A chip is in two places" };
            if (!chips[id]) return { ok: false, reason: "Unknown chip" };
            seen.add(id);
          }
          const was = new Set(before.flat());
          for (const id of was) if (!seen.has(id)) return { ok: false, reason: "Chips can't go back from the board to a hand" };
          const handSet = new Set(hand);
          const played = [...seen].filter((id) => !was.has(id));
          for (const id of played) if (!handSet.has(id)) return { ok: false, reason: "That chip isn't in your hand" };
          if (!played.length) return { ok: false, reason: "Play at least one chip from your hand (or draw)" };
          for (const m of after) {
            const a = Chips.analyse(m.map((id) => chips[id]), rules);
            if (!a.ok) return { ok: false, reason: a.reason, meld: m };
          }
          return { ok: true, played, hand: hand.filter((id) => !seen.has(id)) };
        }
        return { validate };
      });
    }
  });

  // games/rummy-club/shared/catalogue.js
  var require_catalogue = __commonJS({
    "games/rummy-club/shared/catalogue.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory();
        else root.RCCatalogue = factory();
      })(typeof self !== "undefined" ? self : exports, function() {
        const PRICES_ON = true;
        const price = (cost) => PRICES_ON ? cost : 0;
        const POWER = [
          { id: "redhot", rarity: "common", cost: 6, icon: "\u{1F7E5}", name: "Red Hot", desc: "Red runs are worth \xD72." },
          { id: "bluemoon", rarity: "common", cost: 6, icon: "\u{1F7E6}", name: "Blue Moon", desc: "Blue runs are worth \xD72." },
          { id: "yellowbelly", rarity: "common", cost: 6, icon: "\u{1F7E8}", name: "Yellow Belly", desc: "Yellow runs are worth \xD72." },
          { id: "blacktie", rarity: "common", cost: 6, icon: "\u2B1B", name: "Black Tie", desc: "Black runs are worth \xD72." },
          { id: "highroller", rarity: "common", cost: 3, icon: "\u{1F3A9}", name: "High Roller", desc: "A meld made only of 11s, 12s and 13s (wilds count too): +10 points." },
          { id: "sleeves", rarity: "common", cost: 4, icon: "\u{1FA84}", name: "Chips up Sleeves", desc: "Every draw gives you 2 chips (for the one draw)." },
          { id: "banker", rarity: "common", cost: 4, icon: "\u{1F3E6}", name: "Banker", desc: "+1 coin for every unused draw when you win (on top of the usual +1 per 2)." },
          { id: "peek", rarity: "common", cost: 2, icon: "\u{1F440}", name: "Peek", desc: "See the top 3 chips of the bag." },
          { id: "generous", coop: true, rarity: "common", cost: 2, icon: "\u{1F91D}", name: "Generous", desc: "Your first pass each turn is free (it doesn't use up the 2 a combat)." },
          { id: "longarm", rarity: "uncommon", cost: 6, icon: "\u{1F4CF}", name: "Long Arm", desc: "Runs can skip one number: 4-5-7-8 is a run of 4." },
          { id: "lucky7", rarity: "uncommon", cost: 6, icon: "7\uFE0F\u20E3", name: "Lucky Seven", desc: "7s are wild (still worth 7)." },
          { id: "wraparound", rarity: "uncommon", cost: 6, icon: "\u{1F501}", name: "Wraparound", desc: "Runs can wrap 13 \u2192 1." },
          { id: "colorblind", rarity: "uncommon", cost: 6, icon: "\u{1F3A8}", name: "Colour Blind", desc: "Sets may repeat one colour." },
          { id: "recycler", rarity: "uncommon", cost: 5, icon: "\u267B", name: "Recycler", desc: "Once per combat, swap a chip in your hand for the top of the bag (no draw spent)." },
          { id: "secondwind", rarity: "uncommon", cost: 6, icon: "\u{1F4A8}", name: "Second Wind", desc: "The first time you run out of draws in a combat, get 2 more." },
          { id: "rainbow", rarity: "rare", cost: 8, icon: "\u{1F308}", name: "Rainbow", desc: "A set of all 4 colours is worth \xD72." },
          { id: "multiplier", rarity: "rare", cost: 8, icon: "\u2716", name: "Multiplier", desc: "The whole board is worth \xD71.25." },
          { id: "dealerserror", rarity: "rare", cost: 8, icon: "\u{1F0CF}", name: "Dealer's Error", desc: "Boss rules don't apply." },
          // +5 mult to one meld type
          { id: "shorthop", rarity: "common", cost: 5, icon: "\u{1F407}", name: "Short Hop", desc: "Runs of 3: +5 mult." },
          { id: "threekind", rarity: "common", cost: 5, icon: "\u{1F3B2}", name: "Three of a Kind", desc: "Sets of 3: +5 mult." },
          { id: "flushfund", rarity: "common", cost: 4, icon: "\u{1F4A7}", name: "Flush Fund", desc: "Flushes (3\u20134): +5 mult." },
          // +mult to every meld, while the table is a certain way
          { id: "twoup", rarity: "common", cost: 3, icon: "\u270C", name: "Two Up", desc: "+2 mult to every meld." },
          { id: "packedhouse", rarity: "common", cost: 4, icon: "\u{1F3D8}", name: "Packed House", desc: "+5 mult to every meld while there are 6 or more melds on the board." },
          { id: "quiettable", rarity: "common", cost: 4, icon: "\u{1FA91}", name: "Quiet Table", desc: "+5 mult to every meld while there are fewer than 4 melds on the board." },
          { id: "roomtospare", rarity: "common", cost: 4, icon: "\u{1F532}", name: "Room to Spare", desc: "+5 mult to every meld while you have a free power string slot." },
          { id: "natural", rarity: "common", cost: 4, icon: "\u{1F33F}", name: "Natural", desc: "+5 mult to every meld while there are no wilds on the board." },
          { id: "blackhand", rarity: "uncommon", cost: 5, icon: "\u2660", name: "Black Hand", desc: "+10 mult to every meld while your hand holds only black chips (bricks and action chips don't count)." },
          { id: "lightload", rarity: "uncommon", cost: 5, icon: "\u{1FAB6}", name: "Light Load", desc: "+10 mult to every meld while you hold fewer than 5 chips." },
          { id: "stockpile", rarity: "uncommon", cost: 5, icon: "\u{1F4E6}", name: "Stockpile", desc: "+2 mult to every meld, +2 more for every 10 chips on the board." },
          { id: "lonewolf", rarity: "uncommon", cost: 5, icon: "\u{1F43A}", name: "Lone Wolf", desc: "+10 mult to every meld while there are 2 or fewer melds on the board." },
          { id: "pennies", rarity: "common", cost: 4, icon: "\u{1FA99}", name: "Pennies", desc: "+2 mult to every meld for each 1 on the board (wilds don't count)." },
          { id: "moneytalks", rarity: "uncommon", cost: 6, icon: "\u{1F4B5}", name: "Money Talks", desc: "+1 point to every meld for every coin you have." },
          { id: "piggybank", rarity: "uncommon", cost: 6, icon: "\u{1F437}", name: "Piggy Bank", desc: "Interest can reach +10 when you win (from 50 coins held), not just +5." },
          { id: "heavypockets", rarity: "common", cost: 4, icon: "\u2696", name: "Heavy Pockets", desc: "+5 mult to every meld while the chips in your hand add up to 30 points or more." },
          // × the board, growing with one meld type
          { id: "hopscotch", rarity: "rare", cost: 7, icon: "\u{1F998}", name: "Hopscotch", desc: "\xD71 board mult, +0.1 for every run of 3 you play from now on." },
          { id: "staircase", rarity: "rare", cost: 7, icon: "\u{1F3D7}", name: "Staircase", desc: "\xD71 board mult, +0.1 for every run of 4 you play from now on." },
          { id: "marathon", rarity: "rare", cost: 7, icon: "\u{1F3C3}", name: "Marathon", desc: "\xD71 board mult, +0.1 for every run of 5 or more you play from now on." },
          { id: "triplets", rarity: "rare", cost: 7, icon: "\u{1F46F}", name: "Triplets", desc: "\xD71 board mult, +0.1 for every set of 3 you play from now on." },
          { id: "quads", rarity: "rare", cost: 7, icon: "\u{1F3AF}", name: "Quads", desc: "\xD71 board mult, +0.1 for every set of 4 you play from now on." },
          { id: "tidepool", rarity: "rare", cost: 6, icon: "\u{1F41A}", name: "Tidepool", desc: "\xD71 board mult, +0.2 for every flush (3\u20134) you play from now on." },
          { id: "tsunami", rarity: "rare", cost: 6, icon: "\u{1F300}", name: "Tsunami", desc: "\xD71 board mult, +0.5 for every new big flush (5\u20136) you play from now on (chips already in one this combat don't make a new one)." },
          // grow during a combat, back to the start for the next
          { id: "pogo", rarity: "uncommon", cost: 5, icon: "\u{1FA80}", name: "Pogo", desc: "\xD71 board mult, +0.2 for every run of 3 you play this combat (back to \xD71 each combat)." },
          { id: "escalator", rarity: "uncommon", cost: 5, icon: "\u{1F6D7}", name: "Escalator", desc: "\xD71 board mult, +0.2 for every run of 4 you play this combat (back to \xD71 each combat)." },
          { id: "express", rarity: "uncommon", cost: 5, icon: "\u{1F684}", name: "Express", desc: "\xD71 board mult, +0.5 for every run of 5 or more you play this combat (back to \xD71 each combat)." },
          { id: "triad", rarity: "uncommon", cost: 5, icon: "\u{1F53A}", name: "Triad", desc: "Sets of 3: +20 points, +10 more for every set of 3 you play this combat (back to +20 each combat)." },
          { id: "quartet", rarity: "uncommon", cost: 5, icon: "\u{1F3BB}", name: "Quartet", desc: "Sets of 4: +20 points, +10 more for every set of 4 you play this combat (back to +20 each combat)." },
          { id: "ripple", rarity: "uncommon", cost: 4, icon: "\u{1FAE7}", name: "Ripple", desc: "Flushes (3\u20134): +20 points, +10 more for every flush you play this combat (back to +20 each combat)." },
          { id: "deluge", rarity: "uncommon", cost: 4, icon: "\u26C8", name: "Deluge", desc: "Big flushes (5\u20136): +20 points, +100 more for every big flush you play this combat (back to +20 each combat)." },
          // getting more out of the bag and the hand
          { id: "spotlight", rarity: "rare", cost: 8, icon: "\u{1F526}", name: "Spotlight", desc: "Every enhanced chip counts as Starting: dealt into the opening hands." },
          { id: "polisher", rarity: "uncommon", cost: 6, icon: "\u{1F9FD}", name: "Polisher", desc: "Each chip you play has a 1 in 5 chance to gain +10 points for good." },
          { id: "tempered", rarity: "common", cost: 3, icon: "\u{1F9F1}", name: "Tempered", desc: "Glass never shatters." },
          { id: "biggrip", rarity: "uncommon", cost: 5, icon: "\u{1F9E4}", name: "Big Grip", desc: "Your max hand is 2 bigger (17)." },
          { id: "openhouse", rarity: "uncommon", cost: 5, icon: "\u{1F3E0}", name: "Open House", desc: "Your max hand is 1 bigger for every meld on the board." },
          { id: "deeppockets", rarity: "common", cost: 4, icon: "\u{1F456}", name: "Deep Pockets", desc: "Your max hand is 6 bigger, but every combat has 6 fewer draws (at least 1 left)." },
          { id: "trophycase", rarity: "uncommon", cost: 6, icon: "\u{1F3C6}", name: "Trophy Case", desc: "Your starting hand and max hand grow by 1 for every boss beaten from now on." },
          { id: "bigcatch", rarity: "uncommon", cost: 6, icon: "\u{1F3A3}", name: "Big Catch", desc: "Your max hand grows by 1 for every new big flush played from now on (+0 to start; lasts the run)." },
          { id: "encore", rarity: "uncommon", cost: 7, icon: "\u{1F3A4}", name: "Encore", desc: "The free fresh hand comes when you're down to 2 chips or fewer, not just 0." },
          { id: "crowd", rarity: "uncommon", cost: 8, icon: "\u{1F465}", name: "Crowd", desc: "\xD71 board mult, +0.1 for every meld on the board." },
          { id: "steadyhands", rarity: "uncommon", cost: 5, icon: "\u{1F9D8}", name: "Steady Hands", desc: "A draw halves your Momentum's gain instead of resetting it." },
          // chips
          { id: "tenner", rarity: "common", cost: 4, icon: "\u{1F51F}", name: "Tenner", desc: "+10 points to every meld." },
          { id: "runchips", rarity: "common", cost: 4, icon: "\u{1F3CE}", name: "Fast Lane", desc: "+20 points to every run." },
          { id: "setchips", rarity: "common", cost: 4, icon: "\u{1F522}", name: "Matching Set", desc: "+20 points to every set." },
          { id: "runner", rarity: "uncommon", cost: 7, icon: "\u{1F45F}", name: "Runner", desc: "+1 point to every run, growing by +5 for every run you play from now on." },
          { id: "collector", rarity: "uncommon", cost: 7, icon: "\u{1F9F2}", name: "Collector", desc: "+1 point to every set, growing by +5 for every set you play from now on." }
        ];
        const ENHANCEMENTS = [
          { id: "bonus", icon: "+", name: "Bonus", desc: "+20 points in the meld it's in." },
          { id: "mult", icon: "\xD7", name: "Mult", desc: "+5 mult for the meld it's in." },
          { id: "gold", icon: "$", name: "Gold", desc: "+2 coins if it's on the board when you win the combat." },
          { id: "glass", icon: "\u25C7", name: "Glass", desc: "Counts as any colour, and \xD72 mult for the meld it's in. 1 in 4 chance it shatters after a combat it was played in." },
          { id: "plastic", icon: "\u25A2", name: "Plastic", desc: "Counts as any colour." },
          { id: "starting", icon: "\u2B50", name: "Starting", desc: "Always dealt into your or your partner's opening hand (a random pick if there are more than fit)." },
          // for action chips only (action: true); rare ones come up less often in Enhance
          { id: "replay", action: true, icon: "\u21BA", name: "Replay", desc: "Action chips only. The first time you use it in a combat, it goes back into the bag instead of being used up." },
          { id: "fire", action: true, icon: "\u2668", name: "Fire", desc: "Action chips only. +0.5 Momentum when you use it." },
          { id: "exploding", action: true, rare: true, icon: "\u{1F4A5}", name: "Exploding", desc: "Action chips only. When you use it, pick a chip in your hand to take out of your bag for good." },
          { id: "growth", action: true, rare: true, icon: "\u{1F331}", name: "Growth", desc: "Action chips only. When you use it, draw until your hand is full (no draws spent, Momentum kept)." }
        ];
        const enhFits = (enhId, ch) => enhId === "starting" || !!(ENHANCEMENTS.find((e) => e.id === enhId) || {}).action === !!(ch && ch.action);
        const RARE_ENH_CHANCE = 0.3;
        const ACTIONS = [
          { id: "tutor", cost: 5, icon: "\u{1F50E}", name: "Tutor", desc: "Pick any chip left in the bag and take it into your hand." },
          { id: "scout", cost: 4, icon: "\u{1F52D}", name: "Scout", desc: "Look at the top 5 chips of the bag and take 1." },
          { id: "refresh", cost: 3, icon: "\u{1F504}", name: "Refresh", desc: "Put up to 3 chips from your hand back in the bag and draw that many. Select them with it, then Use." },
          { id: "stoke", cost: 4, icon: "\u{1F525}", name: "Stoke", desc: "+0.5 Momentum." },
          { id: "clone", cost: 5, icon: "\u{1FA9E}", name: "Clone", desc: "A copy of a chip in your hand, for this combat only. Select the chip with it, then Use." }
        ];
        const BOSSES = [
          { id: "miser", icon: "\u{1F4B0}", name: "The Miser", short: "Draws cost 2", desc: "Every draw costs 2 draws." },
          { id: "purist", icon: "\u{1F6AB}", name: "The Purist", short: "No wilds", desc: "Wilds can't be played." },
          { id: "longway", icon: "\u{1F6E4}", name: "The Long Way", short: "Runs of 4+", desc: "Runs must be 4 or more." },
          { id: "splitter", icon: "\u2702", name: "The Splitter", short: "No sets", desc: "No sets (flushes and runs still count)." },
          { id: "tax", icon: "\u{1F9FE}", name: "The Tax", short: "Every 3rd turn costs a draw", desc: "Every 3rd turn costs a draw, even if you play." },
          { id: "heartbreaker", final: true, icon: "\u{1F494}", name: "The Heartbreaker", short: "A power string off each turn", desc: "Each turn, one random power string is switched off." },
          { id: "wither", final: true, icon: "\u{1F940}", name: "The Wither", short: "Played types lose a level", desc: "Every meld type you play loses a level until this combat is over." },
          { id: "grindstone", final: true, icon: "\u{1FAA8}", name: "The Grindstone", short: "Half type mult and points", desc: "Every meld type's mult and bonus points are halved (the chips' own points still count in full)." },
          { id: "stopsign", icon: "\u{1F6D1}", name: "The Stop Sign", short: "Red chips: 0 points", desc: "Red chips are worth 0 points." },
          { id: "coldshoulder", icon: "\u{1F9CA}", name: "The Cold Shoulder", short: "Blue chips: 0 points", desc: "Blue chips are worth 0 points." },
          { id: "coward", icon: "\u{1F414}", name: "The Coward", short: "Yellow chips: 0 points", desc: "Yellow chips are worth 0 points." },
          { id: "blackout", icon: "\u{1F311}", name: "The Blackout", short: "Black chips: 0 points", desc: "Black chips are worth 0 points." }
        ];
        const SERVICES = [
          { id: "remove", cost: 3, icon: "\u{1F5D1}", name: "Remove", desc: "Take a chip out of the bag for good." },
          { id: "duplicate", cost: 5, icon: "\u29C9", name: "Duplicate", desc: "Add a copy of a chip (it doesn't copy Starting)." },
          { id: "enhance", cost: 5, icon: "\u2728", name: "Enhance", desc: "Give a chip an enhancement (choose 1 of 2)." },
          { id: "morph", rare: true, cost: 6, icon: "\u{1F9EC}", name: "Morph", desc: "Raise or lower any of the chips dealt by 1. Numbers wrap (13 \u2194 1); bricks, wilds and action chips step along brick, wild, Scout, Tutor, Refresh, Stoke, Clone (and round again)." }
        ];
        const MORPH_CHANCE = 0.1;
        const MORPH_LADDER = ["brick", "wild", "scout", "tutor", "refresh", "stoke", "clone"];
        const morphStep = (ch) => ch.brick ? "brick" : ch.wild ? "wild" : ch.action || null;
        function morphed(ch, dir) {
          const out = { ...ch };
          const step = morphStep(ch);
          if (!step) {
            out.n = (ch.n - 1 + dir + 13) % 13 + 1;
            return out;
          }
          const L = MORPH_LADDER, next = L[(L.indexOf(step) + dir + L.length) % L.length];
          delete out.brick;
          delete out.action;
          out.wild = next === "wild";
          out.n = null;
          out.c = null;
          if (next === "brick") out.brick = true;
          else if (next !== "wild") out.action = next;
          if (out.enh && !enhFits(out.enh, out)) out.enh = null;
          return out;
        }
        const LEVELUP = { id: "levelup", cost: 5, icon: "\u2B06", name: "Level Up", desc: "Pick a meld type: +1 mult and +20 points for it, for the rest of the run. You can level the same type again and again." };
        const LEVELUP_CHANCE = 0.25;
        const LEVELALL = { id: "levelall", cost: 8, icon: "\u23EB", name: "Level Up All", desc: "Every meld type levels up by 1: +1 mult and +20 points each, for the rest of the run." };
        const LEVELALL_CHANCE = 0.05;
        const PACK = { cost: 4, name: "Chip Pack", icon: "\u{1F381}", desc: "Pick 1 of 3 special chips to add to the bag." };
        const BAGS = [
          { id: "classic", icon: "\u{1F392}", name: "Classic", desc: "1\u201313 in each of 4 colours, and 2 wilds (54 chips)." },
          { id: "big", icon: "\u{1F9F3}", name: "Big Bag", desc: "Two of everything and 2 wilds (106 chips): flushes possible, each chip rarer. Max hand 18.", maxHand: 18 },
          { id: "wild", icon: "\u{1F0CF}", name: "Wild Bag", desc: "Classic and 4 more wilds (58 chips): easy melds, but a wild is only 1 point." },
          { id: "black", icon: "\u{1F5A4}", name: "Black Bag", desc: "Black and blue only, two of each, no wilds, 2 bricks (54 chips). Starts with \u{1F3A8} Colour Blind, so sets are possible. Only 4 power string slots.", rack: 4, power: "colorblind" },
          { id: "court", icon: "\u{1F451}", name: "Court", desc: "7\u201313 only, two of each colour, and 2 wilds (58 chips): big points, fewer runs." },
          { id: "gilded", icon: "\u2728", name: "Gilded", desc: "Classic, with 8 random chips already enhanced." },
          { id: "gold", icon: "\u{1F4B0}", name: "Gold", desc: "Classic, and you start with 10 coins.", coins: 10 },
          { id: "powerhouse", icon: "\u26A1", name: "Powerhouse", desc: "Classic, 6 power string slots, but only 6 draws a combat.", rack: 6, draws: 6 },
          { id: "creative", icon: "\u{1F58C}", name: "Creative", desc: "Classic and 2 bricks (56 chips). The first shop is 3 free Level Ups and nothing else; no shop ever offers Remove.", noRemove: true, firstShop: "levelups" },
          { id: "splattered", icon: "\u{1F3A8}", name: "Splattered", desc: "54 chips, each one of 53 kinds at random (any number and colour, or a wild): no two runs alike. The first shop has a free pick: \u{1F4CF} Long Arm or \u{1F3A8} Colour Blind. Its Starting wild is on a \u23F2 Timer: gone after the first combat.", starter: ["longarm", "colorblind"] }
        ];
        const TIMER = { icon: "\u23F2", name: "Timer", desc: "Gone for good from your bag when this combat ends." };
        const BRICK = { icon: "\u{1F9F1}", name: "Brick", desc: "A dud: it takes up a place in your hand and can't be played in any meld. Put it back when your hand is full, pass it, Refresh it, or Remove it in the shop." };
        const DIFFICULTIES = [
          { id: "sofa", icon: "\u{1F6CB}", name: "Sofa", desc: "No modifiers." },
          { id: "dining", icon: "\u{1FA91}", name: "Dining Chair", desc: "The Small blind pays no reward (unused draws, interest and gold still pay)." },
          { id: "lawn", icon: "\u{1F3D6}", name: "Lawn Chair", desc: "Targets grow faster: the final boss needs 10,000." },
          { id: "airline", icon: "\u{1F4BA}", name: "Airline Seat", desc: "Power strings have a 1 in 4 chance to come permanent: they can't be sold." },
          { id: "brickwall", icon: "\u{1F9F1}", name: "Brick Wall", desc: "You start with 2 bricks in the bag." },
          { id: "glass", icon: "\u{1F942}", name: "Glass", desc: "Power strings have a 1 in 4 chance to come glass: they break after 3 combats." },
          { id: "spike", icon: "\u{1F48E}", name: "Diamond Spike", desc: "Everything you buy costs a draw in the next combat (you keep at least 1)." }
        ];
        const DIFF = Object.fromEntries(DIFFICULTIES.map((d, i) => [d.id, i]));
        const atLeast = (diff, id) => (diff || 0) >= DIFF[id];
        const INTEREST = { per: 5, max: 5 };
        const PIGGY_MAX = 10;
        const interestMax = (rack = []) => rack.includes("piggybank") ? PIGGY_MAX : INTEREST.max;
        const interest = (coins, max = INTEREST.max) => Math.min(max, Math.floor(Math.max(0, coins) / INTEREST.per));
        const LAWN_FINAL = 1e4;
        const PERMANENT_CHANCE = 0.25;
        const GLASS_CHANCE = 0.25, GLASS_LIFE = 3;
        const POWERBAG = { cost: 5, chance: 0.2, name: "Power Pack", icon: "\u{1F50B}", desc: "Pick 1 of 3 power strings (rolled like the shop's: common, uncommon, rare). Needs a free slot." };
        const BIG_PACK = { chance: 0.1, options: 5, price: 1.5, chipPicks: 2 };
        const packCost = (P, big) => big ? Math.round(P.cost * BIG_PACK.price) : P.cost;
        const REROLL = { cost: 2 };
        const STARTER = { name: "Starter pack", icon: "\u{1F381}", desc: "Free: pick one of these power strings to start the run with." };
        const SERVICE_DEAL = 14;
        const BLINDS = ["Small", "Big", "Boss"];
        const TARGETS = [[300, 450, 600], [750, 1050, 1350], [1650, 2100, 2550], [3e3, 3750, 4500]];
        const ENDLESS = { first: 10, later: 500, over: 3 };
        const nice = (n) => {
          const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 2));
          return Math.round(n / p) * p;
        };
        function target(ante, blind, diff = 0) {
          const last = TARGETS[TARGETS.length - 1];
          const lawn = atLeast(diff, "lawn") ? Math.pow(LAWN_FINAL / last[2], Math.min(ante, TARGETS.length - 1) / (TARGETS.length - 1)) : 1;
          if (ante < TARGETS.length) return lawn === 1 ? TARGETS[ante][blind] : nice(TARGETS[ante][blind] * lawn);
          const k = ante - TARGETS.length;
          const x = ENDLESS.first * Math.pow(ENDLESS.later / ENDLESS.first, k / ENDLESS.over);
          return nice(last[2] * x * (last[blind] / last[2]) * lawn);
        }
        const drawsFor = (ante) => DRAWS[Math.min(ante, DRAWS.length - 1)];
        const DRAWS = [12, 11, 10, 8];
        const REWARD = [3, 4, 5];
        const drawCoins = (left, banker) => Math.floor(left / 2) + (banker ? left : 0);
        const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
        return {
          PRICES_ON,
          price,
          SERVICE_DEAL,
          STARTER,
          POWER,
          LEVELUP,
          LEVELUP_CHANCE,
          LEVELALL,
          LEVELALL_CHANCE,
          ENHANCEMENTS,
          enhFits,
          RARE_ENH_CHANCE,
          ACTIONS,
          BOSSES,
          MORPH_CHANCE,
          MORPH_LADDER,
          morphed,
          ACTION_BY_ID: byId(ACTIONS),
          SERVICES,
          PACK,
          POWERBAG,
          BIG_PACK,
          packCost,
          BAGS,
          BAG_BY_ID: byId(BAGS),
          BRICK,
          TIMER,
          DIFFICULTIES,
          DIFF,
          atLeast,
          INTEREST,
          interest,
          interestMax,
          LAWN_FINAL,
          PERMANENT_CHANCE,
          GLASS_CHANCE,
          GLASS_LIFE,
          REROLL,
          BLINDS,
          TARGETS,
          target,
          drawsFor,
          DRAWS,
          REWARD,
          drawCoins,
          POWER_BY_ID: byId(POWER),
          ENH_BY_ID: byId(ENHANCEMENTS),
          BOSS_BY_ID: byId(BOSSES),
          SERVICE_BY_ID: byId(SERVICES),
          RACK_SLOTS: 5
        };
      });
    }
  });

  // games/rummy-club/server/rng.js
  var require_rng = __commonJS({
    "games/rummy-club/server/rng.js"(exports, module) {
      function rng(seed) {
        let a = seed >>> 0;
        const next = () => {
          a = a + 1831565813 >>> 0;
          let t = a;
          t = Math.imul(t ^ t >>> 15, t | 1);
          t ^= t + Math.imul(t ^ t >>> 7, t | 61);
          return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
        next.save = () => a;
        next.load = (v) => {
          a = v >>> 0;
        };
        return next;
      }
      module.exports = { rng };
    }
  });

  // games/rummy-club/server/bot.js
  var require_bot = __commonJS({
    "games/rummy-club/server/bot.js"(exports, module) {
      var Chips = require_chips();
      function candidates(ids, chips, rules) {
        const all = ids.map((id) => chips[id]).filter((c) => !c.action && !c.brick);
        const wilds = all.filter((c) => Chips.isWild(c, rules));
        const nat = all.filter((c) => !Chips.isWild(c, rules));
        const out = [];
        const withWilds = (base, need) => need <= wilds.length ? [...base, ...wilds.slice(0, need)] : null;
        for (let n = 1; n <= 13; n++) {
          const same = nat.filter((c) => c.n === n);
          const byCol = /* @__PURE__ */ new Map();
          for (const c of same) if (!byCol.has(c.c)) byCol.set(c.c, c);
          const set = [...byCol.values()].slice(0, 4);
          for (let k = Math.min(set.length, 4); k >= 1; k--) {
            for (let size = Math.max(3, k); size <= 4; size++) {
              const m = withWilds(set.slice(0, k), size - k);
              if (m) out.push(m);
            }
          }
          for (const col of Chips.COLORS) {
            const one = same.filter((c) => c.c === col);
            for (let size = 3; size <= 6; size++) {
              const m = withWilds(one.slice(0, size), size - Math.min(one.length, size));
              if (m && one.length) out.push(m);
            }
          }
        }
        for (const col of Chips.COLORS) {
          const mine = nat.filter((c) => c.c === col);
          for (let s = 1; s <= 13; s++) {
            const m = [];
            let need = 0;
            for (let n = s; n <= 13; n++) {
              const c = mine.find((x) => x.n === n);
              if (c) m.push(c);
              else need++;
              if (need > wilds.length) break;
              if (m.length + need >= rules.minRun && m.length) out.push([...m, ...wilds.slice(0, need)]);
            }
          }
        }
        return out.map((m) => m.map((c) => c.id));
      }
      var value = (ids, chips, rules) => {
        const a = Chips.analyse(ids.map((id) => chips[id]), rules);
        return a.ok ? a.value : -1;
      };
      function plan(board, hand, chips, rules) {
        const after = board.map((m) => m.slice());
        let left = hand.filter((id) => !chips[id].action);
        for (; ; ) {
          let best = null, bestV = 0;
          for (const m of candidates(left, chips, rules)) {
            const v = value(m, chips, rules);
            if (v > bestV) {
              best = m;
              bestV = v;
            }
          }
          if (!best) break;
          after.push(best);
          left = left.filter((id) => !best.includes(id));
        }
        for (; ; ) {
          let best = null;
          for (const id of left) for (let i = 0; i < after.length; i++) {
            const gain = value([...after[i], id], chips, rules) - value(after[i], chips, rules);
            if (value([...after[i], id], chips, rules) > 0 && gain > 0 && (!best || gain > best.gain)) best = { id, i, gain };
          }
          if (!best) break;
          after[best.i].push(best.id);
          left = left.filter((id) => id !== best.id);
        }
        return left.length < hand.filter((id) => !chips[id].action).length ? { board: after } : null;
      }
      function putBackChoice(hand, chips, rules) {
        const brick = hand.find((id) => chips[id].brick);
        if (brick) return brick;
        const action = hand.find((id) => chips[id].action);
        if (action) return action;
        const nat = hand.filter((id) => !Chips.isWild(chips[id], rules) && !chips[id].brick);
        if (!nat.length) return hand[hand.length - 1];
        const use = (id) => {
          const c = chips[id];
          return nat.filter((o) => o !== id && (chips[o].n === c.n || chips[o].c === c.c && Math.abs(chips[o].n - c.n) <= 2)).length;
        };
        return nat.slice().sort((a, b) => use(a) - use(b) || chips[a].n - chips[b].n)[0];
      }
      module.exports = { plan, putBackChoice, candidates };
    }
  });

  // games/rummy-club/server/room.js
  var require_room = __commonJS({
    "games/rummy-club/server/room.js"(exports, module) {
      var Chips = require_chips();
      var Turn = require_turn();
      var Cat = require_catalogue();
      var { rng } = require_rng();
      var Bot = require_bot();
      var PROTOCOL = 14;
      var ROLES = ["p1", "p2"];
      var HAND = 14;
      var MAX_HAND = 15;
      var bagRule = (room, key) => (Cat.BAG_BY_ID[room.bagType] || {})[key];
      var maxHand = (room) => (bagRule(room, "maxHand") || MAX_HAND) + (has(room, "biggrip") ? 2 : 0) + (has(room, "openhouse") && room.combat ? room.combat.board.length : 0) + (has(room, "deeppockets") ? DEEP_POCKETS : 0) + (has(room, "trophycase") ? trophies(room) : 0) + (has(room, "bigcatch") ? catches(room) : 0);
      var DEEP_POCKETS = 6;
      var serviceDeal = (room) => Cat.SERVICE_DEAL + Math.max(0, maxHand(room) - (has(room, "openhouse") && room.combat ? room.combat.board.length : 0) - MAX_HAND);
      var catches = (room) => Math.max(0, (room.counts.bigflush || 0) - (room.catchAt || 0));
      var trophies = (room) => Math.max(0, room.bossesBeaten - (room.trophyAt || 0));
      var startHand = (room) => HAND + (has(room, "trophycase") ? trophies(room) : 0);
      var rackSlots = (room) => bagRule(room, "rack") || Cat.RACK_SLOTS;
      var hard = (room, id) => Cat.atLeast(room.diff, id);
      var targetOf = (room) => Cat.target(room.ante, room.blind, room.diff);
      var PASSES = 2;
      var minBag = (room) => HAND * room.roles.length + Cat.DRAWS[0];
      var MOMENTUM = 0.1;
      function createRoom(code, { mode = "coop", seed = Math.random() * 2 ** 32 >>> 0, bag = "classic", diff = 0 } = {}) {
        const roles = mode === "solo" ? ["p1"] : ROLES.slice();
        const room = {
          code,
          mode,
          roles,
          seed,
          rand: rng(seed),
          nextId: 1,
          events: [],
          players: Object.fromEntries(roles.map((r) => [r, { socketId: null }])),
          chips: {},
          bag: [],
          rack: [],
          coins: 0,
          ante: 0,
          blind: 0,
          bosses: [],
          phase: "combat",
          result: null,
          combat: null,
          shop: null,
          seen: [],
          // meld kinds played this run that the breakdown only lists once seen ('flush', 'bigflush')
          watching: {},
          // role -> they've chosen to see their partner's hand (until they tap again)
          levels: {},
          // meld type -> Level Ups bought (+1 mult, +20 chips each)
          counts: {},
          // meld type -> melds of that type played this run (what the growing power strings count)
          scored: {},
          // meld type -> what melds of that type scored on the winning boards, this run
          bossesBeaten: 0,
          trophyAt: 0,
          catchAt: 0,
          // bosses beaten this run; the counts when you got Trophy Case / Big Catch
          powerAt: {},
          // power string id -> its types' counts when you got it (it grows from there)
          permanent: [],
          // power strings that can't be sold (Airline Seat)
          glass: {},
          // power string id -> combats left before it breaks (Glass)
          spike: 0,
          // things bought this shop: draws lost next combat (Diamond Spike)
          combatNo: 0,
          // combats started this run (co-op: who starts alternates)
          shopsOpened: 0
        };
        room.bagType = Cat.BAG_BY_ID[bag] ? bag : "classic";
        room.diff = Number.isInteger(diff) && diff >= 0 && diff < Cat.DIFFICULTIES.length ? diff : 0;
        const nextId = () => room.nextId++;
        const start = room.bagType === "splattered" ? Chips.splatteredBag(nextId, room.rand) : Chips.startingBag(nextId, room.bagType);
        if (hard(room, "brickwall")) start.push(Chips.brick(nextId()), Chips.brick(nextId()));
        for (const ch of start) {
          room.chips[ch.id] = ch;
          room.bag.push(ch.id);
        }
        room.coins = bagRule(room, "coins") || 0;
        if (room.bagType === "gilded") {
          const enh = Cat.ENHANCEMENTS.filter((e) => !e.action && e.id !== "starting").map((e) => e.id);
          shuffle(room, room.bag.filter((id) => !room.chips[id].wild)).slice(0, 8).forEach((id) => {
            room.chips[id].enh = enh[Math.floor(room.rand() * enh.length)];
          });
        }
        if (room.bagType === "splattered") {
          const w = { id: nextId(), n: null, c: null, wild: true, enh: "starting", timer: true };
          room.chips[w.id] = w;
          room.bag.push(w.id);
        } else room.bag.filter((id) => room.chips[id].wild).slice(0, roles.length).forEach((id) => {
          room.chips[id].enh = "starting";
        });
        if (bagRule(room, "power")) addPower(room, bagRule(room, "power"));
        const normal = shuffle(room, Cat.BOSSES.filter((b) => !b.final).map((b) => b.id));
        const final = Cat.BOSSES.filter((b) => b.final).map((b) => b.id);
        room.bosses = [...normal.slice(0, Cat.TARGETS.length - 1), final[Math.floor(room.rand() * final.length)]];
        startCombat(room);
        return room;
      }
      var shuffle = (room, list) => {
        const a = list.slice();
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(room.rand() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      };
      var has = (room, id) => room.rack.includes(id) && !(room.combat && room.combat.off === id);
      var activeRack = (room) => room.rack.filter((id) => !(room.combat && room.combat.off === id));
      var bossNow = (room) => room.blind === 2 ? room.bosses[room.ante] : null;
      var table = (room) => {
        const c = room.combat;
        return {
          board: c ? c.board.map((m) => m.map((id) => room.chips[id])) : [],
          hand: c && c.hands[c.turn] ? c.hands[c.turn].map((id) => room.chips[id]) : [],
          freeSlot: room.rack.length < rackSlots(room),
          coins: room.coins
        };
      };
      var rules = (room) => Chips.rulesFor(activeRack(room), bossNow(room), { levels: room.levels, counts: room.counts, at: room.powerAt, combatCounts: room.combat ? room.combat.counts : {} }, table(room));
      var bossActive = (room) => has(room, "dealerserror") ? null : bossNow(room);
      var seated = (room, r) => !!(room.players[r].socketId || room.players[r].bot);
      var present = (room) => room.roles.filter((r) => seated(room, r));
      var ev = (room, type, extra = {}) => room.events.push({ type, ...extra });
      function startCombat(room) {
        room.undo = null;
        for (const id of Object.keys(room.chips)) if (room.chips[id].temp) delete room.chips[id];
        const pile = shuffle(room, room.bag);
        const hands = Object.fromEntries(room.roles.map((r) => [r, []]));
        const isStarter = (ch) => ch.enh === "starting" || has(room, "spotlight") && !!ch.enh;
        const size = startHand(room);
        const starters = pile.filter((id) => isStarter(room.chips[id])).slice(0, size * room.roles.length);
        const offset = Math.floor(room.rand() * room.roles.length);
        starters.forEach((id, i) => hands[room.roles[(i + offset) % room.roles.length]].push(id));
        for (const id of starters) pile.splice(pile.indexOf(id), 1);
        for (const r of room.roles) hands[r].push(...pile.splice(0, size - hands[r].length));
        let draws = bagRule(room, "draws") || Cat.drawsFor(room.ante);
        if (has(room, "deeppockets")) draws = Math.max(1, draws - DEEP_POCKETS);
        const spiked = Math.min(room.spike, Math.max(0, draws - 1));
        draws -= spiked;
        room.spike = 0;
        const first = room.roles[room.combatNo % room.roles.length];
        room.combatNo++;
        room.combat = {
          target: targetOf(room),
          drawsLeft: draws,
          drawsMax: draws,
          pile,
          hands,
          board: [],
          score: 0,
          momentum: 1,
          turn: first,
          turnNo: 0,
          passesLeft: PASSES,
          recycled: false,
          secondWind: has(room, "secondwind"),
          played: /* @__PURE__ */ new Set(),
          used: [],
          // action chips used up this combat (back in the bag next combat)
          scout: null,
          // { role, ids }: Scout's top 5, waiting for its player to take one
          counts: {},
          // meld type -> played this combat (the power strings that grow within a combat)
          counted: {},
          // meld type -> chip ids already in a counted meld of that type this combat (each chip counts once)
          putBack: null,
          // role: drew past the max hand size, must put chips back before the turn passes
          putBackN: 0
          // how many still to put back
        };
        room.phase = "combat";
        room.shop = null;
        ev(room, "combat", { ante: room.ante, blind: room.blind, target: room.combat.target, boss: bossActive(room), first, spiked });
        heartbreak(room);
      }
      var myTurn = (room, role) => room.phase === "combat" && room.combat.turn === role && !room.combat.putBack && !room.combat.explode;
      function heartbreak(room) {
        const c = room.combat;
        c.off = null;
        if (bossActive(room) !== "heartbreaker" || !room.rack.length) return;
        c.off = room.rack[Math.floor(room.rand() * room.rack.length)];
        ev(room, "heartbreak", { id: c.off, start: c.turnNo === 0 });
      }
      function nextTurn(room) {
        const c = room.combat;
        c.turnNo++;
        heartbreak(room);
        if (bossActive(room) === "tax" && c.turnNo % 3 === 0) {
          if (!spendDraw(room)) return;
          ev(room, "tax");
        }
        const others = room.roles.filter((r) => r !== c.turn && seated(room, r));
        if (others.length) c.turn = others[0];
      }
      function spendDraw(room) {
        const c = room.combat;
        if (c.drawsLeft <= 0 && c.secondWind) {
          c.secondWind = false;
          c.drawsLeft += 2;
          ev(room, "secondwind");
        }
        if (c.drawsLeft <= 0) {
          lose(room, "Out of draws");
          return false;
        }
        c.drawsLeft--;
        return true;
      }
      function lose(room, why) {
        room.phase = "over";
        room.result = "defeat";
        ev(room, "run-over", { result: "defeat", why });
      }
      function endTurn(room, role, after) {
        if (!myTurn(room, role) || room.combat.scout) return false;
        const c = room.combat;
        const res = Turn.validate({ before: c.board, hand: c.hands[role], after, chips: room.chips, rules: rules(room) });
        if (!res.ok) {
          ev(room, "rejected", { role, reason: res.reason });
          return false;
        }
        c.board = after.map((m) => m.slice());
        c.hands[role] = res.hand;
        for (const id of res.played) {
          c.played.add(id);
        }
        const fresh = new Set(res.played);
        const playedTypes = [];
        for (const m of c.board) {
          if (!m.some((id) => fresh.has(id))) continue;
          const a = Chips.analyse(m.map((id) => room.chips[id]), rules(room));
          if (a.ok) {
            const t = Chips.meldType(a.kind, m.length);
            const used = c.counted[t] = c.counted[t] || [];
            if (m.some((id) => used.includes(id))) continue;
            used.push(...m);
            room.counts[t] = (room.counts[t] || 0) + 1;
            c.counts[t] = (c.counts[t] || 0) + 1;
            playedTypes.push(t);
          }
        }
        if (bossActive(room) === "wither") {
          const lost = [...new Set(playedTypes)].filter((t) => (room.levels[t] || 0) > 0);
          c.withered = c.withered || {};
          for (const t of lost) {
            room.levels[t]--;
            c.withered[t] = (c.withered[t] || 0) + 1;
          }
          if (lost.length) ev(room, "withered", { role, types: lost });
        }
        const prog = { counts: room.counts, at: room.powerAt, combatCounts: c.counts };
        const grew = room.rack.filter((id) => {
          const v = Chips.powerValue(id, prog);
          return v && v.grows && Chips.EFFECTS[id].types.some((t) => playedTypes.includes(t));
        }).map((id) => {
          const v = Chips.powerValue(id, prog);
          return v.x !== void 0 ? { id, x: v.x } : { id, chips: v.chips };
        });
        const before = c.score;
        c.momentum = Math.round((c.momentum + MOMENTUM) * 10) / 10;
        c.score = Math.round(Chips.scoreBoard(c.board.map((m) => m.map((id) => room.chips[id])), rules(room)) * c.momentum);
        for (const m of c.board) {
          const a = Chips.analyse(m.map((id) => room.chips[id]), rules(room));
          const kind = a.kind === "flush" ? m.length >= 5 ? "bigflush" : "flush" : null;
          if (kind && !room.seen.includes(kind)) room.seen.push(kind);
        }
        let polished = 0;
        if (has(room, "polisher")) {
          for (const id of res.played) if (room.rand() < 0.2) {
            room.chips[id].plus = (room.chips[id].plus || 0) + 10;
            polished++;
          }
        }
        ev(room, "scored", { role, score: c.score, gained: c.score - before, played: res.played.length, momentum: c.momentum, grew, polished });
        if (c.score >= c.target) return winCombat(room), true;
        if (c.hands[role].length <= (has(room, "encore") ? 2 : 0) && c.pile.length) {
          const got = c.pile.splice(0, startHand(room) - c.hands[role].length);
          c.hands[role].push(...got);
          ev(room, "refilled", { role, count: got.length });
        } else if (room.mode === "solo" && c.pile.length && c.hands[role].length < maxHand(room)) {
          const got = c.pile.shift();
          c.hands[role].push(got);
          ev(room, "freedraw", { role, chip: got, first: !room.freeDrawSeen });
          room.freeDrawSeen = true;
        }
        nextTurn(room);
        return true;
      }
      function draw(room, role) {
        if (!myTurn(room, role) || room.combat.scout) return false;
        const c = room.combat;
        if (!c.pile.length) {
          lose(room, "The bag is empty");
          return true;
        }
        if (!spendDraw(room)) return true;
        if (bossActive(room) === "miser" && c.drawsLeft > 0) c.drawsLeft--;
        const had = c.hands[role].length;
        const got = c.pile.splice(0, has(room, "sleeves") ? 2 : 1);
        c.hands[role].push(...got);
        const over = Math.max(0, c.hands[role].length - Math.max(had, maxHand(room)));
        const full = over > 0;
        const lost = c.momentum > 1;
        c.momentum = has(room, "steadyhands") ? Math.round((1 + (c.momentum - 1) / 2) * 10) / 10 : 1;
        if (lost) c.score = Math.round(Chips.scoreBoard(c.board.map((m) => m.map((id) => room.chips[id])), rules(room)) * c.momentum);
        ev(room, "drew", { role, chip: got[got.length - 1], chips: got, lostMomentum: lost, momentum: c.momentum, putBack: full, score: c.score });
        if (full) {
          c.putBack = role;
          c.putBackN = over;
        } else nextTurn(room);
        return true;
      }
      function putBack(room, role, id) {
        const c = room.combat;
        if (room.phase !== "combat" || c.putBack !== role) return false;
        const i = c.hands[role].indexOf(id);
        if (i < 0) return false;
        c.hands[role].splice(i, 1);
        c.pile.splice(Math.floor(room.rand() * (c.pile.length + 1)), 0, id);
        ev(room, "putback", { role });
        if (--c.putBackN > 0) return true;
        c.putBack = null;
        nextTurn(room);
        return true;
      }
      function pass(room, role, id) {
        const c = room.combat;
        if (!myTurn(room, role) || room.mode === "solo") return false;
        const to = room.roles.find((r) => r !== role);
        const i = c.hands[role].indexOf(id);
        const free = has(room, "generous") && c.freePassTurn !== c.turnNo;
        if (i < 0 || !free && c.passesLeft <= 0) return false;
        c.hands[role].splice(i, 1);
        c.hands[to].push(id);
        if (free) c.freePassTurn = c.turnNo;
        else c.passesLeft--;
        ev(room, "passed", { role, to });
        return true;
      }
      function recycle(room, role, id) {
        const c = room.combat;
        if (!myTurn(room, role) || !has(room, "recycler") || c.recycled || !c.pile.length) return false;
        const i = c.hands[role].indexOf(id);
        if (i < 0) return false;
        c.hands[role][i] = c.pile.shift();
        c.pile.push(id);
        c.recycled = true;
        ev(room, "recycled", { role });
        return true;
      }
      function useAction(room, role, msg) {
        if (!myTurn(room, role) || !msg) return false;
        const c = room.combat;
        if (c.scout) return false;
        const hand = c.hands[role];
        const ch = room.chips[msg.id];
        if (!ch || !ch.action || !hand.includes(ch.id)) return false;
        const others = (ids) => Array.isArray(ids) && ids.every((x) => x !== ch.id && hand.includes(x)) && new Set(ids).size === ids.length;
        switch (ch.action) {
          case "tutor": {
            const i = c.pile.indexOf(msg.pick);
            if (i < 0) return false;
            hand.push(c.pile.splice(i, 1)[0]);
            break;
          }
          case "scout":
            if (!c.pile.length) return false;
            c.scout = { role, ids: c.pile.slice(0, 5) };
            break;
          case "refresh": {
            const ids = msg.chips;
            if (!others(ids) || ids.length < 1 || ids.length > 3) return false;
            for (const x of ids) hand.splice(hand.indexOf(x), 1);
            for (let k = 0; k < ids.length && c.pile.length; k++) hand.push(c.pile.shift());
            for (const x of ids) c.pile.splice(Math.floor(room.rand() * (c.pile.length + 1)), 0, x);
            break;
          }
          case "stoke":
            c.momentum = Math.round((c.momentum + 0.5) * 10) / 10;
            break;
          case "clone": {
            const t = room.chips[msg.target];
            if (!others([msg.target]) || t.action) return false;
            const copy = newChip(room, { n: t.n, c: t.c, wild: t.wild, enh: t.enh, plus: t.plus || 0, temp: true });
            hand.push(copy.id);
            break;
          }
          default:
            return false;
        }
        hand.splice(hand.indexOf(ch.id), 1);
        const e = ch.enh;
        if (e === "fire") c.momentum = Math.round((c.momentum + 0.5) * 10) / 10;
        if (e === "growth") while (hand.length < maxHand(room) && c.pile.length) hand.push(c.pile.shift());
        c.replayed = c.replayed || [];
        if (e === "replay" && !c.replayed.includes(ch.id)) {
          c.replayed.push(ch.id);
          c.pile.splice(Math.floor(room.rand() * (c.pile.length + 1)), 0, ch.id);
        } else c.used.push(ch.id);
        if (e === "exploding" && hand.length && room.bag.length > minBag(room)) c.explode = role;
        ev(room, "action", { role, action: ch.action, enh: e || null });
        return true;
      }
      function explodePick(room, role, id) {
        const c = room.combat;
        if (room.phase !== "combat" || c.explode !== role) return false;
        if (id !== null && id !== void 0) {
          const hand = c.hands[role];
          if (!hand.includes(id)) return false;
          hand.splice(hand.indexOf(id), 1);
          room.bag = room.bag.filter((x) => x !== id);
          ev(room, "exploded", { role, chip: { ...room.chips[id] } });
        }
        c.explode = null;
        return true;
      }
      function scoutPick(room, role, id) {
        const c = room.combat;
        if (!myTurn(room, role) || !c.scout || c.scout.role !== role || !c.scout.ids.includes(id)) return false;
        c.pile.splice(c.pile.indexOf(id), 1);
        c.hands[role].push(id);
        c.scout = null;
        return true;
      }
      function showHand(room, role) {
        if (room.phase !== "combat" || !room.roles.includes(role)) return false;
        room.watching[role] = !room.watching[role];
        return true;
      }
      function winCombat(room) {
        const c = room.combat;
        c.off = null;
        for (const [t, n] of Object.entries(c.withered || {})) room.levels[t] = (room.levels[t] || 0) + n;
        c.withered = null;
        if (room.blind === 2) room.bossesBeaten++;
        const gold = c.board.flat().filter((id) => room.chips[id].enh === "gold").length;
        const income = {
          // Dining Chair: the Small blind pays no reward
          base: hard(room, "dining") && room.blind === 0 ? 0 : Cat.REWARD[room.blind],
          noReward: hard(room, "dining") && room.blind === 0,
          drawsLeft: c.drawsLeft,
          draws: Cat.drawCoins(c.drawsLeft, has(room, "banker")),
          interest: Cat.interest(room.coins, Cat.interestMax(room.rack)),
          interestMax: Cat.interestMax(room.rack),
          gold: gold * 2
        };
        income.held = room.coins;
        income.total = income.base + income.draws + income.interest + income.gold;
        room.coins += income.total;
        const shattered = has(room, "tempered") ? [] : [...c.played].filter((id) => room.chips[id].enh === "glass" && room.rand() < 0.25);
        if (shattered.length) room.bag = room.bag.filter((id) => !shattered.includes(id));
        room.bag = room.bag.filter((id) => !room.chips[id].timer);
        for (const m of c.board) {
          const a = Chips.analyse(m.map((id) => room.chips[id]), rules(room));
          if (a.ok) {
            const t = Chips.meldType(a.kind, m.length);
            room.scored[t] = (room.scored[t] || 0) + a.value;
          }
        }
        ev(room, "won", { score: c.score, target: c.target, income, shattered: shattered.length, grew: grewThisCombat(room) });
        for (const id of Object.keys(room.glass)) {
          if (--room.glass[id] > 0) continue;
          dropPower(room, id);
          ev(room, "power-broke", { id });
        }
        room.lastCombat = { board: c.board.map((m) => m.map((id) => ({ ...room.chips[id] }))), score: c.score, target: c.target, momentum: c.momentum, income };
        if (!room.endless && room.ante === Cat.TARGETS.length - 1 && room.blind === 2) {
          room.phase = "over";
          room.result = "victory";
          ev(room, "run-over", { result: "victory" });
          return;
        }
        openShop(room);
      }
      function rollPower(room, not = []) {
        const roll = room.rand();
        const tier = roll < 0.6 ? "common" : roll < 0.9 ? "uncommon" : "rare";
        const ok = (p) => !room.rack.includes(p.id) && !not.includes(p.id) && !(p.coop && room.mode === "solo");
        let pool = Cat.POWER.filter((p) => ok(p) && p.rarity === tier);
        if (!pool.length) pool = Cat.POWER.filter(ok);
        return pool.length ? pool[Math.floor(room.rand() * pool.length)].id : null;
      }
      function offerPower(room, n) {
        const out = [];
        for (let k = 0; k < n; k++) {
          const r = room.rand();
          if (r < Cat.LEVELALL_CHANCE) {
            out.push(Cat.LEVELALL.id);
            continue;
          }
          if (r < Cat.LEVELALL_CHANCE + Cat.LEVELUP_CHANCE) {
            out.push(Cat.LEVELUP.id);
            continue;
          }
          const id = rollPower(room, out);
          if (id) out.push(id);
        }
        return out;
      }
      var rollFlags = (room) => ({
        permanent: hard(room, "airline") && room.rand() < Cat.PERMANENT_CHANCE,
        glass: hard(room, "glass") && room.rand() < Cat.GLASS_CHANCE
      });
      var flagsFor = (room, ids) => ids.map((id) => id && id !== Cat.LEVELUP.id && id !== Cat.LEVELALL.id ? rollFlags(room) : {});
      var offerPacks = (room) => [0, 1].map(() => ({ kind: room.rand() < Cat.POWERBAG.chance ? "power" : "chip", big: room.rand() < Cat.BIG_PACK.chance, options: null, taken: false }));
      function addPower(room, id, flags = {}) {
        room.rack.push(id);
        if (flags.permanent) room.permanent.push(id);
        if (flags.glass) room.glass[id] = Cat.GLASS_LIFE;
        if (id === "trophycase") room.trophyAt = room.bossesBeaten;
        if (id === "bigcatch") room.catchAt = room.counts.bigflush || 0;
        if (Chips.EFFECTS[id]) room.powerAt[id] = Chips.EFFECTS[id].types.reduce((a, t) => a + (room.counts[t] || 0), 0);
      }
      var offerEnh = (room) => {
        const pool = Cat.ENHANCEMENTS.filter((e) => !e.rare || room.rand() < Cat.RARE_ENH_CHANCE).map((e) => e.id);
        const pick = (action) => shuffle(room, pool.filter((id) => Cat.enhFits(id, { action }))).slice(0, 2);
        return { enh: pick(false), enhAction: pick(true) };
      };
      var enhFor = (offer, ch) => (ch.action ? offer.enhAction : offer.enh) || [];
      function dropPower(room, id) {
        room.rack = room.rack.filter((x) => x !== id);
        room.permanent = room.permanent.filter((x) => x !== id);
        delete room.glass[id];
        delete room.powerAt[id];
      }
      var offerServices = (room) => {
        const ids = shuffle(room, Cat.SERVICES.filter((x) => !x.rare).map((x) => x.id).filter((id) => !(id === "remove" && bagRule(room, "noRemove")))).slice(0, 2);
        if (ids.length === 2 && room.rand() < Cat.MORPH_CHANCE) ids[1] = "morph";
        return ids.map((id) => ({ id, used: false, deal: shuffle(room, room.bag.slice()).slice(0, serviceDeal(room)), ...id === "enhance" ? offerEnh(room) : {} }));
      };
      function openShop(room) {
        room.shopsOpened++;
        const creative = bagRule(room, "firstShop") === "levelups" && room.shopsOpened === 1;
        const starter = bagRule(room, "starter") && room.shopsOpened === 1 ? { options: bagRule(room, "starter").slice(), taken: false } : null;
        const power = creative ? [Cat.LEVELUP.id, Cat.LEVELUP.id, Cat.LEVELUP.id] : starter ? [] : offerPower(room, 2);
        room.shop = {
          power,
          flags: flagsFor(room, power),
          starter,
          packs: creative ? [] : offerPacks(room),
          services: creative ? [] : offerServices(room),
          rerolls: 0,
          ready: {},
          noReroll: creative,
          freeLevelUps: creative
          // Creative's first shop: its 3 Level Ups are free
        };
        room.phase = "shop";
        room.combat = null;
      }
      var canPay = (room, cost) => room.coins >= Cat.price(cost);
      var pay = (room, cost) => {
        room.coins -= Cat.price(cost);
      };
      function buyPower(room, role, i, type) {
        const s = room.shop;
        if (room.phase !== "shop" || !s.power[i]) return false;
        if (s.power[i] === Cat.LEVELALL.id) {
          if (!canPay(room, Cat.LEVELALL.cost)) return false;
          pay(room, Cat.LEVELALL.cost);
          room.spike++;
          for (const t of Chips.TYPES) room.levels[t] = (room.levels[t] || 0) + 1;
          s.power[i] = null;
          ev(room, "levelup", { role, meld: "all" });
          return true;
        }
        if (s.power[i] === Cat.LEVELUP.id) {
          const cost = s.freeLevelUps ? 0 : Cat.LEVELUP.cost;
          if (!Chips.TYPES.includes(type) || !canPay(room, cost)) return false;
          pay(room, cost);
          if (cost) room.spike++;
          room.levels[type] = (room.levels[type] || 0) + 1;
          s.power[i] = null;
          ev(room, "levelup", { role, meld: type, level: room.levels[type] });
          return true;
        }
        if (room.rack.length >= rackSlots(room)) return false;
        const p = Cat.POWER_BY_ID[s.power[i]];
        if (!canPay(room, p.cost)) return false;
        pay(room, p.cost);
        room.spike++;
        addPower(room, p.id, (s.flags || [])[i]);
        s.power[i] = null;
        ev(room, "bought", { role, id: p.id });
        return true;
      }
      function pickStarter(room, role, k) {
        const st = room.phase === "shop" && room.shop.starter;
        const id = st && !st.taken && st.options[k];
        if (!id || room.rack.length >= rackSlots(room) || room.rack.includes(id)) return false;
        addPower(room, id);
        st.taken = true;
        ev(room, "bought", { role, id });
        return true;
      }
      function sell(room, role, id) {
        if (room.phase !== "shop" || !room.rack.includes(id) || room.permanent.includes(id)) return false;
        dropPower(room, id);
        room.coins += Math.floor(Cat.price(Cat.POWER_BY_ID[id].cost) / 2);
        ev(room, "sold", { role, id });
        return true;
      }
      function newChip(room, props) {
        const ch = { id: room.nextId++, n: null, c: null, wild: false, enh: null, ...props };
        room.chips[ch.id] = ch;
        return ch;
      }
      function openPack(room, role, i) {
        const pk = room.shop && room.shop.packs[i];
        const P = pk && pk.kind === "power" ? Cat.POWERBAG : Cat.PACK;
        const cost = pk && Cat.packCost(P, pk.big);
        if (room.phase !== "shop" || !pk || pk.options || !canPay(room, cost)) return false;
        pay(room, cost);
        const n = pk.big ? Cat.BIG_PACK.options : 3;
        room.spike++;
        if (pk.kind === "power") {
          const ids = [];
          for (let k = 0; k < n; k++) {
            const id = rollPower(room, ids);
            if (id) ids.push(id);
          }
          pk.options = ids.map((id) => ({ power: id, ...rollFlags(room) }));
          return true;
        }
        const enh = shuffle(room, Cat.ENHANCEMENTS.filter((e) => !e.action).map((e) => e.id));
        const pick = (list) => list[Math.floor(room.rand() * list.length)];
        pk.options = Array.from({ length: n }, (_, k) => k).map((k) => {
          const roll = room.rand();
          if (roll < 0.25) return { n: null, c: null, wild: false, enh: null, action: pick(Cat.ACTIONS).id };
          if (roll < 0.35) return { n: null, c: null, wild: true, enh: null };
          return { n: 1 + Math.floor(room.rand() * 13), c: pick(Chips.COLORS), wild: false, enh: enh[k % enh.length] };
        });
        return true;
      }
      function pickPack(room, role, i, k) {
        const pk = room.shop && room.shop.packs[i];
        if (room.phase !== "shop" || !pk || !pk.options || pk.taken || !pk.options[k]) return false;
        if (pk.options[k].power) {
          const id = pk.options[k].power;
          if (room.rack.length >= rackSlots(room) || room.rack.includes(id)) return false;
          addPower(room, id, pk.options[k]);
          pk.taken = true;
          ev(room, "bought", { role, id });
          return true;
        }
        pk.got = pk.got || [];
        if (pk.got.includes(k)) return false;
        const ch = newChip(room, pk.options[k]);
        room.bag.push(ch.id);
        pk.got.push(k);
        if (pk.got.length >= (pk.big ? Cat.BIG_PACK.chipPicks : 1)) pk.taken = true;
        ev(room, "added", { role, chip: ch });
        return true;
      }
      function service(room, role, msg) {
        if (room.phase !== "shop" || !msg) return false;
        const offer = room.shop.services[msg.i];
        if (!offer || offer.used) return false;
        const sv = Cat.SERVICE_BY_ID[offer.id];
        if (sv && sv.id === "morph") return morph(room, role, offer, sv, msg.changes);
        const ch = room.chips[msg.id];
        if (!sv || !ch || !room.bag.includes(ch.id) || !(offer.deal || []).includes(ch.id) || !canPay(room, sv.cost)) return false;
        switch (sv.id) {
          case "remove":
            if (room.bag.length <= minBag(room)) return false;
            room.bag = room.bag.filter((x) => x !== ch.id);
            break;
          // (a copy doesn't keep Starting: no stacking up guaranteed wilds in the opening hand)
          case "duplicate":
            room.bag.push(newChip(room, { n: ch.n, c: ch.c, wild: ch.wild, enh: ch.enh === "starting" ? null : ch.enh, action: ch.action, plus: ch.plus || 0 }).id);
            break;
          case "enhance":
            if (!enhFor(offer, ch).includes(msg.arg)) return false;
            if (!Cat.enhFits(msg.arg, ch)) return false;
            ch.enh = msg.arg;
            break;
          default:
            return false;
        }
        pay(room, sv.cost);
        room.spike++;
        offer.used = true;
        ev(room, "service", { role, kind: sv.id, chip: { ...ch }, enh: sv.id === "enhance" ? msg.arg : null });
        return true;
      }
      function morph(room, role, offer, sv, changes) {
        if (!changes || typeof changes !== "object" || !canPay(room, sv.cost)) return false;
        const list = Object.entries(changes).map(([id, dir]) => [Number(id), dir]);
        if (!list.length || list.some(([id, dir]) => dir !== 1 && dir !== -1 || !offer.deal.includes(id) || !room.bag.includes(id))) return false;
        const chips = list.map(([id, dir]) => {
          const ch = room.chips[id], now = Cat.morphed(ch, dir);
          for (const k of Object.keys(ch)) delete ch[k];
          Object.assign(ch, now);
          return { ...ch };
        });
        pay(room, sv.cost);
        room.spike++;
        offer.used = true;
        ev(room, "service", { role, kind: "morph", chip: chips[0], chips });
        return true;
      }
      function reroll(room, role) {
        if (room.phase !== "shop" || room.shop.noReroll) return false;
        const cost = Cat.REROLL.cost + room.shop.rerolls;
        if (!canPay(room, cost)) return false;
        pay(room, cost);
        room.shop.rerolls++;
        room.shop.power = room.shop.starter ? [] : offerPower(room, 2);
        room.shop.flags = flagsFor(room, room.shop.power);
        room.shop.services = offerServices(room);
        room.shop.packs = room.shop.packs.length ? offerPacks(room).map((p, i) => room.shop.packs[i] && room.shop.packs[i].options && !room.shop.packs[i].taken ? room.shop.packs[i] : p) : [];
        return true;
      }
      function grewThisCombat(room) {
        const c = room.combat;
        const prog = { counts: room.counts, at: room.powerAt, combatCounts: c.counts };
        return room.rack.map((id) => {
          const e = Chips.EFFECTS[id], v = Chips.powerValue(id, prog);
          if (!e || !v || !v.grows) return null;
          const n = e.types.reduce((a, t) => a + (c.counts[t] || 0), 0);
          if (!n) return null;
          if (v.x !== void 0) return { id, x: v.x, by: Math.round((e.x || e.cx) * n * 100) / 100 };
          return { id, chips: v.chips, by: (e.grow || e.cgrow) * n };
        }).filter(Boolean);
      }
      function next(room, role) {
        if (room.phase !== "shop" || !room.roles.includes(role)) return false;
        room.shop.ready[role] = true;
        if (present(room).every((r) => room.shop.ready[r] || room.players[r].bot)) {
          room.blind++;
          if (room.blind > 2) {
            room.blind = 0;
            room.ante++;
          }
          while (room.bosses.length <= room.ante) room.bosses.push(Cat.BOSSES[Math.floor(room.rand() * Cat.BOSSES.length)].id);
          startCombat(room);
        }
        return true;
      }
      function goEndless(room, role) {
        if (room.phase !== "over" || room.result !== "victory" || !room.roles.includes(role)) return false;
        room.endless = true;
        room.result = null;
        ev(room, "endless", { role });
        openShop(room);
        return true;
      }
      function join(room, socketId, token = null) {
        for (const r of room.roles) if (room.players[r].socketId === socketId) return r;
        const mine = token && room.roles.find((r) => room.players[r].token === token);
        if (mine) {
          room.players[mine].socketId = socketId;
          return mine;
        }
        const free = room.roles.find((r) => !room.players[r].socketId);
        if (!free) return null;
        room.players[free].socketId = socketId;
        room.players[free].token = token;
        if (room.players[free].bot) {
          room.players[free].bot = false;
          ev(room, "ai", { on: false, role: free, why: "joined" });
        }
        return free;
      }
      function setBot(room, role, on) {
        if (room.mode !== "coop" || !room.roles.includes(role) || !room.players[role].socketId) return false;
        const other = room.roles.find((r) => r !== role);
        const p = room.players[other];
        if (on) {
          if (p.socketId || p.bot) return false;
          p.bot = true;
        } else {
          if (!p.bot) return false;
          p.bot = false;
          const c = room.combat;
          if (room.phase === "combat") {
            while (c.putBack === other) putBack(room, other, c.hands[other][c.hands[other].length - 1]);
            if (c.turn === other) c.turn = role;
          }
        }
        ev(room, "ai", { on, role: other });
        return true;
      }
      function botDue(room) {
        const c = room.combat;
        if (room.phase !== "combat" || !c || c.scout || c.explode) return null;
        const r = c.putBack || c.turn;
        return room.players[r] && room.players[r].bot ? r : null;
      }
      function botAct(room) {
        const r = botDue(room);
        if (!r) return false;
        const c = room.combat;
        const keep = room.undo;
        const pile = c.pile.slice();
        let ok;
        if (c.putBack === r) ok = putBack(room, r, Bot.putBackChoice(c.hands[r], room.chips, rules(room)));
        else {
          const move = Bot.plan(c.board, c.hands[r], room.chips, rules(room));
          ok = move && endTurn(room, r, move.board) || draw(room, r);
        }
        room.undo = room.phase === "combat" && room.combat === c && samePile(pile, c.pile) ? keep : null;
        return ok;
      }
      var NOT_SAVED = /* @__PURE__ */ new Set(["players", "events", "rand", "undo", "watching"]);
      function saveState(room) {
        const s = {};
        for (const k of Object.keys(room)) if (!NOT_SAVED.has(k)) s[k] = room[k];
        return { state: structuredClone(s), rng: room.rand.save() };
      }
      var samePile = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);
      function record(room, role, fn) {
        const before = room.phase === "combat" && room.combat ? saveState(room) : null;
        const ok = fn();
        if (!ok) return ok;
        const c = room.combat;
        room.undo = before && room.phase === "combat" && room.combatNo === before.state.combatNo && samePile(before.state.combat.pile, c.pile) ? { role, ...before } : null;
        return ok;
      }
      function clearing(room, fn) {
        const ok = fn();
        if (ok) room.undo = null;
        return ok;
      }
      function undo(room, role) {
        const u = room.undo;
        if (!u || !room.roles.includes(role) || room.phase !== "combat" || room.combatNo !== u.state.combatNo) return false;
        for (const k of Object.keys(u.state)) room[k] = u.state[k];
        room.rand.load(u.rng);
        room.undo = null;
        ev(room, "undone", { role, by: u.role });
        return true;
      }
      function leave(room, socketId) {
        for (const r of room.roles) {
          if (room.players[r].socketId !== socketId) continue;
          room.players[r].socketId = null;
          const c = room.combat;
          while (room.phase === "combat" && c.putBack === r) putBack(room, r, c.hands[r][c.hands[r].length - 1]);
        }
        if (room.phase === "combat" && !seated(room, room.combat.turn)) {
          const here = present(room);
          if (here.length) room.combat.turn = here[0];
        }
      }
      var isEmpty = (room) => room.roles.every((r) => !room.players[r].socketId);
      function takeEvents(room) {
        const e = room.events;
        room.events = [];
        return e;
      }
      function snapshot(room, role) {
        const chip = (id) => ({ ...room.chips[id] });
        const c = room.combat;
        const out = {
          v: PROTOCOL,
          mode: room.mode,
          roles: room.roles,
          me: role,
          present: present(room),
          bots: room.roles.filter((r) => room.players[r].bot),
          phase: room.phase,
          result: room.result,
          ante: room.ante,
          blind: room.blind,
          antes: Cat.TARGETS.length,
          endless: !!room.endless,
          canUndo: !!(room.undo && room.roles.includes(role) && room.phase === "combat"),
          bosses: room.bosses,
          boss: bossActive(room),
          seen: room.seen.slice(),
          coins: room.coins,
          rack: room.rack.slice(),
          bagSize: room.bag.length,
          bagType: room.bagType,
          diff: room.diff,
          rackSlots: rackSlots(room),
          permanent: room.permanent.slice(),
          glass: { ...room.glass },
          spike: room.spike,
          minBag: minBag(room),
          levels: { ...room.levels },
          counts: { ...room.counts },
          scored: { ...room.scored },
          powerAt: { ...room.powerAt },
          trophies: has(room, "trophycase") ? trophies(room) : 0,
          catches: has(room, "bigcatch") ? catches(room) : 0,
          last: room.phase !== "combat" ? room.lastCombat || null : null,
          bag: room.bag.map(chip)
          // the full bag (every chip the team owns, in play or not)
        };
        if (c) {
          const partner = room.roles.find((r) => r !== role);
          const seePartner = partner && room.watching[role];
          out.combat = {
            target: c.target,
            score: c.score,
            momentum: c.momentum,
            drawsLeft: c.drawsLeft,
            drawsMax: c.drawsMax,
            turn: c.turn,
            turnNo: c.turnNo,
            passesLeft: c.passesLeft,
            freePass: has(room, "generous") && c.freePassTurn !== c.turnNo,
            pileCount: c.pile.length,
            board: c.board.map((m) => m.map(chip)),
            hand: role && c.hands[role] ? c.hands[role].map(chip) : [],
            shown: !!(role && room.watching[role]),
            partner: partner ? { role: partner, count: c.hands[partner].length, hand: seePartner ? c.hands[partner].map(chip) : null } : null,
            peek: has(room, "peek") ? c.pile.slice(0, 3).map(chip) : null,
            // what's left in the bag (sorted, never in order): for Tutor, and to plan with
            left: c.pile.map(chip).sort((a, b) => (a.action ? 1 : 0) - (b.action ? 1 : 0) || a.wild - b.wild || String(a.c).localeCompare(String(b.c)) || a.n - b.n),
            scout: c.scout && c.scout.role === role ? c.scout.ids.map(chip) : null,
            explode: c.explode === role,
            putBack: c.putBack,
            maxHand: maxHand(room),
            counts: { ...c.counts },
            off: c.off || null,
            putBackN: c.putBackN || 0,
            sleeves: has(room, "sleeves"),
            drawCost: bossActive(room) === "miser" ? 2 : 1,
            canRecycle: has(room, "recycler") && !c.recycled
          };
        }
        if (room.shop) {
          out.shop = { ...JSON.parse(JSON.stringify(room.shop)), rerollCost: Cat.price(Cat.REROLL.cost + room.shop.rerolls) };
        }
        return out;
      }
      module.exports = {
        PROTOCOL,
        ROLES,
        HAND,
        MAX_HAND,
        minBag,
        MOMENTUM,
        createRoom,
        startCombat,
        join,
        leave,
        isEmpty,
        takeEvents,
        snapshot,
        rules,
        goEndless,
        addPower,
        rackSlots,
        record,
        clearing,
        undo,
        setBot,
        botDue,
        botAct,
        endTurn,
        draw,
        putBack,
        pass,
        recycle,
        showHand,
        useAction,
        scoutPick,
        explodePick,
        winCombat,
        buyPower,
        pickStarter,
        sell,
        openPack,
        pickPack,
        service,
        reroll,
        next
      };
    }
  });

  // games/rummy-club/server/host.js
  var require_host = __commonJS({
    "games/rummy-club/server/host.js"(exports, module) {
      var game = require_room();
      var Cat = require_catalogue();
      var GAME = "rummy";
      var MAX_MSGS_PER_S = 30;
      var ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
      var BOT_DELAY_MS = 1100;
      function createHost(opts = {}) {
        const {
          dev = false,
          keepEmptyMs = 30 * 60 * 1e3,
          maxRooms = 200,
          canCreate = () => true,
          claim = () => {
          },
          release = () => {
          },
          makeRoom = (code, msg) => game.createRoom(code, { mode: msg.mode === "solo" ? "solo" : "coop", bag: Cat.BAG_BY_ID[msg.bag] ? msg.bag : "classic", diff: Number(msg.diff) | 0 }),
          onSync = null,
          log = (where, e) => console.error(`[${GAME}] ${where}:`, e)
        } = opts;
        const rooms = /* @__PURE__ */ new Map();
        const conns = /* @__PURE__ */ new Map();
        function sync(entry) {
          const s = entry.state;
          const events = game.takeEvents(s);
          for (const [cid, role] of entry.sockets) {
            const c = conns.get(cid);
            if (!c) continue;
            for (const e of events) c.emit("event", e);
            c.emit("state", game.snapshot(s, role));
          }
          if (onSync) {
            try {
              onSync(entry);
            } catch (e) {
              log("onSync", e);
            }
          }
          scheduleBot(entry);
        }
        function scheduleBot(entry) {
          if (entry.botTimer || !entry.sockets.size || !game.botDue(entry.state)) return;
          entry.botTimer = setTimeout(() => {
            entry.botTimer = null;
            try {
              if (game.botAct(entry.state)) sync(entry);
            } catch (e) {
              log("bot", e);
            }
          }, BOT_DELAY_MS);
        }
        const toOthers = (entry, cid, name, data) => {
          for (const other of entry.sockets.keys()) if (other !== cid) {
            const c = conns.get(other);
            if (c) c.emit(name, data);
          }
        };
        function connect(socket) {
          conns.set(socket.id, socket);
          let entry = null, role = null;
          let msgs = 0, windowStart = Date.now();
          const allow = () => {
            const now = Date.now();
            if (now - windowStart > 1e3) {
              windowStart = now;
              msgs = 0;
            }
            return ++msgs <= MAX_MSGS_PER_S;
          };
          const on = (name, fn) => socket.on(name, (...args) => {
            if (!entry || !allow()) return;
            try {
              fn(...args);
              sync(entry);
            } catch (e) {
              log(name, e);
            }
          });
          socket.on("join", (msg) => {
            try {
              if (entry) return;
              if (!msg || msg.v !== game.PROTOCOL) return socket.emit("reload", "A new version is out");
              const code = String(msg.code || "").toUpperCase();
              if (!ROOM_CODE_RE.test(code)) return socket.emit("error-msg", "Invalid room code");
              let e = rooms.get(code);
              if (!e) {
                if (!canCreate(code)) return socket.emit("error-msg", "No game with that code");
                if (rooms.size >= maxRooms) return socket.emit("error-msg", "The server is busy. Try again soon");
                claim(code);
                e = { state: makeRoom(code, msg), sockets: /* @__PURE__ */ new Map() };
                rooms.set(code, e);
              }
              entry = e;
              clearTimeout(entry.emptyTimer);
              const token = typeof msg.token === "string" && /^[\w-]{8,64}$/.test(msg.token) ? msg.token : null;
              role = game.join(entry.state, socket.id, token);
              if (role) for (const [cid, r] of entry.sockets) {
                if (r !== role || cid === socket.id) continue;
                entry.sockets.delete(cid);
                const old = conns.get(cid);
                if (old) old.kick("You're playing this game in another tab");
              }
              entry.sockets.set(socket.id, role);
              socket.emit("joined", { code, role, mode: entry.state.mode, dev, protocol: game.PROTOCOL });
              game.takeEvents(entry.state);
              sync(entry);
            } catch (e) {
              log("join", e);
            }
          });
          const mine = (fn) => (...args) => {
            if (role) fn(...args);
          };
          const rec = (fn) => () => game.record(entry.state, role, fn);
          const clr = (fn) => () => game.clearing(entry.state, fn);
          on("end-turn", mine((board) => rec(() => game.endTurn(entry.state, role, board))()));
          on("draw", mine(() => clr(() => game.draw(entry.state, role))()));
          on("put-back", mine((id) => clr(() => game.putBack(entry.state, role, id))()));
          on("pass", mine((id) => rec(() => game.pass(entry.state, role, id))()));
          on("recycle", mine((id) => clr(() => game.recycle(entry.state, role, id))()));
          on("undo", mine(() => game.undo(entry.state, role)));
          on("ai", mine((on2) => game.setBot(entry.state, role, !!on2)));
          on("show", mine(() => game.showHand(entry.state, role)));
          on("use", mine((m) => {
            const ch = m && entry.state.chips[m.id];
            (ch && ch.enh === "growth" ? clr : rec)(() => game.useAction(entry.state, role, m))();
          }));
          on("scout-pick", mine((id) => clr(() => game.scoutPick(entry.state, role, id))()));
          on("explode", mine((id) => rec(() => game.explodePick(entry.state, role, id === null ? null : Number(id)))()));
          on("buy", mine((m) => m && typeof m === "object" ? game.buyPower(entry.state, role, m.i, m.type) : game.buyPower(entry.state, role, m)));
          on("sell", mine((id) => game.sell(entry.state, role, id)));
          on("starter", mine((k) => game.pickStarter(entry.state, role, Number(k))));
          on("open-pack", mine((i) => game.openPack(entry.state, role, i)));
          on("pick-pack", mine((m) => m && game.pickPack(entry.state, role, m.i, m.k)));
          on("service", mine((m) => game.service(entry.state, role, m)));
          on("reroll", mine(() => game.reroll(entry.state, role)));
          on("next", mine(() => game.next(entry.state, role)));
          on("endless", mine(() => game.goEndless(entry.state, role)));
          on("newrun", mine(() => {
            if (entry.state.phase !== "over") return;
            const old = entry.state;
            entry.state = game.createRoom(old.code, { mode: old.mode, bag: old.bagType, diff: old.diff });
            for (const r of entry.state.roles) if (old.players[r]) Object.assign(entry.state.players[r], { socketId: old.players[r].socketId, token: old.players[r].token, bot: old.players[r].bot });
            entry.state.watching = { ...old.watching };
          }));
          socket.on("shop-focus", (slot) => {
            if (!entry || !role || !allow() || entry.state.phase !== "shop") return;
            if (slot !== null && !/^(power|pack|svc)[01]$/.test(String(slot))) return;
            toOthers(entry, socket.id, "shop-focus", { role, slot });
          });
          socket.on("preview", (board) => {
            if (!entry || !role || !allow() || !Array.isArray(board)) return;
            const s = entry.state;
            if (s.phase !== "combat" || s.combat.turn !== role) return;
            const ok = /* @__PURE__ */ new Set([...s.combat.board.flat(), ...s.combat.hands[role]]);
            const melds = board.filter(Array.isArray).map((m) => m.filter((id) => ok.has(id)).map((id) => ({ ...s.chips[id] })));
            toOthers(entry, socket.id, "preview", { role, board: melds });
          });
          on("dev-win", mine(() => {
            if (dev && entry.state.phase === "combat") game.winCombat(entry.state);
          }));
          on("dev-coins", mine(() => {
            if (dev) entry.state.coins += 50;
          }));
          on("dev-power", mine((id) => {
            const s = entry.state;
            if (dev && Cat.POWER_BY_ID[id] && !s.rack.includes(id)) {
              game.addPower(s, id);
              s.events.push({ type: "bought", role, id });
            }
          }));
          socket.on("disconnect", () => {
            conns.delete(socket.id);
            try {
              if (!entry) return;
              game.leave(entry.state, socket.id);
              entry.sockets.delete(socket.id);
              sync(entry);
              if (game.isEmpty(entry.state)) {
                const e = entry, code = entry.state.code;
                clearTimeout(e.emptyTimer);
                e.emptyTimer = setTimeout(() => {
                  if (rooms.get(code) !== e || e.sockets.size) return;
                  clearTimeout(e.botTimer);
                  rooms.delete(code);
                  release(code);
                }, keepEmptyMs);
              }
            } catch (e) {
              log("disconnect", e);
            }
          });
        }
        const stop = () => {
          for (const e of rooms.values()) {
            clearTimeout(e.botTimer);
            clearTimeout(e.emptyTimer);
          }
        };
        return { connect, rooms, stop, sync };
      }
      module.exports = { createHost, GAME };
    }
  });

  // games/rummy-club/pages/save.js
  var require_save = __commonJS({
    "games/rummy-club/pages/save.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory();
        else root.RCSave = factory();
      })(typeof self !== "undefined" ? self : exports, () => {
        const RUN = "rc-run", WINS = "rc-wins";
        const store = () => {
          try {
            return self.localStorage;
          } catch {
            return null;
          }
        };
        const read = (key) => {
          try {
            const s = store();
            return s ? JSON.parse(s.getItem(key) || "null") : null;
          } catch {
            return null;
          }
        };
        const write = (key, v) => {
          try {
            const s = store();
            if (s) s.setItem(key, JSON.stringify(v));
          } catch {
          }
        };
        const remove = (key) => {
          try {
            const s = store();
            if (s) s.removeItem(key);
          } catch {
          }
        };
        const wins = () => read(WINS) || {};
        function recordWin(bag, diff) {
          const w = wins();
          if ((w[bag] ?? -1) >= diff) return;
          w[bag] = diff;
          write(WINS, w);
        }
        const highestUnlocked = (bag, levels) => Math.min(levels - 1, (wins()[bag] ?? -1) + 1);
        const unlocked = (bag, diff, levels) => diff <= highestUnlocked(bag, levels);
        const OPEN_BAGS = 3;
        function bagUnlocked(bags, bag) {
          const i = bags.indexOf(bag);
          if (i < 0) return false;
          if (i < OPEN_BAGS) return true;
          return wins()[bags[i - 1]] !== void 0;
        }
        const SKIP = /* @__PURE__ */ new Set(["players", "events", "rand", "undo"]);
        const replacer = (k, v) => v instanceof Set ? { __set: [...v] } : v;
        const reviver = (k, v) => v && typeof v === "object" && Array.isArray(v.__set) ? new Set(v.__set) : v;
        function saveRun(protocol, room) {
          const state = {};
          for (const k of Object.keys(room)) if (!SKIP.has(k)) state[k] = room[k];
          try {
            const s = store();
            if (s) s.setItem(RUN, JSON.stringify({ v: protocol, at: Date.now(), rng: room.rand.save(), state }, replacer));
          } catch {
          }
        }
        function loadRun(game, code) {
          let saved = null;
          try {
            const s = store();
            saved = s && JSON.parse(s.getItem(RUN) || "null", reviver);
          } catch {
            saved = null;
          }
          if (!saved || saved.v !== game.PROTOCOL || !saved.state) return null;
          const room = game.createRoom(code, { mode: "solo", bag: saved.state.bagType, diff: saved.state.diff });
          Object.assign(room, saved.state, { code });
          room.rand.load(saved.rng);
          room.events = [];
          for (const r of room.roles) room.players[r] = { socketId: null };
          return room;
        }
        function runSummary() {
          const s = read(RUN);
          if (!s || !s.state) return null;
          return { v: s.v, bag: s.state.bagType, diff: s.state.diff, ante: s.state.ante, blind: s.state.blind, phase: s.state.phase, at: s.at };
        }
        const clearRun = () => remove(RUN);
        return { recordWin, highestUnlocked, unlocked, bagUnlocked, wins, saveRun, loadRun, runSummary, clearRun };
      });
    }
  });

  // games/rummy-club/pages/local.js
  var require_local = __commonJS({
    "games/rummy-club/pages/local.js"() {
      var { createHost } = require_host();
      var game = require_room();
      var Cat = require_catalogue();
      var Save = require_save();
      var params = new URLSearchParams(location.search);
      var resume = params.get("resume") === "1";
      function makeRoom(code, msg) {
        if (resume) {
          const saved = Save.loadRun(game, code);
          if (saved) return saved;
        }
        const ids = Cat.BAGS.map((b) => b.id);
        const bag = Cat.BAG_BY_ID[msg.bag] && Save.bagUnlocked(ids, msg.bag) ? msg.bag : "classic";
        const diff = Math.min(Number(msg.diff) | 0, Save.highestUnlocked(bag, Cat.DIFFICULTIES.length));
        return game.createRoom(code, { mode: "solo", bag, diff });
      }
      function onSync(entry) {
        const s = entry.state;
        if (s.phase === "over" && s.result === "victory") Save.recordWin(s.bagType, s.diff);
        if (s.phase === "over" && s.result === "defeat") Save.clearRun();
        else Save.saveRun(game.PROTOCOL, s);
      }
      var host = createHost({ dev: true, makeRoom, onSync, log: (where, e) => console.error(`[rummy] ${where}:`, e) });
      var nextId = 1;
      function io() {
        const clientHandlers = {}, hostHandlers = {};
        const later = (fn) => setTimeout(fn, 0);
        const id = `local-${nextId++}`;
        const socket = {
          connected: false,
          on(name, fn) {
            (clientHandlers[name] = clientHandlers[name] || []).push(fn);
            return socket;
          },
          emit(name, data) {
            later(() => {
              const fn = hostHandlers[name];
              if (fn) fn(data);
            });
            return socket;
          },
          disconnect() {
            socket.connected = false;
            later(() => hostHandlers.disconnect && hostHandlers.disconnect());
          }
        };
        host.connect({
          id,
          emit: (name, data) => later(() => {
            for (const fn of clientHandlers[name] || []) fn(data);
          }),
          on: (name, fn) => {
            hostHandlers[name] = fn;
          },
          kick: () => {
          }
        });
        later(() => {
          socket.connected = true;
          for (const fn of clientHandlers.connect || []) fn();
        });
        return socket;
      }
      self.io = io;
      self.RC_LOCAL = true;
    }
  });
  require_local();
})();
