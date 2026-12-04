// Baggage Battle's drops, shared by server (rules) and client (names, icons, menus).
// Modelled on Fire & Water's Challenge bonuses, but its own list.
//
//   scope    'personal' (yours) | 'team' (either of you can use it; from bosses)
//   kind     'passive' (always on) | 'active' (fires on interact when you're on foot with
//            nothing else to interact with) | 'instant' (applied when picked)
//   rarity   personal: 'common', 'uncommon' (the chance rises the faster you clear a
//            shift), 'rare' (after a boss). Team drops are all from bosses: 'rare'.
//   uses     actives: 'shift' (once per shift attempt) | 'cooldown' (seconds)
//   repeat   keeps being offered after you have it, and copies stack
//   coop     only offered in co-op

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BBDrops = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const LIST = [
    // ── personal, common ──
    { id: 'turbo', scope: 'personal', kind: 'passive', rarity: 'common', repeat: true, icon: '🛞', name: 'Turbo Wheels',
      desc: 'You push trolleys 15% faster. Stacks.' },
    { id: 'shoes', scope: 'personal', kind: 'passive', rarity: 'common', repeat: true, icon: '👟', name: 'Running Shoes',
      desc: 'You walk 20% faster. Stacks.' },
    { id: 'grabber', scope: 'personal', kind: 'passive', rarity: 'common', repeat: true, icon: '🦾', name: 'Grabber Arm',
      desc: 'You can load bags from half a tile further away. Stacks.' },
    { id: 'bigger', scope: 'personal', kind: 'passive', rarity: 'common', repeat: true, icon: '🛒', name: 'Bigger Trolley',
      desc: 'Trolleys you push hold one more bag. Stacks.' },
    { id: 'recall', scope: 'personal', kind: 'active', rarity: 'common', uses: 'shift', icon: '↩', name: 'Recall',
      desc: 'Back to your starting spot by the bays. Once per shift.' },
    { id: 'dash', scope: 'personal', kind: 'active', rarity: 'common', uses: 'cooldown', cooldown: 1.5, icon: '💨', name: 'Dash',
      desc: 'A burst forward, about 3 tiles. Every 1.5 seconds.' },
    // ── personal, uncommon ──
    { id: 'sprint', scope: 'personal', kind: 'active', rarity: 'uncommon', uses: 'cooldown', cooldown: 8, icon: '⚡', name: 'Sprint',
      desc: '60% faster for 3 seconds, walking or pushing. Every 8 seconds.' },
    { id: 'call', scope: 'personal', kind: 'active', rarity: 'uncommon', uses: 'shift', icon: '📣', name: 'Trolley Call',
      desc: 'An empty trolley rolls up right in front of you. Once per shift.' },
    { id: 'beacon', scope: 'personal', kind: 'active', rarity: 'uncommon', uses: 'shift', coop: true, icon: '📍', name: 'Beacon',
      desc: 'Teleport to your partner. Once per shift.' },
    { id: 'charm', scope: 'personal', kind: 'passive', rarity: 'uncommon', icon: '😊', name: 'Charm',
      desc: 'Front passengers within 2 tiles of you lose patience half as fast.' },
    { id: 'eagle', scope: 'personal', kind: 'passive', rarity: 'uncommon', icon: '🦅', name: 'Eagle Eye',
      desc: 'Bags on the belt that a front passenger is waiting for glow (for you).' },
    { id: 'steady', scope: 'personal', kind: 'passive', rarity: 'uncommon', icon: '🎯', name: 'Steady Wheels',
      desc: 'Trolleys start, stop and turn 50% quicker for you.' },
    // ── personal, rare (after bosses) ──
    { id: 'twin', scope: 'personal', kind: 'passive', rarity: 'rare', coop: true, icon: '🔗', name: 'Twin Hitch',
      desc: 'Hook a second trolley on and push two at once, like in solo.' },
    { id: 'longarms', scope: 'personal', kind: 'passive', rarity: 'rare', icon: '🙌', name: 'Long Arms',
      desc: 'Load bags and hand trolleys over from twice as far away.' },
    { id: 'afterburner', scope: 'personal', kind: 'passive', rarity: 'rare', icon: '🔥', name: 'Afterburner',
      desc: 'Your actives with a cooldown recharge twice as fast.' },
    // ── team (boss drops) ──
    { id: 'brake', scope: 'team', kind: 'active', rarity: 'rare', uses: 'shift', icon: '⏸', name: 'Belt Brake',
      desc: 'The belt stops for 5 seconds. Once per shift, for the team.' },
    { id: 'coffee', scope: 'team', kind: 'active', rarity: 'rare', uses: 'shift', icon: '☕', name: 'Coffee Round',
      desc: 'Every front passenger\'s patience is refilled. Once per shift, for the team.' },
    { id: 'wifi', scope: 'team', kind: 'passive', rarity: 'rare', icon: '📶', name: 'Free Wi-Fi',
      desc: 'Passengers are 25% more patient.' },
    { id: 'staff', scope: 'team', kind: 'instant', rarity: 'rare', icon: '🧑‍✈️', name: 'Extra Staff',
      desc: 'One more heart, and hearts refilled.' },
    { id: 'wrangler', scope: 'team', kind: 'passive', rarity: 'rare', icon: '🤠', name: 'Trolley Wrangler',
      desc: 'Bays refill twice as fast.' },
    { id: 'slowbelt', scope: 'team', kind: 'passive', rarity: 'rare', repeat: true, icon: '🐢', name: 'Slow Belt',
      desc: 'The belt runs 15% slower. Stacks.' },
    { id: 'breath', scope: 'team', kind: 'passive', rarity: 'rare', icon: '😮‍💨', name: 'Catch Your Breath',
      desc: 'One heart back after every shift.' },
  ];
  const BY_ID = Object.fromEntries(LIST.map((d) => [d.id, d]));
  const RARITY_NAME = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare' };

  // How a porter's passives change them (copies of repeatable ones stack).
  function mods(ids) {
    const n = (id) => ids.filter((x) => x === id).length;
    const T = 40;
    return {
      speedMul: 1 + 0.15 * n('turbo'),
      footMul: 1 + 0.2 * n('shoes'),
      cap: 3 + n('bigger'),
      reach: (0.9 + 0.5 * n('grabber')) * T * (n('longarms') ? 2 : 1),
      handReach: 0.9 * T * (n('longarms') ? 2 : 1),
      accelMul: n('steady') ? 1.5 : 1,
      twin: n('twin') > 0,
      coolMul: n('afterburner') ? 0.5 : 1,
    };
  }

  return { LIST, BY_ID, RARITY_NAME, mods };
});
