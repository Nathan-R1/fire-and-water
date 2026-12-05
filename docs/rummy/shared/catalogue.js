// Rummy Club's catalogue: power strings, enhancements, bosses, shop services, and the run's
// targets. Shared by server (rules) and client (names, icons). Prices are all 0 for now:
// `cost` is the placeholder to switch on later.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RCCatalogue = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const PRICES_ON = true; // false: everything in the shop costs 0 (for testing)
  const price = (cost) => (PRICES_ON ? cost : 0);

  const POWER = [
    { id: 'redhot', rarity: 'common', cost: 6, icon: '🟥', name: 'Red Hot', desc: 'Red runs are worth ×2.' },
    { id: 'bluemoon', rarity: 'common', cost: 6, icon: '🟦', name: 'Blue Moon', desc: 'Blue runs are worth ×2.' },
    { id: 'yellowbelly', rarity: 'common', cost: 6, icon: '🟨', name: 'Yellow Belly', desc: 'Yellow runs are worth ×2.' },
    { id: 'blacktie', rarity: 'common', cost: 6, icon: '⬛', name: 'Black Tie', desc: 'Black runs are worth ×2.' },
    { id: 'highroller', rarity: 'common', cost: 3, icon: '🎩', name: 'High Roller', desc: 'A meld made only of 11s, 12s and 13s (wilds count too): +10 points.' },
    { id: 'sleeves', rarity: 'common', cost: 4, icon: '🪄', name: 'Chips up Sleeves', desc: 'Every draw gives you 2 chips (for the one draw).' },
    { id: 'banker', rarity: 'common', cost: 4, icon: '🏦', name: 'Banker', desc: '+1 coin for every unused draw when you win (on top of the usual +1 per 2).' },
    { id: 'peek', rarity: 'common', cost: 2, icon: '👀', name: 'Peek', desc: 'See the top 3 chips of the bag.' },
    { id: 'generous', coop: true, rarity: 'common', cost: 2, icon: '🤝', name: 'Generous', desc: 'Your first pass each turn is free (it doesn\'t use up the 2 a combat).' },
    { id: 'longarm', rarity: 'uncommon', cost: 6, icon: '📏', name: 'Long Arm', desc: 'Runs can skip one number: 4-5-7-8 is a run of 4.' },
    { id: 'lucky7', rarity: 'uncommon', cost: 6, icon: '7️⃣', name: 'Lucky Seven', desc: '7s are wild (still worth 7).' },
    { id: 'wraparound', rarity: 'uncommon', cost: 6, icon: '🔁', name: 'Wraparound', desc: 'Runs can wrap 13 → 1.' },
    { id: 'colorblind', rarity: 'uncommon', cost: 6, icon: '🎨', name: 'Colour Blind', desc: 'Sets may repeat one colour.' },
    { id: 'recycler', rarity: 'uncommon', cost: 5, icon: '♻', name: 'Recycler', desc: 'Once per combat, swap a chip in your hand for the top of the bag (no draw spent).' },
    { id: 'secondwind', rarity: 'uncommon', cost: 6, icon: '💨', name: 'Second Wind', desc: 'The first time you run out of draws in a combat, get 2 more.' },
    { id: 'rainbow', rarity: 'rare', cost: 8, icon: '🌈', name: 'Rainbow', desc: 'A set of all 4 colours is worth ×2.' },
    { id: 'multiplier', rarity: 'rare', cost: 8, icon: '✖', name: 'Multiplier', desc: 'The whole board is worth ×1.25.' },
    { id: 'dealerserror', rarity: 'rare', cost: 8, icon: '🃏', name: 'Dealer\'s Error', desc: 'Boss rules don\'t apply.' },
    // +5 mult to one meld type
    { id: 'shorthop', rarity: 'common', cost: 5, icon: '🐇', name: 'Short Hop', desc: 'Runs of 3: +5 mult.' },
    { id: 'threekind', rarity: 'common', cost: 5, icon: '🎲', name: 'Three of a Kind', desc: 'Sets of 3: +5 mult.' },
    { id: 'flushfund', rarity: 'common', cost: 4, icon: '💧', name: 'Flush Fund', desc: 'Flushes (3–4): +5 mult.' },
    // +mult to every meld, while the table is a certain way
    { id: 'twoup', rarity: 'common', cost: 3, icon: '✌', name: 'Two Up', desc: '+2 mult to every meld.' },
    { id: 'packedhouse', rarity: 'common', cost: 4, icon: '🏘', name: 'Packed House', desc: '+5 mult to every meld while there are 6 or more melds on the board.' },
    { id: 'quiettable', rarity: 'common', cost: 4, icon: '🪑', name: 'Quiet Table', desc: '+5 mult to every meld while there are fewer than 4 melds on the board.' },
    { id: 'roomtospare', rarity: 'common', cost: 4, icon: '🔲', name: 'Room to Spare', desc: '+5 mult to every meld while you have a free power string slot.' },
    { id: 'natural', rarity: 'common', cost: 4, icon: '🌿', name: 'Natural', desc: '+5 mult to every meld while there are no wilds on the board.' },
    { id: 'blackhand', rarity: 'uncommon', cost: 5, icon: '♠', name: 'Black Hand', desc: '+10 mult to every meld while your hand holds only black chips (bricks and action chips don\'t count).' },
    { id: 'lightload', rarity: 'uncommon', cost: 5, icon: '🪶', name: 'Light Load', desc: '+10 mult to every meld while you hold fewer than 5 chips.' },
    { id: 'stockpile', rarity: 'uncommon', cost: 5, icon: '📦', name: 'Stockpile', desc: '+2 mult to every meld, +2 more for every 10 chips on the board.' },
    { id: 'lonewolf', rarity: 'uncommon', cost: 5, icon: '🐺', name: 'Lone Wolf', desc: '+10 mult to every meld while there are 2 or fewer melds on the board.' },
    { id: 'pennies', rarity: 'common', cost: 4, icon: '🪙', name: 'Pennies', desc: '+2 mult to every meld for each 1 on the board (wilds don\'t count).' },
    { id: 'moneytalks', rarity: 'uncommon', cost: 6, icon: '💵', name: 'Money Talks', desc: '+1 point to every meld for every coin you have.' },
    { id: 'piggybank', rarity: 'uncommon', cost: 6, icon: '🐷', name: 'Piggy Bank', desc: 'Interest can reach +10 when you win (from 50 coins held), not just +5.' },
    { id: 'heavypockets', rarity: 'common', cost: 4, icon: '⚖', name: 'Heavy Pockets', desc: '+5 mult to every meld while the chips in your hand add up to 30 points or more.' },
    // × the board, growing with one meld type
    { id: 'hopscotch', rarity: 'rare', cost: 7, icon: '🦘', name: 'Hopscotch', desc: '×1 board mult, +0.1 for every run of 3 you play from now on.' },
    { id: 'staircase', rarity: 'rare', cost: 7, icon: '🏗', name: 'Staircase', desc: '×1 board mult, +0.1 for every run of 4 you play from now on.' },
    { id: 'marathon', rarity: 'rare', cost: 7, icon: '🏃', name: 'Marathon', desc: '×1 board mult, +0.1 for every run of 5 or more you play from now on.' },
    { id: 'triplets', rarity: 'rare', cost: 7, icon: '👯', name: 'Triplets', desc: '×1 board mult, +0.1 for every set of 3 you play from now on.' },
    { id: 'quads', rarity: 'rare', cost: 7, icon: '🎯', name: 'Quads', desc: '×1 board mult, +0.1 for every set of 4 you play from now on.' },
    { id: 'tidepool', rarity: 'rare', cost: 6, icon: '🐚', name: 'Tidepool', desc: '×1 board mult, +0.2 for every flush (3–4) you play from now on.' },
    { id: 'tsunami', rarity: 'rare', cost: 6, icon: '🌀', name: 'Tsunami', desc: '×1 board mult, +0.5 for every new big flush (5–6) you play from now on (chips already in one this combat don\'t make a new one).' },
    // grow during a combat, back to the start for the next
    { id: 'pogo', rarity: 'uncommon', cost: 5, icon: '🪀', name: 'Pogo', desc: '×1 board mult, +0.2 for every run of 3 you play this combat (back to ×1 each combat).' },
    { id: 'escalator', rarity: 'uncommon', cost: 5, icon: '🛗', name: 'Escalator', desc: '×1 board mult, +0.2 for every run of 4 you play this combat (back to ×1 each combat).' },
    { id: 'express', rarity: 'uncommon', cost: 5, icon: '🚄', name: 'Express', desc: '×1 board mult, +0.5 for every run of 5 or more you play this combat (back to ×1 each combat).' },
    { id: 'triad', rarity: 'uncommon', cost: 5, icon: '🔺', name: 'Triad', desc: 'Sets of 3: +20 points, +10 more for every set of 3 you play this combat (back to +20 each combat).' },
    { id: 'quartet', rarity: 'uncommon', cost: 5, icon: '🎻', name: 'Quartet', desc: 'Sets of 4: +20 points, +10 more for every set of 4 you play this combat (back to +20 each combat).' },
    { id: 'ripple', rarity: 'uncommon', cost: 4, icon: '🫧', name: 'Ripple', desc: 'Flushes (3–4): +20 points, +10 more for every flush you play this combat (back to +20 each combat).' },
    { id: 'deluge', rarity: 'uncommon', cost: 4, icon: '⛈', name: 'Deluge', desc: 'Big flushes (5–6): +20 points, +100 more for every big flush you play this combat (back to +20 each combat).' },
    // getting more out of the bag and the hand
    { id: 'spotlight', rarity: 'rare', cost: 8, icon: '🔦', name: 'Spotlight', desc: 'Every enhanced chip counts as Starting: dealt into the opening hands.' },
    { id: 'polisher', rarity: 'uncommon', cost: 6, icon: '🧽', name: 'Polisher', desc: 'Each chip you play has a 1 in 5 chance to gain +10 points for good.' },
    { id: 'tempered', rarity: 'common', cost: 3, icon: '🧱', name: 'Tempered', desc: 'Glass never shatters.' },
    { id: 'biggrip', rarity: 'uncommon', cost: 5, icon: '🧤', name: 'Big Grip', desc: 'Your max hand is 2 bigger (17).' },
    { id: 'openhouse', rarity: 'uncommon', cost: 5, icon: '🏠', name: 'Open House', desc: 'Your max hand is 1 bigger for every meld on the board.' },
    { id: 'deeppockets', rarity: 'common', cost: 4, icon: '👖', name: 'Deep Pockets', desc: 'Your max hand is 6 bigger, but every combat has 6 fewer draws (at least 1 left).' },
    { id: 'trophycase', rarity: 'uncommon', cost: 6, icon: '🏆', name: 'Trophy Case', desc: 'Your starting hand and max hand grow by 1 for every boss beaten from now on.' },
    { id: 'bigcatch', rarity: 'uncommon', cost: 6, icon: '🎣', name: 'Big Catch', desc: 'Your max hand grows by 1 for every new big flush played from now on (+0 to start; lasts the run).' },
    { id: 'encore', rarity: 'uncommon', cost: 7, icon: '🎤', name: 'Encore', desc: 'The free fresh hand comes when you\'re down to 2 chips or fewer, not just 0.' },
    { id: 'crowd', rarity: 'uncommon', cost: 8, icon: '👥', name: 'Crowd', desc: '×1 board mult, +0.1 for every meld on the board.' },
    { id: 'steadyhands', rarity: 'uncommon', cost: 5, icon: '🧘', name: 'Steady Hands', desc: 'A draw halves your Momentum\'s gain instead of resetting it.' },
    // chips
    { id: 'tenner', rarity: 'common', cost: 4, icon: '🔟', name: 'Tenner', desc: '+10 points to every meld.' },
    { id: 'runchips', rarity: 'common', cost: 4, icon: '🏎', name: 'Fast Lane', desc: '+20 points to every run.' },
    { id: 'setchips', rarity: 'common', cost: 4, icon: '🔢', name: 'Matching Set', desc: '+20 points to every set.' },
    { id: 'runner', rarity: 'uncommon', cost: 7, icon: '👟', name: 'Runner', desc: '+1 point to every run, growing by +5 for every run you play from now on.' },
    { id: 'collector', rarity: 'uncommon', cost: 7, icon: '🧲', name: 'Collector', desc: '+1 point to every set, growing by +5 for every set you play from now on.' },
  ];

  const ENHANCEMENTS = [
    { id: 'bonus', icon: '+', name: 'Bonus', desc: '+20 points in the meld it\'s in.' },
    { id: 'mult', icon: '×', name: 'Mult', desc: '+5 mult for the meld it\'s in.' },
    { id: 'gold', icon: '$', name: 'Gold', desc: '+2 coins if it\'s on the board when you win the combat.' },
    { id: 'glass', icon: '◇', name: 'Glass', desc: 'Counts as any colour, and ×2 mult for the meld it\'s in. 1 in 4 chance it shatters after a combat it was played in.' },
    { id: 'plastic', icon: '▢', name: 'Plastic', desc: 'Counts as any colour.' },
    { id: 'starting', icon: '⭐', name: 'Starting', desc: 'Always dealt into your or your partner\'s opening hand (a random pick if there are more than fit).' },
    // for action chips only (action: true); rare ones come up less often in Enhance
    { id: 'replay', action: true, icon: '↺', name: 'Replay', desc: 'Action chips only. The first time you use it in a combat, it goes back into the bag instead of being used up.' },
    { id: 'fire', action: true, icon: '♨', name: 'Fire', desc: 'Action chips only. +0.5 Momentum when you use it.' },
    { id: 'exploding', action: true, rare: true, icon: '💥', name: 'Exploding', desc: 'Action chips only. When you use it, pick a chip in your hand to take out of your bag for good.' },
    { id: 'growth', action: true, rare: true, icon: '🌱', name: 'Growth', desc: 'Action chips only. When you use it, draw until your hand is full (no draws spent, Momentum kept).' },
  ];
  // an enhancement fits a chip: Starting fits any; the action ones only action chips; the rest only the others
  const enhFits = (enhId, ch) => enhId === 'starting' || !!(ENHANCEMENTS.find((e) => e.id === enhId) || {}).action === !!(ch && ch.action);
  const RARE_ENH_CHANCE = 0.3; // a rare enhancement is in the running for an Enhance offer this often

  // Action chips: in the bag like any chip; played on their own from your hand (tap, then
  // Use) for an effect. Using one doesn't end your turn, spend a draw or count as your
  // turn's play, and it's used up for this combat only (back in the bag for the next).
  const ACTIONS = [
    { id: 'tutor', cost: 5, icon: '🔎', name: 'Tutor', desc: 'Pick any chip left in the bag and take it into your hand.' },
    { id: 'scout', cost: 4, icon: '🔭', name: 'Scout', desc: 'Look at the top 5 chips of the bag and take 1.' },
    { id: 'refresh', cost: 3, icon: '🔄', name: 'Refresh', desc: 'Put up to 3 chips from your hand back in the bag and draw that many. Select them with it, then Use.' },
    { id: 'stoke', cost: 4, icon: '🔥', name: 'Stoke', desc: '+0.5 Momentum.' },
    { id: 'clone', cost: 5, icon: '🪞', name: 'Clone', desc: 'A copy of a chip in your hand, for this combat only. Select the chip with it, then Use.' },
  ];

  // Bosses: the normal ones turn up at Antes 1–3; the final ones (final: true, the build
  // breakers) only at the last ante; endless draws from either.
  // short: the few words in the top bar (hold the name for the whole rule)
  const BOSSES = [
    { id: 'miser', icon: '💰', name: 'The Miser', short: 'Draws cost 2', desc: 'Every draw costs 2 draws.' },
    { id: 'purist', icon: '🚫', name: 'The Purist', short: 'No wilds', desc: 'Wilds can\'t be played.' },
    { id: 'longway', icon: '🛤', name: 'The Long Way', short: 'Runs of 4+', desc: 'Runs must be 4 or more.' },
    { id: 'splitter', icon: '✂', name: 'The Splitter', short: 'No sets', desc: 'No sets (flushes and runs still count).' },
    { id: 'tax', icon: '🧾', name: 'The Tax', short: 'Every 3rd turn costs a draw', desc: 'Every 3rd turn costs a draw, even if you play.' },
    { id: 'heartbreaker', final: true, icon: '💔', name: 'The Heartbreaker', short: 'A power string off each turn', desc: 'Each turn, one random power string is switched off.' },
    { id: 'wither', final: true, icon: '🥀', name: 'The Wither', short: 'Played types lose a level', desc: 'Every meld type you play loses a level until this combat is over.' },
    { id: 'grindstone', final: true, icon: '🪨', name: 'The Grindstone', short: 'Half type mult and points', desc: 'Every meld type\'s mult and bonus points are halved (the chips\' own points still count in full).' },
    { id: 'stopsign', icon: '🛑', name: 'The Stop Sign', short: 'Red chips: 0 points', desc: 'Red chips are worth 0 points.' },
    { id: 'coldshoulder', icon: '🧊', name: 'The Cold Shoulder', short: 'Blue chips: 0 points', desc: 'Blue chips are worth 0 points.' },
    { id: 'coward', icon: '🐔', name: 'The Coward', short: 'Yellow chips: 0 points', desc: 'Yellow chips are worth 0 points.' },
    { id: 'blackout', icon: '🌑', name: 'The Blackout', short: 'Black chips: 0 points', desc: 'Black chips are worth 0 points.' },
  ];

  const SERVICES = [
    { id: 'remove', cost: 3, icon: '🗑', name: 'Remove', desc: 'Take a chip out of the bag for good.' },
    { id: 'duplicate', cost: 5, icon: '⧉', name: 'Duplicate', desc: 'Add a copy of a chip (it doesn\'t copy Starting).' },
    { id: 'enhance', cost: 5, icon: '✨', name: 'Enhance', desc: 'Give a chip an enhancement (choose 1 of 2).' },
    { id: 'morph', rare: true, cost: 6, icon: '🧬', name: 'Morph', desc: 'Raise or lower any of the chips dealt by 1. Numbers wrap (13 ↔ 1); bricks, wilds and action chips step along brick, wild, Scout, Tutor, Refresh, Stoke, Clone (and round again).' },
  ];
  // Morph: a rare service, in place of the second service this often
  const MORPH_CHANCE = 0.1;
  // the special chips' ladder for Morph (after Clone comes brick again)
  const MORPH_LADDER = ['brick', 'wild', 'scout', 'tutor', 'refresh', 'stoke', 'clone'];
  const morphStep = (ch) => (ch.brick ? 'brick' : ch.wild ? 'wild' : ch.action || null);
  // a chip raised (dir 1) or lowered (dir -1) by Morph: its new kind, keeping enhancements that
  // still fit it, Polisher's points and Timer. Returns a new chip object (same id).
  function morphed(ch, dir) {
    const out = { ...ch };
    const step = morphStep(ch);
    if (!step) { out.n = ((ch.n - 1 + dir + 13) % 13) + 1; return out; }
    const L = MORPH_LADDER, next = L[(L.indexOf(step) + dir + L.length) % L.length];
    delete out.brick; delete out.action;
    out.wild = next === 'wild'; out.n = null; out.c = null;
    if (next === 'brick') out.brick = true;
    else if (next !== 'wild') out.action = next;
    if (out.enh && !enhFits(out.enh, out)) out.enh = null;
    return out;
  }
  // Level Up: a shop offer (1 in 4 power string slots), not a power string. Pick a meld
  // type: it's worth +1 mult and +20 points for the rest of the run. Stacks.
  const LEVELUP = { id: 'levelup', cost: 5, icon: '⬆', name: 'Level Up', desc: 'Pick a meld type: +1 mult and +20 points for it, for the rest of the run. You can level the same type again and again.' };
  const LEVELUP_CHANCE = 0.25;
  // Level Up All: a rare shop offer (1 in 20 power string slots): every meld type +1 level.
  const LEVELALL = { id: 'levelall', cost: 8, icon: '⏫', name: 'Level Up All', desc: 'Every meld type levels up by 1: +1 mult and +20 points each, for the rest of the run.' };
  const LEVELALL_CHANCE = 0.05;
  const PACK = { cost: 4, name: 'Chip Pack', icon: '🎁', desc: 'Pick 1 of 3 special chips to add to the bag.' };
  // Starting bags, picked when hosting. Contents are built in chips.js (startingBag).
  // Starting bags, picked when hosting. Contents are built in chips.js (startingBag); the
  // rest of a bag's rules: rack (power string slots), draws (per combat), coins (to start),
  // maxHand, noRemove (no Remove in any shop), firstShop ('levelups': 3 Level Ups, nothing else),
  // starter (the first shop's power string row is one free pack of exactly these: pick 1).
  const BAGS = [
    { id: 'classic', icon: '🎒', name: 'Classic', desc: '1–13 in each of 4 colours, and 2 wilds (54 chips).' },
    { id: 'big', icon: '🧳', name: 'Big Bag', desc: 'Two of everything and 2 wilds (106 chips): flushes possible, each chip rarer. Max hand 18.', maxHand: 18 },
    { id: 'wild', icon: '🃏', name: 'Wild Bag', desc: 'Classic and 4 more wilds (58 chips): easy melds, but a wild is only 1 point.' },
    { id: 'black', icon: '🖤', name: 'Black Bag', desc: 'Black and blue only, two of each, no wilds, 2 bricks (54 chips). Starts with 🎨 Colour Blind, so sets are possible. Only 4 power string slots.', rack: 4, power: 'colorblind' },
    { id: 'court', icon: '👑', name: 'Court', desc: '7–13 only, two of each colour, and 2 wilds (58 chips): big points, fewer runs.' },
    { id: 'gilded', icon: '✨', name: 'Gilded', desc: 'Classic, with 8 random chips already enhanced.' },
    { id: 'gold', icon: '💰', name: 'Gold', desc: 'Classic, and you start with 10 coins.', coins: 10 },
    { id: 'powerhouse', icon: '⚡', name: 'Powerhouse', desc: 'Classic, 6 power string slots, but only 6 draws a combat.', rack: 6, draws: 6 },
    { id: 'creative', icon: '🖌', name: 'Creative', desc: 'Classic and 2 bricks (56 chips). The first shop is 3 free Level Ups and nothing else; no shop ever offers Remove.', noRemove: true, firstShop: 'levelups' },
    { id: 'splattered', icon: '🎨', name: 'Splattered', desc: '54 chips, each one of 53 kinds at random (any number and colour, or a wild): no two runs alike. The first shop has a free pick: 📏 Long Arm or 🎨 Colour Blind. Its Starting wild is on a ⏲ Timer: gone after the first combat.', starter: ['longarm', 'colorblind'] },
  ];
  // A brick: a dud chip. It takes a place in your hand and can't go in any meld (put it back,
  // pass it, Refresh it away, or Remove it from the bag).
  // a chip on a Timer: taken out of the bag for good when its combat ends
  const TIMER = { icon: '⏲', name: 'Timer', desc: 'Gone for good from your bag when this combat ends.' };
  const BRICK = { icon: '🧱', name: 'Brick', desc: 'A dud: it takes up a place in your hand and can\'t be played in any meld. Put it back when your hand is full, pass it, Refresh it, or Remove it in the shop.' };

  // Difficulty, picked when hosting. Each level adds its rule to every level above it.
  const DIFFICULTIES = [
    { id: 'sofa', icon: '🛋', name: 'Sofa', desc: 'No modifiers.' },
    { id: 'dining', icon: '🪑', name: 'Dining Chair', desc: 'The Small blind pays no reward (unused draws, interest and gold still pay).' },
    { id: 'lawn', icon: '🏖', name: 'Lawn Chair', desc: 'Targets grow faster: the final boss needs 10,000.' },
    { id: 'airline', icon: '💺', name: 'Airline Seat', desc: 'Power strings have a 1 in 4 chance to come permanent: they can\'t be sold.' },
    { id: 'brickwall', icon: '🧱', name: 'Brick Wall', desc: 'You start with 2 bricks in the bag.' },
    { id: 'glass', icon: '🥂', name: 'Glass', desc: 'Power strings have a 1 in 4 chance to come glass: they break after 3 combats.' },
    { id: 'spike', icon: '💎', name: 'Diamond Spike', desc: 'Everything you buy costs a draw in the next combat (you keep at least 1).' },
  ];
  const DIFF = Object.fromEntries(DIFFICULTIES.map((d, i) => [d.id, i])); // id -> level (0 Sofa … 6 Diamond Spike)
  const atLeast = (diff, id) => (diff || 0) >= DIFF[id];
  // interest when you win: +1 coin for every 5 you hold, at most +5 (from 25 held)
  const INTEREST = { per: 5, max: 5 };
  // (Piggy Bank: at most +10, from 50 held)
  const PIGGY_MAX = 10;
  const interestMax = (rack = []) => (rack.includes('piggybank') ? PIGGY_MAX : INTEREST.max);
  const interest = (coins, max = INTEREST.max) => Math.min(max, Math.floor(Math.max(0, coins) / INTEREST.per));
  const LAWN_FINAL = 10000;           // Lawn Chair: the final boss's target
  const PERMANENT_CHANCE = 0.25;      // Airline Seat
  const GLASS_CHANCE = 0.25, GLASS_LIFE = 3; // Glass
  const POWERBAG = { cost: 5, chance: 0.2, name: 'Power Pack', icon: '🔋', desc: 'Pick 1 of 3 power strings (rolled like the shop\'s: common, uncommon, rare). Needs a free slot.' };
  // either kind of pack can come Big (1 in 10): 5 to choose from instead of 3, for 1.5 × the price
  const BIG_PACK = { chance: 0.1, options: 5, price: 1.5, chipPicks: 2 }; // a Big Chip Pack: pick 2 of the 5
  const packCost = (P, big) => (big ? Math.round(P.cost * BIG_PACK.price) : P.cost);
  const REROLL = { cost: 2 };
  // a bag's starter pack (see BAGS' starter): free, in the first shop's power string row
  const STARTER = { name: 'Starter pack', icon: '🎁', desc: 'Free: pick one of these power strings to start the run with.' };
  // each service deals this many random chips (more with a bigger max hand) from the bag to pick from (Balatro-style), the
  // same deal however often you open it; a reroll deals again
  const SERVICE_DEAL = 14;

  // 4 antes × (Small, Big, Boss): target scores and draws per combat.
  const BLINDS = ['Small', 'Big', 'Boss'];
  const TARGETS = [[300, 450, 600], [750, 1050, 1350], [1650, 2100, 2550], [3000, 3750, 4500]];
  // Endless (after the final boss): each ante's boss is the final boss × 10 for the first,
  // × 500 three antes later, growing evenly in between (× 50^(1/3) ≈ 3.68 an ante);
  // Small and Big keep the last ante's shares of the boss (2/3, 5/6). 3 significant figures.
  const ENDLESS = { first: 10, later: 500, over: 3 };
  const nice = (n) => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 2)); return Math.round(n / p) * p; };
  // diff: Lawn Chair and up scale every target, evenly by ante, so the final boss is 10,000
  function target(ante, blind, diff = 0) {
    const last = TARGETS[TARGETS.length - 1];
    const lawn = atLeast(diff, 'lawn') ? Math.pow(LAWN_FINAL / last[2], Math.min(ante, TARGETS.length - 1) / (TARGETS.length - 1)) : 1;
    if (ante < TARGETS.length) return lawn === 1 ? TARGETS[ante][blind] : nice(TARGETS[ante][blind] * lawn);
    const k = ante - TARGETS.length; // 0 for the first endless ante
    const x = ENDLESS.first * Math.pow(ENDLESS.later / ENDLESS.first, k / ENDLESS.over);
    return nice(last[2] * x * (last[blind] / last[2]) * lawn);
  }
  const drawsFor = (ante) => DRAWS[Math.min(ante, DRAWS.length - 1)];
  const DRAWS = [12, 11, 10, 8];
  const REWARD = [3, 4, 5];
  // unused draws when you win: +1 coin per 2 (Banker: +1 more per draw)
  const drawCoins = (left, banker) => Math.floor(left / 2) + (banker ? left : 0);

  const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
  return {
    PRICES_ON, price, SERVICE_DEAL, STARTER, POWER, LEVELUP, LEVELUP_CHANCE, LEVELALL, LEVELALL_CHANCE, ENHANCEMENTS, enhFits, RARE_ENH_CHANCE, ACTIONS, BOSSES, MORPH_CHANCE, MORPH_LADDER, morphed, ACTION_BY_ID: byId(ACTIONS), SERVICES, PACK, POWERBAG, BIG_PACK, packCost, BAGS, BAG_BY_ID: byId(BAGS), BRICK, TIMER,
    DIFFICULTIES, DIFF, atLeast, INTEREST, interest, interestMax, LAWN_FINAL, PERMANENT_CHANCE, GLASS_CHANCE, GLASS_LIFE, REROLL, BLINDS, TARGETS, target, drawsFor, DRAWS, REWARD, drawCoins,
    POWER_BY_ID: byId(POWER), ENH_BY_ID: byId(ENHANCEMENTS), BOSS_BY_ID: byId(BOSSES), SERVICE_BY_ID: byId(SERVICES),
    RACK_SLOTS: 5,
  };
});
