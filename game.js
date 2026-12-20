(function(globalThis) {
    "use strict";

    const ROLE_OPTIONS = [
        ["application", "Application"],
        ["database", "Database"],
        ["cache", "Cache"],
        ["storage", "Object storage"],
        ["backup", "Backup"],
    ];
    const VLAN_OPTIONS = [
        ["production", "Production"],
        ["storage", "Storage"],
        ["management", "Management"],
    ];
    const VLAN_MODES = [
        ["all", "All service VLANs"],
        ["production", "Production only"],
        ["storage", "Storage only"],
        ["management", "Management only"],
    ];
    const DEVICE_BLUEPRINTS = [
        { id: "sw-core", rack: "rack-core", type: "switch", name: "Core switch", roleExpected: "core", vlanExpected: "all", uplinkExpected: "none", watts: 1, cost: 750 },
        { id: "srv-api", rack: "rack-core", type: "server", name: "Identity & API", roleExpected: "application", vlanExpected: "production", watts: 4, cost: 500 },
        { id: "srv-db", rack: "rack-core", type: "server", name: "Primary database", roleExpected: "database", vlanExpected: "storage", watts: 5, cost: 500 },
        { id: "sw-web", rack: "rack-web", type: "switch", name: "Web access switch", roleExpected: "access", vlanExpected: "production", uplinkExpected: "sw-core", watts: 1, cost: 750 },
        { id: "srv-web", rack: "rack-web", type: "server", name: "Web front end", roleExpected: "application", vlanExpected: "production", watts: 4, cost: 500 },
        { id: "srv-cache", rack: "rack-web", type: "server", name: "Cache node", roleExpected: "cache", vlanExpected: "production", watts: 3, cost: 500 },
        { id: "sw-store", rack: "rack-storage", type: "switch", name: "Storage access switch", roleExpected: "access", vlanExpected: "storage", uplinkExpected: "sw-core", watts: 1, cost: 750 },
        { id: "srv-object", rack: "rack-storage", type: "server", name: "Object storage", roleExpected: "storage", vlanExpected: "storage", watts: 5, cost: 500 },
        { id: "srv-backup", rack: "rack-storage", type: "server", name: "Backup node", roleExpected: "backup", vlanExpected: "storage", watts: 4, cost: 500 },
    ];
    const RACKS = [
        { id: "rack-core", name: "Core & database", label: "RACK A1", capacity: 12 },
        { id: "rack-web", name: "Web services", label: "RACK A2", capacity: 12 },
        { id: "rack-storage", name: "Storage", label: "RACK A3", capacity: 12 },
    ];

    function createGame() {
        return {
            budget: 9000,
            actionLimit: 12,
            actionsUsed: 0,
            diagnosticsRun: false,
            won: false,
            devices: DEVICE_BLUEPRINTS.map(device => ({
                ...device,
                role: "",
                vlan: device.type === "switch" ? "" : "production",
                uplink: device.type === "switch" ? "" : "none",
                powered: false,
                configured: false,
            })),
        };
    }

    function configureDevice(game, deviceId, settings) {
        const device = game.devices.find(item => item.id === deviceId);
        if (!device) return { ok: false, reason: "That device is not in this facility." };
        if (game.actionsUsed >= game.actionLimit) return { ok: false, reason: "The shift is over. No actions remain." };
        if (game.budget < device.cost) return { ok: false, reason: "Not enough budget for this configuration." };

        game.budget -= device.cost;
        game.actionsUsed += 1;
        device.role = settings.role;
        device.vlan = settings.vlan;
        device.uplink = settings.uplink;
        device.powered = Boolean(settings.powered);
        device.configured = true;
        game.diagnosticsRun = false;
        game.won = false;
        return { ok: true };
    }

    function getRackLoads(game) {
        return RACKS.map(rack => {
            const load = game.devices
                .filter(device => device.rack === rack.id && device.powered)
                .reduce((total, device) => total + device.watts, 0);
            return { ...rack, load };
        });
    }

    function getDiagnostics(game) {
        const core = game.devices.find(device => device.id === "sw-core");
        const accessSwitches = game.devices.filter(device => device.type === "switch" && device.id !== "sw-core");
        const servers = game.devices.filter(device => device.type === "server");
        const racks = getRackLoads(game);

        const devicesConfigured = game.devices.every(device => device.configured);
        const devicesPowered = game.devices.every(device => device.powered);
        const switchesReady = Boolean(core && core.configured && core.powered
            && core.role === "core" && core.uplink === "none" && core.vlan === "all")
            && accessSwitches.every(device => device.configured && device.powered
                && device.role === "access" && device.uplink === "sw-core"
                && device.vlan === device.vlanExpected);
        const servicesReady = servers.every(device => device.configured && device.powered
            && device.role === device.roleExpected && device.vlan === device.vlanExpected);
        const rackPowerReady = racks.every(rack => rack.load <= rack.capacity);
        const checks = [
            { id: "configured", label: "All 9 devices configured", ok: devicesConfigured },
            { id: "powered", label: "All 9 devices powered on", ok: devicesPowered },
            { id: "network", label: "Core and access switches linked with correct VLANs", ok: switchesReady },
            { id: "services", label: "Server roles and service networks are correct", ok: servicesReady },
            { id: "power", label: "Rack power stays within capacity", ok: rackPowerReady },
        ];
        return {
            checks,
            complete: checks.every(check => check.ok),
            rackLoads: racks,
            totalLoad: racks.reduce((total, rack) => total + rack.load, 0),
        };
    }

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
        })[character]);
    }

    function makeOptions(options, currentValue) {
        return options.map(([value, label]) => (
            `<option value="${escapeHtml(value)}"${value === currentValue ? " selected" : ""}>${escapeHtml(label)}</option>`
        )).join("");
    }

    function deviceForm(device) {
        const roleOptions = device.type === "switch"
            ? [["core", "Core"], ["access", "Access"]]
            : ROLE_OPTIONS;
        const vlanOptions = device.type === "switch" ? VLAN_MODES : VLAN_OPTIONS;
        const uplinkOptions = device.type === "switch"
            ? [["none", "No uplink"], ["sw-core", "Core switch"]]
            : [["none", "No uplink"]];
        const deviceStatus = device.configured && device.powered
            ? '<span class="device-status ready">● ONLINE</span>'
            : device.configured
                ? '<span class="device-status down">● POWER OFF</span>'
                : '<span class="device-status">○ UNCONFIGURED</span>';
        const roleLabel = device.type === "switch" ? "SWITCH ROLE" : "SERVER ROLE";
        const networkField = device.type === "switch"
            ? `<label>VLANS<select name="vlan">${makeOptions(vlanOptions, device.vlan)}</select></label>
               <label>UPLINK<select name="uplink">${makeOptions(uplinkOptions, device.uplink)}</select></label>`
            : `<label>NETWORK<select name="vlan">${makeOptions(vlanOptions, device.vlan)}</select></label>`;
        return `<article class="device${device.configured ? " configured" : ""}">
            <div class="device-top"><span class="device-name"><span class="device-icon">${device.type === "switch" ? "⌘" : "▣"}</span>${escapeHtml(device.name)}</span>${deviceStatus}</div>
            <div class="device-fields">
                <label>${roleLabel}<select name="role">${makeOptions(roleOptions, device.role)}</select></label>
                ${networkField}
            </div>
            <div class="device-bottom">
                <label class="power-toggle"><input name="powered" type="checkbox"${device.powered ? " checked" : ""}> POWER ON</label>
                <button class="configure-button" type="button" data-device-id="${escapeHtml(device.id)}" ${game.actionsUsed >= game.actionLimit || game.budget < device.cost ? "disabled" : ""}>APPLY · $${device.cost}</button>
            </div>
        </article>`;
    }

    let game;
    let lastMessage = "Configure each device, then run diagnostics to bring the center online.";
    let messageKind = "";

    function renderRacks() {
        const grid = document.getElementById("rack-grid");
        const report = getDiagnostics(game);
        grid.innerHTML = RACKS.map(rack => {
            const rackLoad = report.rackLoads.find(item => item.id === rack.id);
            const devices = game.devices.filter(device => device.rack === rack.id);
            const rackReady = devices.every(device => device.configured && device.powered);
            const loadPercent = Math.min(100, Math.round((rackLoad.load / rack.capacity) * 100));
            const overCapacity = rackLoad.load > rack.capacity;
            return `<section class="rack" aria-label="${escapeHtml(rack.name)}">
                <div class="rack-header">
                    <div class="rack-name">${escapeHtml(rack.name)}<span class="rack-id">${rack.label}</span></div>
                    <span class="rack-state${rackReady ? " online" : ""}">${rackReady ? "● READY" : "○ STANDBY"}</span>
                    <div class="rack-power"><span>POWER DRAW</span><span>${rackLoad.load} / ${rack.capacity} kW</span></div>
                    <div class="power-track"><div class="power-fill${overCapacity ? " over" : ""}" style="width:${loadPercent}%"></div></div>
                </div>
                <div class="device-list">${devices.map(deviceForm).join("")}</div>
            </section>`;
        }).join("");
    }

    function renderDiagnostics() {
        const report = getDiagnostics(game);
        const list = document.getElementById("diagnostics-list");
        list.innerHTML = report.checks.map(check => `<li class="diagnostic-item${check.ok ? " pass" : ""}">
            <span class="check-icon">${check.ok ? "✓" : "·"}</span><span>${escapeHtml(check.label)}</span>
        </li>`).join("");
        document.getElementById("budget-value").textContent = `$${game.budget.toLocaleString("en-US")}`;
        document.getElementById("actions-value").innerHTML = `${game.actionLimit - game.actionsUsed} <small>/ ${game.actionLimit}</small>`;
        document.getElementById("load-value").innerHTML = `${report.totalLoad} <small>kW</small>`;
        document.getElementById("configured-value").innerHTML = `${game.devices.filter(device => device.configured).length} <small>/ ${game.devices.length}</small>`;

        const healthBadge = document.getElementById("health-badge");
        healthBadge.textContent = game.won ? "ONLINE" : game.diagnosticsRun ? "ISSUES FOUND" : "NOT RUN";
        healthBadge.classList.toggle("online", game.won);
        const message = document.getElementById("game-message");
        message.textContent = lastMessage;
        message.className = `game-message${messageKind ? ` ${messageKind}` : ""}`;
    }

    function renderNetwork() {
        const map = document.getElementById("network-map");
        const core = game.devices.find(device => device.id === "sw-core");
        const coreOnline = core.configured && core.powered && core.role === "core" && core.uplink === "none";
        const accessSwitches = game.devices.filter(device => device.type === "switch" && device.id !== "sw-core");
        const node = device => {
            const linked = coreOnline && device.configured && device.powered && device.role === "access" && device.uplink === "sw-core";
            return `<div class="network-node${linked ? " linked" : ""}"><div class="network-node-title">⌘ ${escapeHtml(device.name)}</div>
                <div class="network-node-sub">${linked ? "↳ UPLINK CONNECTED" : "↳ NO UPLINK"}</div></div>`;
        };
        map.innerHTML = `<div class="network-node core${coreOnline ? " linked" : ""}">
            <div class="network-node-title">◈ Core switch</div>
            <div class="network-node-sub">${coreOnline ? "● CORE ROUTING READY" : "○ CORE NOT READY"}</div>
        </div>${accessSwitches.map(node).join("")}`;
    }

    function render() {
        renderRacks();
        renderDiagnostics();
        renderNetwork();
    }

    function handleConfigure(button) {
        const device = game.devices.find(item => item.id === button.dataset.deviceId);
        const card = button.closest(".device");
        const settings = {
            role: card.querySelector('[name="role"]').value,
            vlan: card.querySelector('[name="vlan"]').value,
            uplink: card.querySelector('[name="uplink"]')?.value || "none",
            powered: card.querySelector('[name="powered"]').checked,
        };
        const result = configureDevice(game, device.id, settings);
        if (!result.ok) {
            lastMessage = result.reason;
            messageKind = "error";
        } else {
            lastMessage = `${device.name} configured. ${game.actionLimit - game.actionsUsed} shift actions remain.`;
            messageKind = "";
        }
        render();
    }

    function runDiagnostics() {
        const report = getDiagnostics(game);
        game.diagnosticsRun = true;
        game.won = report.complete;
        if (report.complete) {
            const score = Math.max(0, Math.round(1000 - (game.actionsUsed - game.devices.length) * 100 - (9000 - game.budget) / 20));
            lastMessage = `CLUSTER ONLINE — Northstar is serving traffic. Shift score: ${score}.`;
            messageKind = "success";
        } else {
            const failed = report.checks.filter(check => !check.ok).length;
            lastMessage = `Diagnostics found ${failed} issue${failed === 1 ? "" : "s"}. Fix the failed checks and run diagnostics again.`;
            messageKind = "error";
        }
        render();
        document.getElementById("diagnostics-panel").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function start() {
        game = createGame();
        document.getElementById("rack-grid").addEventListener("click", event => {
            const button = event.target.closest(".configure-button");
            if (button && !button.disabled) handleConfigure(button);
        });
        document.getElementById("diagnostics-button").addEventListener("click", runDiagnostics);
        render();
    }

    const api = { createGame, configureDevice, getRackLoads, getDiagnostics };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    if (typeof document !== "undefined") {
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
        else start();
    }
}(globalThis));