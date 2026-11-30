// The app's room-code registry: which game each room code belongs to, so codes never
// collide between games and the splash's Join can send you to the right one.
//
//   reserve(game)        a fresh, unguessable code held for `game` (hosting from the splash);
//                        it's released if no room claims it within `reserveMs`
//   claim(code, game)    a game creating a room with this code; false if another game has it
//   release(code, game)  the room is gone
//   gameOf(code)         the game that has this code, or null

const crypto = require('crypto');

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
const CODE_LENGTH = 6;

function createCodes({ reserveMs = 5 * 60 * 1000, now = () => Date.now() } = {}) {
  const map = new Map(); // code -> { game, until } (until: reservation expiry, or null once claimed)
  const live = (code) => {
    const e = map.get(code);
    if (e && e.until !== null && e.until <= now()) { map.delete(code); return null; }
    return e || null;
  };
  return {
    reserve(game) {
      let code;
      do code = Array.from({ length: CODE_LENGTH }, () => CHARS[crypto.randomInt(CHARS.length)]).join('');
      while (live(code));
      map.set(code, { game, until: now() + reserveMs });
      return code;
    },
    claim(code, game) {
      const e = live(code);
      if (e && e.game !== game) return false;
      map.set(code, { game, until: null });
      return true;
    },
    release(code, game) {
      const e = map.get(code);
      if (e && e.game === game) map.delete(code);
    },
    gameOf(code) {
      const e = live(code);
      return e ? e.game : null;
    },
  };
}

module.exports = { createCodes, CODE_LENGTH };
