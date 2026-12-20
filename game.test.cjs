"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { configureDevice, createGame, getDiagnostics, getRackLoads } = require("./game.js");

function configureMission(game) {
    const configs = [
        ["sw-core", { role: "core", vlan: "all", uplink: "none", powered: true }],
        ["srv-api", { role: "application", vlan: "production", powered: true }],
        ["srv-db", { role: "database", vlan: "storage", powered: true }],
        ["sw-web", { role: "access", vlan: "production", uplink: "sw-core", powered: true }],
        ["srv-web", { role: "application", vlan: "production", powered: true }],
        ["srv-cache", { role: "cache", vlan: "production", powered: true }],
        ["sw-store", { role: "access", vlan: "storage", uplink: "sw-core", powered: true }],
        ["srv-object", { role: "storage", vlan: "storage", powered: true }],
        ["srv-backup", { role: "backup", vlan: "storage", powered: true }],
    ];
    for (const [deviceId, settings] of configs) {
        assert.equal(configureDevice(game, deviceId, settings).ok, true);
    }
}

test("the correct facility configuration passes diagnostics within the shift budget", () => {
    const game = createGame();
    configureMission(game);

    const report = getDiagnostics(game);
    assert.equal(report.complete, true);
    assert.equal(game.actionsUsed, 9);
    assert.equal(game.budget, 3750);
    assert.deepEqual(report.rackLoads.map(rack => rack.load), [10, 8, 10]);
});

test("a disconnected access switch fails the network check", () => {
    const game = createGame();
    configureMission(game);
    game.devices.find(device => device.id === "sw-web").uplink = "none";

    const report = getDiagnostics(game);
    assert.equal(report.complete, false);
    assert.equal(report.checks.find(check => check.id === "network").ok, false);
});

test("configuration changes consume one action and the device cost", () => {
    const game = createGame();

    assert.equal(configureDevice(game, "srv-api", {
        role: "application",
        vlan: "production",
        powered: true,
    }).ok, true);
    assert.equal(game.actionsUsed, 1);
    assert.equal(game.budget, 8500);
});

test("unknown devices, depleted budgets, and exhausted shifts are rejected", () => {
    const game = createGame();
    assert.equal(configureDevice(game, "unknown", {}).ok, false);
    game.budget = 0;
    assert.equal(configureDevice(game, "srv-api", {}).ok, false);
    game.budget = 9000;
    game.actionsUsed = game.actionLimit;
    assert.equal(configureDevice(game, "srv-api", {}).ok, false);
});

test("rack load excludes powered-off devices", () => {
    const game = createGame();
    game.devices.find(device => device.id === "srv-db").powered = true;

    assert.equal(getRackLoads(game)[0].load, 5);
});