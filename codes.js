// Room codes. A random code is 4 letters from an alphabet with no I or O (they look like 1 and 0).
// It is never a reserved code (EGGS starts the egg-sense test variant, see eggsense.js) and never a rude word:
// a code is thrown away when it is or contains a word on the blocklist below, read forwards or backwards,
// with look-alike letters and digits counted as the letter they look like (0 = O, 1 = I or L, 3 = E, 4 = A, 5 = S, 7 = T, 8 = B, V = U, Q = O ...).
// The list lives only here on the server. Players never see it.
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const RESERVED = new Set(['EGGS']);
// rude words, swears and slurs (3 letters and up; a longer word is blocked by any 3 or 4 letter piece of it on the list)
const BLOCK = ('ASS ARSE AZZ ANAL ANUS BICH BITCH BTCH BLOWJ BOOB BONER BUTT BUM CLIT COCK COK COON CRAP CUM CUNT DAMN DICK DIK DIC DILDO DYKE ' +
  'FAG FAGS FCK FCUK FUC FUK FUCK FUKK FUQ FUX FKN GAY GOOK HELL HOE HOES HOMO HOR HORE HUMP JAP JEW JIZ JIZZ KIKE KKK KNOB KUM ' +
  'LSD MILF NAZI NEGR NIG NIGA NIGR NUTS PAKI PEE PEN15 PENIS PHUK PIS PISS PMS POO POOP PORN PRICK PUBE PUSS PUSY PUTA PUTO ' +
  'RAPE RAPED SCUM SEX SEXY SHAT SHIT SHT SKANK SLAG SLUT SMUT SPIC SPUNK STFU SUCK TARD TIT TITS TITY TOSS TURD TWAT ' +
  'VAG WANK WTF WHOR WHORE XXX').split(' ').filter(Boolean);
// what each letter of a blocked word may look like in a code
const LOOK = { A: 'A4@', B: 'B8', C: 'CK', E: 'E3', G: 'G69', I: 'I1LJY!|', K: 'KC', L: 'L1I', O: 'O0QD', S: 'S5Z$', T: 'T7', U: 'UV', Z: 'Z2S', Q: 'QKO' };
const cls = ch => { const s = LOOK[ch] || ch; return '[' + s.replace(/[\]\\^\-|$!@]/g, m => '\\' + m) + ']'; };
const RX = new RegExp(BLOCK.map(w => [...w].map(cls).join('')).join('|'));
const norm = c => String(c || '').toUpperCase().replace(/[^A-Z0-9@$!|]/g, '');
// true when this code must never be handed out at random: reserved, or a rude word forwards or backwards (look-alikes included)
function blocked(c) { const s = norm(c); if (RESERVED.has(s)) return true; return RX.test(s) || RX.test([...s].reverse().join('')); }
function randomCode(taken = () => false, rnd = Math.random) {
  for (let i = 0; i < 10000; i++) { const c = Array.from({ length: 4 }, () => ALPHA[rnd() * ALPHA.length | 0]).join(''); if (!blocked(c) && !taken(c)) return c; }
  throw new Error('no free room code');
}
module.exports = { ALPHA, RESERVED, BLOCK, blocked, randomCode };
