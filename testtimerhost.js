// Non-hosts see the turn timer state and cannot change it. node testtimerhost.js
const assert = require('assert');
const { lobbyClockSwitch } = require('./public/lobby-ui.js');
const ring = require('./public/ring.js');

function attrs(html) {
  const m = html.match(/<button\b([^>]*)>/);
  assert.ok(m, 'switch markup has a button: ' + html);
  const a = m[1];
  return {
    html,
    pressed: /aria-pressed="true"/.test(a),
    offClass: /\bclass="[^"]*\boff\b/.test(a),
    disabled: /\bdisabled\b/.test(a),
    label: (a.match(/aria-label="([^"]*)"/) || [])[1]
  };
}

const hostOff = attrs(lobbyClockSwitch({ host: true, clock: false }));
assert.equal(hostOff.disabled, false, 'the host can turn the timer on');
assert.equal(hostOff.pressed, false);
assert.equal(hostOff.offClass, true);
assert.equal(hostOff.label, 'Turn timer off');

const hostOn = attrs(lobbyClockSwitch({ host: true, clock: true }));
assert.equal(hostOn.disabled, false, 'the host can turn the timer off');
assert.equal(hostOn.pressed, true);
assert.equal(hostOn.offClass, false);
assert.equal(hostOn.label, 'Turn timer on');

const guestOff = attrs(lobbyClockSwitch({ host: false, clock: false }));
assert.equal(guestOff.disabled, true, 'a non-host cannot turn the timer on');
assert.equal(guestOff.pressed, false);
assert.equal(guestOff.offClass, true);
assert.equal(guestOff.label, 'Turn timer off');

const guestOn = attrs(lobbyClockSwitch({ host: false, clock: true }));
assert.equal(guestOn.disabled, true, 'a non-host cannot turn the timer off');
assert.equal(guestOn.pressed, true);
assert.equal(guestOn.offClass, false);
assert.equal(guestOn.label, 'Turn timer on');

assert.equal(lobbyClockSwitch({ host: true, clock: false }).includes('Turn timer'), true);
assert.ok(!/Only the host/.test(lobbyClockSwitch({ host: false, clock: false })), 'no new words on the switch');

function button() {
  const attrs = {};
  return {
    disabled: false,
    dataset: {},
    classList: { toggle(name, on) { this._on = name === 'on' ? on : this._on; } },
    setAttribute(k, v) { attrs[k] = String(v); },
    removeAttribute(k) { delete attrs[k]; },
    getAttribute(k) { return attrs[k]; },
    _attrs: attrs
  };
}

const body = { classList: { toggle() {} } };
const held = { timer: null };
global.document = {
  body,
  getElementById(id) { return id === 'timerToggle' ? held.timer : null; }
};

held.timer = button();
ring.refreshTimers({ host: true, showTimers: true, clockStopped: false });
assert.equal(held.timer.disabled, false, 'the host in-game clock button is tappable');
assert.equal(held.timer.getAttribute('aria-disabled'), undefined);
assert.equal(held.timer.getAttribute('aria-pressed'), 'true');
assert.equal(held.timer.getAttribute('aria-label'), 'Turn timer off');

held.timer = button();
ring.refreshTimers({ host: false, showTimers: true, clockStopped: false });
assert.equal(held.timer.disabled, true, 'a non-host in-game clock button is not tappable');
assert.equal(held.timer.getAttribute('aria-disabled'), 'true');
assert.equal(held.timer.getAttribute('aria-pressed'), 'true');
assert.equal(held.timer.getAttribute('aria-label'), 'Timer on');

held.timer = button();
ring.refreshTimers({ host: false, showTimers: false, clockStopped: true });
assert.equal(held.timer.disabled, true);
assert.equal(held.timer.getAttribute('aria-pressed'), 'false');
assert.equal(held.timer.getAttribute('aria-label'), 'Timer off');

held.timer = button();
ring.refreshTimers({ host: true, showTimers: false, clockStopped: true });
assert.equal(held.timer.disabled, false);
assert.equal(held.timer.getAttribute('aria-label'), 'Turn timer on');

const css = require('fs').readFileSync(__dirname + '/public/lobby.css', 'utf8')
  + require('fs').readFileSync(__dirname + '/public/ring.css', 'utf8');
assert.ok(/#roomLobby \.switch:disabled\{[^}]*opacity:\.6/.test(css), 'the lobby switch still shows its on or off state when disabled');
assert.ok(/#timerToggle:disabled\{[^}]*opacity:\.6/.test(css), 'the in-game button still shows its on or off state when disabled');

console.log('ok non-hosts see the turn timer and cannot change it');
