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
    { id: 'bighands', rarity: 'common', cost: 5, icon: '✋', name: 'Big Hands', desc: 'Sets of 4 are worth ×8 instead of ×6.' },
    { id: 'highroller', rarity: 'common', cost: 4, icon: '🎩', name: 'High Roller', desc: 'Melds made only of 10s and up are worth +10.' },
    { id: 'hothand', rarity: 'common', cost: 4, icon: '🔥', name: 'Hot Hand', desc: 'The first draw each combat is free.' },
    { id: 'banker', rarity: 'common', cost: 4, icon: '🏦', name: 'Banker', desc: '+1 extra coin per unused draw.' },
    { id: 'peek', rarity: 'common', cost: 3, icon: '👀', name: 'Peek', desc: 'See the top 3 chips of the bag.' },
    { id: 'generous', rarity: 'common', cost: 3, icon: '🤝', name: 'Generous', desc: 'Passing a chip to your partner is unlimited.' },
    { id: 'longarm', rarity: 'uncommon', cost: 6, icon: '📏', name: 'Long Arm', desc: 'Runs of 5 or more are worth × (length + 2).' },
    { id: 'lucky7', rarity: 'uncommon', cost: 6, icon: '7️⃣', name: 'Lucky Seven', desc: '7s are wild (still worth 7).' },
    { id: 'wraparound', rarity: 'uncommon', cost: 6, icon: '🔁', name: 'Wraparound', desc: 'Runs can wrap 13 → 1.' },
    { id: 'colorblind', rarity: 'uncommon', cost: 6, icon: '🎨', name: 'Colour Blind', desc: 'Sets may repeat one colour.' },
    { id: 'recycler', rarity: 'uncommon', cost: 5, icon: '♻', name: 'Recycler', desc: 'Once per combat, swap a chip in your hand for the top of the bag (no draw spent).' },
    { id: 'secondwind', rarity: 'uncommon', cost: 6, icon: '💨', name: 'Second Wind', desc: 'The first time you run out of draws in a combat, get 2 more.' },
    { id: 'mirrorhands', rarity: 'rare', cost: 8, icon: '🪞', name: 'Mirror Hands', desc: 'You both see each other\'s hands.' },
    { id: 'rainbow', rarity: 'rare', cost: 8, icon: '🌈', name: 'Rainbow', desc: 'A set of all 4 colours is worth ×2.' },
    { id: 'multiplier', rarity: 'rare', cost: 10, icon: '✖', name: 'Multiplier', desc: 'The whole board is worth ×1.25.' },
    { id: 'dealerserror', rarity: 'rare', cost: 8, icon: '🃏', name: 'Dealer\'s Error', desc: 'Boss rules don\'t apply.' },
  ];

  const ENHANCEMENTS = [
    { id: 'bonus', icon: '+', name: 'Bonus', desc: '+10 to the value of the meld it\'s in.' },
    { id: 'mult', icon: '×', name: 'Mult', desc: 'The meld it\'s in is worth ×1.5.' },
    { id: 'gold', icon: '$', name: 'Gold', desc: '+2 coins if it\'s on the board when you win the combat.' },
    { id: 'glass', icon: '◇', name: 'Glass', desc: 'Counts as any colour. 1 in 4 chance it shatters after a combat it was played in.' },
    { id: 'lucky', icon: '☘', name: 'Lucky', desc: '1 in 3 chance to refund a draw when played.' },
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
    { id: 'leveller', icon: '📉', name: 'The Leveller', desc: 'Every meld is worth at most 100.' },
  ];

  const SERVICES = [
    { id: 'remove', cost: 3, icon: '🗑', name: 'Remove', desc: 'Take a chip out of the bag for good.' },
    { id: 'recolour', cost: 3, icon: '🎨', name: 'Recolour', desc: 'Change a chip\'s colour.' },
    { id: 'nudge', cost: 2, icon: '↕', name: 'Nudge', desc: 'A chip\'s number ±1.' },
    { id: 'duplicate', cost: 5, icon: '⧉', name: 'Duplicate', desc: 'Add a copy of a chip.' },
    { id: 'enhance', cost: 4, icon: '✨', name: 'Enhance', desc: 'Give a chip an enhancement (choose 1 of 2).' },
  ];
  const PACK = { cost: 4, name: 'Chip Pack', icon: '🎁', desc: 'Pick 1 of 3 special chips to add to the bag.' };
  const REROLL = { cost: 2 };

  // 4 antes × (Small, Big, Boss): target scores and draws per combat.
  const BLINDS = ['Small', 'Big', 'Boss'];
  const TARGETS = [[300, 450, 600], [750, 1050, 1350], [1650, 2100, 2550], [3000, 3750, 4500]];
  const DRAWS = [12, 11, 10, 8];
  const REWARD = [3, 4, 5];

  const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
  return {
    PRICES_ON, price, POWER, ENHANCEMENTS, ACTIONS, BOSSES, ACTION_BY_ID: byId(ACTIONS), SERVICES, PACK, REROLL, BLINDS, TARGETS, DRAWS, REWARD,
    POWER_BY_ID: byId(POWER), ENH_BY_ID: byId(ENHANCEMENTS), BOSS_BY_ID: byId(BOSSES), SERVICE_BY_ID: byId(SERVICES),
    RACK_SLOTS: 5,
  };
});
