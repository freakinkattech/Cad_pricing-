# Night Shift — Data Center Ops

Night Shift is a self-contained browser game about bringing a fictional data center online. Configure three equipment racks, wire access switches to a core, assign server roles and service networks, and bring the Northstar cluster online before the shift runs out.

## Play

Open `index.html` in a modern browser. No build step, dependencies, account, or server is required.

Each device configuration consumes one shift action and a portion of the budget. Select the correct switch roles, uplinks, VLANs, server roles, and power states, then run diagnostics. You have 12 actions for 9 devices, so there is room to recover from a few mistakes.

## Test

With Node.js 18 or newer, run the game logic tests with:

```sh
node --test game.test.cjs
```

This is a fictional simulation only. It does not connect to, discover, or configure real servers, switches, networks, or facilities.