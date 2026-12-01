// Rummy Club's catalogue: power strings, enhancements, bosses, shop services, and the run's
// targets. Shared by server (rules) and client (names, icons). Prices are all 0 for now:
// `cost` is the placeholder to switch on later.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RCCatalogue = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const PRICES_ON = false; // everything in the shop costs 0 until prices are set
  const price = (cost) => (PRICES_ON ? cost : 0);

  const POWER = [
    { id: 'redhot', rarity: 'common', cost: 5, icon: '🟥', name: 'Red Hot', desc: 'Red runs are worth ×2.' },
    { id: 'bluemoon', rarity: 'common', cost: 5, icon: '🟦', name: 'Blue Moon', desc: 'Blue runs are worth ×2.' },
    { id: 'yellowbelly', rarity: 'common', cost: 5, icon: '🟨', name: 'Yellow Belly', desc: 'Yellow runs are worth ×2.' },
    { id: 'blacktie', rarity: 'common', cost: 5, icon: '⬛', name: 'Black Tie', desc: 'Black runs are worth ×2.' },
    { id: 'highroller', rarity: 'common', cost: 4, icon: '🎩', name: 'High Roller', desc: 'A meld made only of 11s, 12s and 13s (wilds count too): +10 points.' },
    { id: 'hothand', rarity: 'common', cost: 4, icon: '🔥', name: 'Hot Hand', desc: 'The first draw each combat is free.' },
    { id: 'banker', rarity: 'common', cost: 4, icon: '🏦', name: 'Banker', desc: '+1 extra coin per unused draw.' },
    { id: 'peek', rarity: 'common', cost: 3, icon: '👀', name: 'Peek', desc: 'See the top 3 chips of the bag.' },
    { id: 'generous', rarity: 'common', cost: 3, icon: '🤝', name: 'Generous', desc: 'Passing a chip to your partner is unlimited.' },
    { id: 'longarm', rarity: 'uncommon', cost: 6, icon: '📏', name: 'Long Arm', desc: 'Runs can skip one number: 4-5-7-8 is a run of 4.' },
    { id: 'lucky7', rarity: 'uncommon', cost: 6, icon: '7️⃣', name: 'Lucky Seven', desc: '7s are wild (still worth 7).' },
    { id: 'wraparound', rarity: 'uncommon', cost: 6, icon: '🔁', name: 'Wraparound', desc: 'Runs can wrap 13 → 1.' },
    { id: 'colorblind', rarity: 'uncommon', cost: 6, icon: '🎨', name: 'Colour Blind', desc: 'Sets may repeat one colour.' },
    { id: 'recycler', rarity: 'uncommon', cost: 5, icon: '♻', name: 'Recycler', desc: 'Once per combat, swap a chip in your hand for the top of the bag (no draw spent).' },
    { id: 'secondwind', rarity: 'uncommon', cost: 6, icon: '💨', name: 'Second Wind', desc: 'The first time you run out of draws in a combat, get 2 more.' },
    { id: 'rainbow', rarity: 'rare', cost: 8, icon: '🌈', name: 'Rainbow', desc: 'A set of all 4 colours is worth ×2.' },
    { id: 'multiplier', rarity: 'rare', cost: 10, icon: '✖', name: 'Multiplier', desc: 'The whole board is worth ×1.25.' },
    { id: 'dealerserror', rarity: 'rare', cost: 8, icon: '🃏', name: 'Dealer\'s Error', desc: 'Boss rules don\'t apply.' },
    // +5 mult to one meld type
    { id: 'shorthop', rarity: 'common', cost: 5, icon: '🐇', name: 'Short Hop', desc: 'Runs of 3: +5 mult.' },
    { id: 'foursteps', rarity: 'common', cost: 5, icon: '🪜', name: 'Four Steps', desc: 'Runs of 4: +5 mult.' },
    { id: 'longroad', rarity: 'common', cost: 5, icon: '🛣', name: 'Long Road', desc: 'Runs of 5 or more: +5 mult.' },
    { id: 'threekind', rarity: 'common', cost: 5, icon: '🎲', name: 'Three of a Kind', desc: 'Sets of 3: +5 mult.' },
    { id: 'fourkind', rarity: 'common', cost: 5, icon: '🍀', name: 'Four of a Kind', desc: 'Sets of 4: +5 mult.' },
    { id: 'flushfund', rarity: 'common', cost: 5, icon: '💧', name: 'Flush Fund', desc: 'Flushes (3–4): +5 mult.' },
    { id: 'flood', rarity: 'common', cost: 5, icon: '🌊', name: 'Flood', desc: 'Big flushes (5–6): +5 mult.' },
    // × the board, growing with one meld type
    { id: 'hopscotch', rarity: 'rare', cost: 8, icon: '🦘', name: 'Hopscotch', desc: '×1 board mult, +0.1 for every run of 3 you play from now on.' },
    { id: 'staircase', rarity: 'rare', cost: 8, icon: '🏗', name: 'Staircase', desc: '×1 board mult, +0.1 for every run of 4 you play from now on.' },
    { id: 'marathon', rarity: 'rare', cost: 8, icon: '🏃', name: 'Marathon', desc: '×1 board mult, +0.1 for every run of 5 or more you play from now on.' },
    { id: 'triplets', rarity: 'rare', cost: 8, icon: '👯', name: 'Triplets', desc: '×1 board mult, +0.1 for every set of 3 you play from now on.' },
    { id: 'quads', rarity: 'rare', cost: 8, icon: '🎯', name: 'Quads', desc: '×1 board mult, +0.1 for every set of 4 you play from now on.' },
    { id: 'tidepool', rarity: 'rare', cost: 8, icon: '🐚', name: 'Tidepool', desc: '×1 board mult, +0.2 for every flush (3–4) you play from now on.' },
    { id: 'tsunami', rarity: 'rare', cost: 8, icon: '🌀', name: 'Tsunami', desc: '×1 board mult, +0.5 for every new big flush (5–6) you play from now on (chips already in one this combat don\'t make a new one).' },
    // grow during a combat, back to the start for the next
    { id: 'pogo', rarity: 'uncommon', cost: 5, icon: '🪀', name: 'Pogo', desc: '×1 board mult, +0.2 for every run of 3 you play this combat (back to ×1 each combat).' },
    { id: 'escalator', rarity: 'uncommon', cost: 5, icon: '🛗', name: 'Escalator', desc: '×1 board mult, +0.2 for every run of 4 you play this combat (back to ×1 each combat).' },
    { id: 'express', rarity: 'uncommon', cost: 5, icon: '🚄', name: 'Express', desc: '×1 board mult, +0.5 for every run of 5 or more you play this combat (back to ×1 each combat).' },
    { id: 'triad', rarity: 'uncommon', cost: 5, icon: '🔺', name: 'Triad', desc: 'Sets of 3: +20 points, +10 more for every set of 3 you play this combat (back to +20 each combat).' },
    { id: 'quartet', rarity: 'uncommon', cost: 5, icon: '🎻', name: 'Quartet', desc: 'Sets of 4: +20 points, +10 more for every set of 4 you play this combat (back to +20 each combat).' },
    { id: 'ripple', rarity: 'uncommon', cost: 5, icon: '🫧', name: 'Ripple', desc: 'Flushes (3–4): +20 points, +10 more for every flush you play this combat (back to +20 each combat).' },
    { id: 'deluge', rarity: 'uncommon', cost: 5, icon: '⛈', name: 'Deluge', desc: 'Big flushes (5–6): +20 points, +100 more for every big flush you play this combat (back to +20 each combat).' },
    // getting more out of the bag and the hand
    { id: 'spotlight', rarity: 'rare', cost: 8, icon: '🔦', name: 'Spotlight', desc: 'Every enhanced chip counts as Starting: dealt into the opening hands.' },
    { id: 'polisher', rarity: 'uncommon', cost: 6, icon: '🧽', name: 'Polisher', desc: 'Each chip you play has a 1 in 5 chance to gain +10 points for good.' },
    { id: 'tempered', rarity: 'common', cost: 4, icon: '🧱', name: 'Tempered', desc: 'Glass never shatters.' },
    { id: 'biggrip', rarity: 'uncommon', cost: 5, icon: '🧤', name: 'Big Grip', desc: 'Your max hand is 2 bigger (17).' },
    { id: 'encore', rarity: 'uncommon', cost: 6, icon: '🎤', name: 'Encore', desc: 'The free fresh hand comes when you\'re down to 2 chips or fewer, not just 0.' },
    { id: 'crowd', rarity: 'uncommon', cost: 6, icon: '👥', name: 'Crowd', desc: '×1 board mult, +0.1 for every meld on the board.' },
    { id: 'steadyhands', rarity: 'uncommon', cost: 5, icon: '🧘', name: 'Steady Hands', desc: 'A draw halves your Momentum\'s gain instead of resetting it.' },
    // chips
    { id: 'tenner', rarity: 'common', cost: 4, icon: '🔟', name: 'Tenner', desc: '+10 points to every meld.' },
    { id: 'runchips', rarity: 'common', cost: 4, icon: '➡', name: 'Fast Lane', desc: '+20 points to every run.' },
    { id: 'setchips', rarity: 'common', cost: 4, icon: '🔢', name: 'Matching Set', desc: '+20 points to every set.' },
    { id: 'runner', rarity: 'uncommon', cost: 6, icon: '👟', name: 'Runner', desc: '+1 point to every run, growing by +5 for every run you play from now on.' },
    { id: 'collector', rarity: 'uncommon', cost: 6, icon: '🧲', name: 'Collector', desc: '+1 point to every set, growing by +5 for every set you play from now on.' },
  ];

  const ENHANCEMENTS = [
    { id: 'bonus', icon: '+', name: 'Bonus', desc: '+20 points in the meld it\'s in.' },
    { id: 'mult', icon: '×', name: 'Mult', desc: '+5 mult for the meld it\'s in.' },
    { id: 'gold', icon: '$', name: 'Gold', desc: '+2 coins if it\'s on the board when you win the combat.' },
    { id: 'glass', icon: '◇', name: 'Glass', desc: 'Counts as any colour, and ×2 mult for the meld it\'s in. 1 in 4 chance it shatters after a combat it was played in.' },
    { id: 'plastic', icon: '▢', name: 'Plastic', desc: 'Counts as any colour.' },
    { id: 'starting', icon: '⭐', name: 'Starting', desc: 'Always dealt into your or your partner\'s opening hand (a random pick if there are more than fit).' },
  ];

  // Action chips: in the bag like any chip; played on their own from your hand (tap, then
  // Use) for an effect. Using one doesn't end your turn, spend a draw or count as your
  // turn's play, and it's used up for this combat only (back in the bag for the next).
  const ACTIONS = [
    { id: 'tutor', cost: 5, icon: '🔎', name: 'Tutor', desc: 'Pick any chip left in the bag and take it into your hand.' },
    { id: 'scout', cost: 4, icon: '🔭', name: 'Scout', desc: 'Look at the top 5 chips of the bag and take 1.' },
    { id: 'refresh', cost: 3, icon: '🔄', name: 'Refresh', desc: 'Put up to 3 chips from your hand back in the bag and draw that many. Select them with it, then Use.' },
    { id: 'stoke', cost: 4, icon: '🔥', name: 'Stoke', desc: '+0.3 Momentum.' },
    { id: 'clone', cost: 5, icon: '🪞', name: 'Clone', desc: 'A copy of a chip in your hand, for this combat only. Select the chip with it, then Use.' },
  ];

  const BOSSES = [
    { id: 'miser', icon: '💰', name: 'The Miser', desc: 'Every draw costs 2 draws.' },
    { id: 'purist', icon: '🚫', name: 'The Purist', desc: 'Wilds can\'t be played.' },
    { id: 'longway', icon: '🛤', name: 'The Long Way', desc: 'Runs must be 4 or more.' },
    { id: 'splitter', icon: '✂', name: 'The Splitter', desc: 'No sets: runs only.' },
    { id: 'tax', icon: '🧾', name: 'The Tax', desc: 'Every 3rd turn costs a draw, even if you play.' },
    { id: 'leveller', icon: '📉', name: 'The Leveller', desc: 'Every meld\'s mult is at most ×N, N growing with the ante (the target ÷ 300: ×2, ×5, ×9, ×15).' },
  ];

  const SERVICES = [
    { id: 'remove', cost: 3, icon: '🗑', name: 'Remove', desc: 'Take a chip out of the bag for good.' },
    { id: 'duplicate', cost: 5, icon: '⧉', name: 'Duplicate', desc: 'Add a copy of a chip.' },
    { id: 'enhance', cost: 4, icon: '✨', name: 'Enhance', desc: 'Give a chip an enhancement (choose 1 of 2).' },
  ];
  // Level Up: a shop offer (1 in 4 power string slots), not a power string. Pick a meld
  // type: it's worth +1 mult and +20 points for the rest of the run. Stacks.
  const LEVELUP = { id: 'levelup', cost: 3, icon: '⬆', name: 'Level Up', desc: 'Pick a meld type: +1 mult and +20 points for it, for the rest of the run. You can level the same type again and again.' };
  const LEVELUP_CHANCE = 0.25;
  const PACK = { cost: 4, name: 'Chip Pack', icon: '🎁', desc: 'Pick 1 of 3 special chips to add to the bag.' };
  // Starting bags, picked when hosting. Contents are built in chips.js (startingBag).
  const BAGS = [
    { id: 'classic', icon: '🎒', name: 'Classic', desc: '1–13 in each of 4 colours, and 2 wilds (54 chips).' },
    { id: 'big', icon: '🧳', name: 'Big Bag', desc: 'Two of everything, and 2 wilds (106 chips): flushes possible, each chip rarer.' },
    { id: 'wild', icon: '🃏', name: 'Wild Bag', desc: 'Classic and 4 more wilds (58 chips): easy melds, but a wild is only 1 point.' },
    { id: 'twotone', icon: '🎨', name: 'Two-Tone', desc: 'Red and blue only, two of each, and 2 wilds (54 chips): no sets, runs and flushes only.' },
    { id: 'black', icon: '🖤', name: 'Black Bag', desc: 'Black and blue only, two of each, and 2 wilds (54 chips): no sets, runs and flushes only.' },
    { id: 'court', icon: '👑', name: 'Court', desc: '7–13 only, two of each colour, and 2 wilds (58 chips): big points, fewer runs.' },
    { id: 'gilded', icon: '✨', name: 'Gilded', desc: 'Classic, with 8 random chips already enhanced.' },
  ];
  const POWERBAG = { cost: 6, chance: 0.2, name: 'Power Bag', icon: '🧿', desc: 'Pick 1 of 3 power strings (rolled like the shop\'s: common, uncommon, rare). Needs a free slot.' };
  const REROLL = { cost: 2 };

  // 4 antes × (Small, Big, Boss): target scores and draws per combat.
  const BLINDS = ['Small', 'Big', 'Boss'];
  // The Leveller's mult cap: about 10 melds of ~30 chips to reach the target
  const levellerCap = (target) => Math.max(1, Math.round(target / 300));
  const TARGETS = [[300, 450, 600], [750, 1050, 1350], [1650, 2100, 2550], [3000, 3750, 4500]];
  // Endless (after the final boss): each ante's boss is the final boss × 10 for the first,
  // × 500 three antes later, growing evenly in between (× 50^(1/3) ≈ 3.68 an ante);
  // Small and Big keep the last ante's shares of the boss (2/3, 5/6). 3 significant figures.
  const ENDLESS = { first: 10, later: 500, over: 3 };
  const nice = (n) => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 2)); return Math.round(n / p) * p; };
  function target(ante, blind) {
    if (ante < TARGETS.length) return TARGETS[ante][blind];
    const last = TARGETS[TARGETS.length - 1], k = ante - TARGETS.length; // 0 for the first endless ante
    const x = ENDLESS.first * Math.pow(ENDLESS.later / ENDLESS.first, k / ENDLESS.over);
    return nice(last[2] * x * (last[blind] / last[2]));
  }
  const drawsFor = (ante) => DRAWS[Math.min(ante, DRAWS.length - 1)];
  const DRAWS = [12, 11, 10, 8];
  const REWARD = [3, 4, 5];

  const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
  return {
    PRICES_ON, price, levellerCap, POWER, LEVELUP, LEVELUP_CHANCE, ENHANCEMENTS, ACTIONS, BOSSES, ACTION_BY_ID: byId(ACTIONS), SERVICES, PACK, POWERBAG, BAGS, BAG_BY_ID: byId(BAGS), REROLL, BLINDS, TARGETS, target, drawsFor, DRAWS, REWARD,
    POWER_BY_ID: byId(POWER), ENH_BY_ID: byId(ENHANCEMENTS), BOSS_BY_ID: byId(BOSSES), SERVICE_BY_ID: byId(SERVICES),
    RACK_SLOTS: 5,
  };
});
