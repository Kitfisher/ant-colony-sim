// File: /ant_colony_web/game.js | Version: 3.6.1
// Main game loop, Sugar/Protein/Water feeding sub-bar, aging & necrophoresis mortality,
// Colony Field Journal, 1-tap JSON Save Export/Import, live habitat weather & PWA registration.

const WEBHOOK_URL = "https://script.google.com/macros/s/AKfycbxyFyW_ZCMF4ColDag-dkjHYlC8yAm6xltQoQ-T8uEoa1PcGRXkX4Pb7cJIbdtaG_P6Fw/exec";
const ACTIVE_SLOT_KEY = "bat_ant_active_slot_v330";
const SLOT_SAVE_PREFIX = "bat_ant_colony_slot_v330_";
const MAX_SLOTS = 3;
const LEGACY_SAVE_KEYS = ["bat_ant_colony_save_v320", "bat_ant_colony_save_v310", "bat_ant_colony_save_v300", "bat_ant_colony_save_v2100", "bat_ant_colony_save_v290", "bat_ant_colony_save_v280", "bat_ant_colony_save_v270"];
const DAYS_PER_SEASON = 3;

const SPEED_PRESETS = [
    { mult: 0.25, label: "0.5x", desc: "0.5x (Chill)" },
    { mult: 0.50, label: "1x",   desc: "1x (Normal)" },
    { mult: 1.00, label: "2x",   desc: "2x (Brisk)" },
    { mult: 2.00, label: "4x",   desc: "4x (Fast)" },
    { mult: 4.00, label: "8x",   desc: "8x (Turbo)" },
    { mult: 8.00, label: "16x",  desc: "16x (Hyper)" }
];

const IDLE_MIN_MS = 2 * 60 * 1000;      // 2 minutes minimum away to trigger catch-up
const IDLE_MAX_MS = 24 * 60 * 60 * 1000; // 24 hours max cap for safe overnight/day progress

function formatAwayDuration(ms) {
    const mins = Math.max(1, Math.round(ms / 60000));
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

let pendingUpdateWorker = null;
function showUpdateBanner(worker = null) {
    if (worker) pendingUpdateWorker = worker;
    const ub = document.getElementById("update-banner");
    if (ub) ub.classList.add("show");
}

if ("serviceWorker" in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (hadController && !refreshing) {
            showUpdateBanner(null);
        }
    });
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").then((reg) => {
            if (reg.waiting && hadController) showUpdateBanner(reg.waiting);
            reg.addEventListener("updatefound", () => {
                const nw = reg.installing;
                if (!nw) return;
                nw.addEventListener("statechange", () => {
                    if (nw.state === "installed" && navigator.serviceWorker.controller) {
                        showUpdateBanner(nw);
                    }
                });
            });
            document.addEventListener("visibilitychange", () => {
                if (document.visibilityState === "visible") reg.update().catch(() => {});
            });
        }).catch(() => {});
    });
}

function showToast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 3200);
}

class AntFarmGame {
    constructor(canvas, logger, sound, wxService) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d", { alpha: false });
        this.logger = logger;
        this.sound = sound;
        this.wxService = wxService;
        this.soundscape = new SleepSoundscapeEngine(sound, logger);
        this.badges = new FieldBadgeTracker();
        this.inspector = new ColonyInspector(this);

        this.activeTool = "food";
        this.foodDropType = "sugar"; // 'sugar' | 'protein' | 'water'
        this.speedIndex = 1;
        this.hiddenAt = 0;
        this.isPaused = false;
        this.manualRain = false;
        this.showPheromones = false;
        this.timeOfDay = 0.25;
        this.simSeasonIdx = 0;
        this.seasonDayCounter = 0;
        this.maxAnts = 220;
        this.tick = 0;
        this.tickAccum = 0;
        this.simTime = 0;
        this.lastFrameTime = performance.now();
        this.hudRefreshAccum = 0;
        this.lightningFlash = 0;

        this.raindrops = Array.from({ length: 48 }, () => ({ x: Math.random(), y: Math.random() }));
        this.snowflakes = Array.from({ length: 44 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 1.4 }));
        this.mistParticles = [];
        this.trophFx = [];
        this.alates = [];
        this.ladybugs = [];
        this.isopods = [];
        this.springtails = [];
        this.wildPrey = [];
        this.corpses = [];
        this.broodItems = [];
        this.journal = [];
        this.aphidHoneydew = 8;
        this.foodStored = 0;     // Sugar/Carbs (or Leaves/Seeds)
        this.proteinStored = 0;  // Insect Protein for Queen & larvae
        this.hydration = 88;     // 0..100% colony hydration
        this.stats = { days: 1, soilDug: 0, foodHarvested: 0, raidersDefeated: 0, trophallaxis: 0, alatesFlown: 0, deaths: 0, burials: 0, coopHauls: 0, wasteComposted: 0 };
        this.pendingWaste = 0;
        this.refusePileCount = 0;

        this.cam = { scale: 1.0, offsetX: 0, offsetY: 0 };
        this.driftClock = 0;
        this.driftYieldUntil = 0;
        this.pointers = new Map();
        this.lastPinchDist = 0;
        this.lastPinchMid = null;
        this.wasGesture = false;

        const savedSlot = parseInt(localStorage.getItem(ACTIVE_SLOT_KEY) || "1", 10);
        this.activeSlot = (savedSlot >= 1 && savedSlot <= MAX_SLOTS) ? savedSlot : 1;
        this.prevActiveSlot = this.activeSlot;
        this.pendingNewSlot = false;

        this._resize();
        this._bindUI();

        let startupIdleReport = null;
        if (!this.loadColony(this.activeSlot)) {
            this.resetColony("acrobat");
            this.renderTerrariumRack();
            document.getElementById("species-modal").classList.remove("hidden");
        } else {
            this.currentWx = this.wxService.getEffective(this.species, this.getSimSeasonKey(), this.manualRain);
            startupIdleReport = this.applyOfflineCatchUp(this.lastLoadedSavedAt, this.activeSlot);
            if (!startupIdleReport) {
                showToast(`v3.6.1 Terrarium #${this.activeSlot}: ${this.species.name} ready!`);
            }
        }

        this.currentWx = this.wxService.getEffective(this.species, this.getSimSeasonKey(), this.manualRain);
        this.world.seasonGrassColor = this.currentSeason.grassColor;
        if (startupIdleReport) this.showIdleReport(startupIdleReport);
        this.soundscape._applyVisualSleepStyles();
        this.soundscape.onTimerFinish = () => {
            this.saveColony(false);
            const autoPause = !this.soundscape.bedtimeProfile || this.soundscape.bedtimeProfile.autoPauseOnEnd !== false;
            if (autoPause) this.isPaused = true;
            this.sound.sleepQuiet = this.soundscape.shouldSuppressClicks();
            this.soundscape.setAutoDrift(false);
            this._syncSpeedUI();
            this._syncSleepUI();
            showToast(autoPause ? "Sleep Timer finished — colony saved & resting. Tap Stop Bedtime to resume." : "Sleep Timer faded out — colony still awake.");
        };

        this._syncSpeedUI();
        this._syncWeatherUI();
        this._syncFoodSubbarLabels();
        this._syncSleepUI();
        this.badges.evaluate(this);
        this.refreshLiveWeather(false);

        setInterval(() => {
            this.soundscape.tick();
            this._syncSleepTimerDisplay();
        }, 1000);
        setInterval(() => { this.badges.evaluate(this); }, 8000);
        setInterval(() => this.saveColony(false), 15000);
        setInterval(() => { if (this.wxService.mode === "live") this.refreshLiveWeather(false); }, 30 * 60 * 1000);
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "hidden") {
                this.hiddenAt = Date.now();
                this.saveColony(false);
            } else {
                this.lastFrameTime = performance.now();
                if (this.soundscape && this.soundscape.getRemainingMs() > 0) this.soundscape.requestWakeLock();
                if (this.hiddenAt && !this.isPaused && !this.pendingNewSlot) {
                    const away = Date.now() - this.hiddenAt;
                    if (away >= IDLE_MIN_MS) {
                        const rep = this.applyOfflineCatchUp(this.hiddenAt, this.activeSlot);
                        if (rep) this.showIdleReport(rep);
                    }
                }
                this.hiddenAt = 0;
            }
        });
        window.addEventListener("pagehide", () => this.saveColony(false));
        window.addEventListener("resize", () => this._resize());
    }

    get speedMult() { return this.isPaused ? 0 : SPEED_PRESETS[this.speedIndex].mult; }
    getSimSeasonKey() { const c = this.species.habitat.seasonCycle; return c[this.simSeasonIdx % c.length]; }
    get currentSeason() {
        const key = (this.wxService.mode === "live" && this.currentWx && this.currentWx.seasonKey) ? this.currentWx.seasonKey : this.getSimSeasonKey();
        return SEASON_DEFS[key] || SEASON_DEFS.spring;
    }
    isRainingNow() { return !!(this.currentWx && this.currentWx.isRaining && !this.currentWx.isSnowing); }
    isSnowingNow() { return !!(this.currentWx && this.currentWx.isSnowing); }
    isInDiapause() {
        if (!this.species || !this.species.doesDiapause || !this.queen || this.queen.phase !== "established") return false;
        const sk = this.currentSeason.key, coldEnough = this.currentWx && this.currentWx.tempF <= this.species.habitat.diapauseTempF;
        return sk === "winter" || (sk === "dry_cool" && coldEnough) || coldEnough;
    }

    addJournal(text) {
        const day = this.stats ? this.stats.days : 1;
        this.journal.unshift({ day, text });
        if (this.journal.length > 40) this.journal.length = 40;
    }

    _renderJournalUI() {
        const listEl = document.getElementById("journal-list");
        const cntEl = document.getElementById("journal-count");
        if (!listEl) return;
        if (cntEl) cntEl.textContent = `${this.journal.length} entries`;
        if (this.journal.length === 0) {
            listEl.innerHTML = "<div>No milestones logged yet.</div>";
            return;
        }
        listEl.innerHTML = this.journal.slice(0, 15).map((e) => `<div><b>Day ${e.day}:</b> ${e.text}</div>`).join("");
    }

    _syncFoodSubbarLabels() {
        const sugBtn = document.getElementById("sub-sugar");
        if (sugBtn && this.species) sugBtn.textContent = `${this.species.foodLabel} (Carb)`;
        const subbar = document.getElementById("food-subbar");
        const inspOpen = !!(this.inspector && this.inspector.selectedTarget);
        if (subbar) subbar.classList.toggle("hidden", this.activeTool !== "food" || inspOpen);
    }

    refreshLiveWeather(force = false) {
        this.wxService.fetchLive(this.species, force, (wx) => {
            this.currentWx = this.wxService.getEffective(this.species, this.getSimSeasonKey(), this.manualRain);
            this.world.seasonGrassColor = this.currentSeason.grassColor;
            this.world.terrainDirty = true;
            this._syncWeatherUI();
            if (force) showToast(wx.source === "live" ? `Live ${wx.city}: ${wx.tempF}°F, ${wx.condition}` : `Offline — using ${wx.city} climate normal (${wx.tempF}°F)`);
        });
    }

    toggleWeatherMode() {
        this.wxService.mode = this.wxService.mode === "live" ? "sim" : "live";
        this.currentWx = this.wxService.getEffective(this.species, this.getSimSeasonKey(), this.manualRain);
        this.world.seasonGrassColor = this.currentSeason.grassColor; this.world.terrainDirty = true; this._syncWeatherUI();
        if (this.wxService.mode === "live") { showToast(`Live weather mode (${this.species.habitat.city})`); this.refreshLiveWeather(false); }
        else showToast(`Sim Season mode: ${this.currentSeason.name} (${this.currentWx.tempF}°F)`);
    }

    advanceSimSeason(notify = true) {
        if (this.wxService.mode !== "sim") this.wxService.mode = "sim";
        const cycle = this.species.habitat.seasonCycle;
        this.simSeasonIdx = (this.simSeasonIdx + 1) % cycle.length; this.seasonDayCounter = 0;
        this.currentWx = this.wxService.getEffective(this.species, this.getSimSeasonKey(), this.manualRain);
        this.world.seasonGrassColor = this.currentSeason.grassColor; this.world.terrainDirty = true; this._syncWeatherUI();
        if (notify) {
            const s = this.currentSeason;
            if ((s.key === "summer" || s.key === "monsoon") && this.ants.length >= 10) this.launchNuptialFlight(false);
            else if (this.isInDiapause()) { showToast(`Sim ${s.name}: ${this.currentWx.tempF}°F — Diapause active!`); this.addJournal(`Entered ${s.name} Diapause (${this.currentWx.tempF}°F).`); }
            else showToast(`Sim Season: ${s.name} (${this.currentWx.tempF}°F, ${this.currentWx.humidity}% RH)`);
        }
    }

    _syncWeatherUI() {
        this.currentWx = this.wxService.getEffective(this.species, this.getSimSeasonKey(), this.manualRain);
        const wx = this.currentWx, s = this.currentSeason;
        const pill = document.getElementById("season-pill");
        if (pill) { pill.className = s.key; pill.textContent = this.isInDiapause() ? `${s.name} (Diapause)` : s.name; }
        const dot = document.getElementById("wx-dot"), txt = document.getElementById("wx-text");
        if (dot) dot.className = "wx-dot" + (wx.source === "sim" ? " sim" : (wx.source === "normals" ? " norm" : ""));
        if (txt) txt.textContent = `${wx.source === "live" ? "Live" : (wx.source === "sim" ? "Sim" : "Norm")} • ${wx.city} • ${wx.tempF}°F ${wx.condition}`;
        const modeBtn = document.getElementById("btn-wx-mode");
        if (modeBtn) modeBtn.textContent = this.wxService.mode === "live" ? "Mode: Live Habitat Weather (Switch to Sim)" : "Mode: Sim Seasons (Switch to Live)";
        const wxBox = document.getElementById("menu-wx-box");
        if (wxBox) {
            const ok = this.wxService.isFlightReady(this.species, wx);
            wxBox.innerHTML =
                `<b>${wx.city}</b> (${wx.region})<br>` +
                `Source: <b>${wx.source === "live" ? "Open-Meteo Live" : (wx.source === "sim" ? "Simulated Cycle" : "Offline Monthly Normal")}</b><br>` +
                `Temp: <b>${wx.tempF}°F</b> &bull; Humidity: <b>${wx.humidity}%</b> &bull; Wind: <b>${wx.windMph} mph</b><br>` +
                `Condition: <b>${wx.condition}</b> &bull; Season: <b>${s.name}</b><br>` +
                `Nuptial Flight Window: <b>${ok ? "IDEAL CONDITIONS" : "Waiting (warm/humid/calm)"}</b>`;
        }
    }

    launchNuptialFlight(manual = false) {
        if (this.world.entranceSealed || this.queen.phase !== "established") {
            if (manual) showToast("Wait for your founding Queen to establish her nest first!");
            return;
        }
        const cs = this.world.cellSize, startX = (this.world.nestCol + 1) * cs, startY = this.world.queenRow * cs, count = manual ? 10 : 7;
        for (let i = 0; i < count; i++) {
            this.alates.push({
                x: startX + (Math.random() - 0.5) * 8, y: startY + (Math.random() - 0.5) * 6,
                phase: "climbing", buzzTimer: 16 + Math.random() * 28,
                vx: (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.75), vy: -(0.65 + Math.random() * 0.55),
                isPrincess: i % 2 === 0, wingPhase: Math.random() * Math.PI * 2, seedPhase: Math.random() * 6.28
            });
        }
        showToast(`Nuptial Flight! ${count} winged Alates swarming out!`);
        this.addJournal(`Nuptial Flight launched (${count} winged alates).`);
        this.sound.playFlightBuzz();
    }

    setSpeedIndex(idx, notify = false) {
        this.speedIndex = ((idx % SPEED_PRESETS.length) + SPEED_PRESETS.length) % SPEED_PRESETS.length;
        if (this.isPaused) this.isPaused = false;
        this._syncSpeedUI(); if (notify) showToast(`Speed: ${SPEED_PRESETS[this.speedIndex].desc}`);
    }

    togglePause() { this.isPaused = !this.isPaused; this._syncSpeedUI(); this.sound.playClick(this.isPaused ? 220 : 440); }

    _syncSleepTimerDisplay() {
        const sc = this.soundscape;
        if (!sc) return;
        const remStr = sc.formatRemaining();
        const bar = document.getElementById("sleep-bar");
        const pill = document.getElementById("sleep-pill");
        const stopFloat = document.getElementById("btn-stop-bedtime-float");
        const showBar = !!remStr || sc.bedtimeActive;
        if (bar) bar.classList.toggle("show", showBar);
        if (pill) {
            if (remStr) {
                pill.textContent = sc.isFading ? `🌙 Fading ${remStr}` : `🌙 ${remStr}`;
            } else if (sc.bedtimeActive) {
                pill.textContent = "🌙 Bedtime";
            }
        }
        if (stopFloat) stopFloat.classList.toggle("hidden", !sc.bedtimeActive);

        const stEl = document.getElementById("sleep-timer-status");
        if (stEl) stEl.textContent = remStr ? (sc.isFading ? `Fading out (${remStr})` : `${remStr} left`) : "Off";

        const audBtn = document.getElementById("btn-audio");
        if (audBtn) {
            const active = sc.bedtimeActive || sc.preset !== "off" || !!remStr;
            audBtn.classList.toggle("sleep-on", active);
            if (remStr) audBtn.textContent = `${Math.ceil(sc.getRemainingMs() / 60000)}m`;
            else if (sc.bedtimeActive) audBtn.textContent = "Bedtime";
            else if (sc.preset !== "off") audBtn.textContent = "Calm";
            else audBtn.textContent = this.sound.enabled ? "Audio" : "Mute";
        }
        this.sound.sleepQuiet = sc.shouldSuppressClicks();
    }

    _syncSleepUI() {
        const sc = this.soundscape;
        if (!sc) return;

        // Primary Start / Stop Bedtime Mode buttons
        const startBtn = document.getElementById("btn-quick-sleep");
        const stopBtn = document.getElementById("btn-stop-bedtime");
        if (startBtn) startBtn.classList.toggle("hidden", sc.bedtimeActive);
        if (stopBtn) stopBtn.classList.toggle("hidden", !sc.bedtimeActive);
        const ctaSum = document.getElementById("bedtime-cta-summary");
        if (ctaSum) ctaSum.textContent = sc.formatBedtimeSummary();
        const revSum = document.getElementById("bedtime-revert-summary");
        if (revSum) revSum.textContent = sc.formatRevertSummary();

        // Customize Bedtime Profile panel controls
        const p = sc.getBedtimeProfile();
        document.querySelectorAll(".cfg-pill[data-cfg-preset]").forEach((b) => {
            b.classList.toggle("active", b.dataset.cfgPreset === p.preset);
        });
        document.querySelectorAll(".cfg-pill[data-cfg-timer]").forEach((b) => {
            b.classList.toggle("active", Number(b.dataset.cfgTimer) === Number(p.timerMin));
        });
        document.querySelectorAll(".cfg-pill[data-cfg-speed]").forEach((b) => {
            b.classList.toggle("active", Number(b.dataset.cfgSpeed) === Number(p.speedIdx));
        });
        const cDim = document.getElementById("cfg-dim-slider"), cDimVal = document.getElementById("cfg-dim-val");
        if (cDim) cDim.value = String(Math.round((p.dimLevel || 0.62) * 100));
        if (cDimVal) cDimVal.textContent = `${Math.round((p.dimLevel || 0.62) * 100)}%`;
        const togMap = [
            ["cfg-tog-dim",       `Red Dim: ${p.nightDim ? "On" : "Off"}`,                       !!p.nightDim],
            ["cfg-tog-drift",     `Auto-Drift: ${p.autoDrift ? "On" : "Off"}`,                   !!p.autoDrift],
            ["cfg-tog-zen",       `Zen Clean: ${p.zenClean ? "On" : "Off"}`,                     !!p.zenClean],
            ["cfg-tog-quiet",     `Quiet Clicks: ${p.muteClicksInSleep ? "On" : "Off"}`,         !!p.muteClicksInSleep],
            ["cfg-tog-autopause", `Pause Colony When Timer Ends: ${p.autoPauseOnEnd !== false ? "On" : "Off"}`, p.autoPauseOnEnd !== false]
        ];
        for (const [id, lbl, isOn] of togMap) {
            const el = document.getElementById(id);
            if (el) { el.textContent = lbl; el.classList.toggle("on", isOn); }
        }

        // Live controls
        const names = { off: "Off", cozy: "Cozy Mix", rain: "Gentle Rain", earth: "Earth Hum", crickets: "Night Crickets", custom: "Custom Mix" };
        const ps = document.getElementById("sleep-preset-status");
        if (ps) ps.textContent = names[sc.preset] || sc.preset;
        document.querySelectorAll(".sleep-pill-btn[data-sound-preset]").forEach((b) => {
            b.classList.toggle("active", b.dataset.soundPreset === sc.preset);
        });
        document.querySelectorAll(".sleep-pill-btn[data-sleep-min]").forEach((b) => {
            b.classList.toggle("active", Number(b.dataset.sleepMin) === sc.timerDurationMin);
        });
        const sl = document.getElementById("sleep-vol-slider"), vv = document.getElementById("sleep-vol-val");
        if (sl) sl.value = String(Math.round(sc.volume * 100));
        if (vv) vv.textContent = `${Math.round(sc.volume * 100)}%`;

        for (const k of ["earth", "rain", "crickets", "rustle"]) {
            const pct = Math.round((sc.layers[k] || 0) * 100);
            const inp = document.getElementById(`mix-${k}`), valEl = document.getElementById(`mix-${k}-val`);
            if (inp) inp.value = String(pct);
            if (valEl) valEl.textContent = `${pct}%`;
        }

        const dl = document.getElementById("dim-level-slider"), dlv = document.getElementById("dim-level-val");
        if (dl) dl.value = String(Math.round(sc.dimLevel * 100));
        if (dlv) dlv.textContent = `${Math.round(sc.dimLevel * 100)}%`;

        const dimBtn = document.getElementById("btn-night-dim");
        if (dimBtn) { dimBtn.textContent = `Red-Light Dim: ${sc.nightDim ? "On" : "Off"}`; dimBtn.classList.toggle("on", sc.nightDim); }
        const driftBtn = document.getElementById("btn-auto-drift");
        if (driftBtn) { driftBtn.textContent = `Auto-Drift: ${sc.autoDrift ? "On" : "Off"}`; driftBtn.classList.toggle("on-drift", sc.autoDrift); }
        const zenBtn = document.getElementById("btn-zen-clean");
        if (zenBtn) { zenBtn.textContent = `Zen Clean: ${sc.zenClean ? "On" : "Off"}`; zenBtn.classList.toggle("on-calm", sc.zenClean); }
        const qBtn = document.getElementById("btn-sleep-quiet");
        if (qBtn) { qBtn.textContent = `Quiet Clicks: ${sc.muteClicksInSleep ? "On" : "Off"}`; qBtn.classList.toggle("on-calm", sc.muteClicksInSleep); }
        const sfxBtn = document.getElementById("btn-toggle-sfx");
        if (sfxBtn) { sfxBtn.textContent = `Game SFX: ${this.sound.enabled ? "On" : "Muted"}`; sfxBtn.classList.toggle("on-calm", this.sound.enabled); }
        this._syncSleepTimerDisplay();
    }

    _stepAutoCameraDrift(baseDt) {
        if (!this.soundscape || !this.soundscape.autoDrift || this.isPaused || !this.world) return;
        if (this.pointers.size > 0 || Date.now() < this.driftYieldUntil) return;

        const w = this.world, cs = w.cellSize;
        const pts = [];
        if (w.queenRow >= w.surfaceRow) pts.push({ x: w.queenCol * cs, y: w.queenRow * cs, scale: 1.95 });
        if (w.pupaeCarved) pts.push({ x: w.pupaeCol * cs, y: w.pupaeRow * cs, scale: 1.85 });
        if (w.granaryCarved) pts.push({ x: w.granaryCol * cs, y: w.granaryRow * cs, scale: 1.90 });
        if (w.deepCarved) pts.push({ x: w.deepCol * cs, y: w.deepRow * cs, scale: 1.85 });
        // Always include peaceful surface entrance & bioactive ground view
        pts.push({ x: w.nestCol * cs, y: (w.surfaceRow - 1.5) * cs, scale: 1.65 });
        if (this.species.tendsAphids) pts.push({ x: w.aphidPlantCol * cs, y: (w.surfaceRow - 2.5) * cs, scale: 1.80 });
        if (pts.length === 0) return;

        // Smooth ~14-second sine-eased glide between each chamber stop
        this.driftClock += baseDt * 0.00115;
        const n = pts.length;
        const idx0 = Math.floor(this.driftClock) % n;
        const idx1 = (idx0 + 1) % n;
        const frac = this.driftClock - Math.floor(this.driftClock);
        // Dwell gently for the first 35% of each segment, then ease-in-out smoothly
        const moveT = frac < 0.35 ? 0 : (frac - 0.35) / 0.65;
        const ease = 0.5 - 0.5 * Math.cos(moveT * Math.PI);

        const p0 = pts[idx0], p1 = pts[idx1];
        const tx = p0.x + (p1.x - p0.x) * ease;
        const ty = p0.y + (p1.y - p0.y) * ease;
        const ts = p0.scale + (p1.scale - p0.scale) * ease;

        const targetOffX = this.canvas.width * 0.5 - tx * ts;
        const targetOffY = this.canvas.height * 0.5 - ty * ts;
        const lerpRate = Math.min(0.08, 0.025 * baseDt);
        this.cam.scale += (ts - this.cam.scale) * lerpRate;
        this.cam.offsetX += (targetOffX - this.cam.offsetX) * lerpRate;
        this.cam.offsetY += (targetOffY - this.cam.offsetY) * lerpRate;
        this._clampCamera();
    }

    openBadgesModal() {
        this.badges.evaluate(this);
        document.getElementById("badges-summary").textContent = `Unlocked ${this.badges.getCount()} of ${this.badges.getTotal()} badges across your 3-Colony Terrarium Rack.`;
        document.getElementById("badges-grid").innerHTML = this.badges.renderListHTML();
        document.getElementById("badges-modal").classList.remove("hidden");
    }

    _syncSpeedUI() {
        const preset = SPEED_PRESETS[this.speedIndex];
        const sb = document.getElementById("btn-speed"), pb = document.getElementById("btn-pause"), bn = document.getElementById("pause-banner"), ml = document.getElementById("menu-speed-label");
        if (sb) sb.textContent = preset.label;
        if (pb) { pb.innerHTML = this.isPaused ? "&#9654;" : "&#10074;&#10074;"; pb.classList.toggle("paused", this.isPaused); }
        if (bn) bn.classList.toggle("show", this.isPaused);
        if (ml) ml.textContent = this.isPaused ? "Paused" : preset.desc;
        document.querySelectorAll(".spd-pill").forEach((p) => p.classList.toggle("active", !this.isPaused && Number(p.dataset.speedIdx) === this.speedIndex));
    }

    _getStageText() {
        if (!this.queen) return "Founding";
        if (this.alates.length > 0) return "Nuptial Flight Swarm!";
        if (this.isInDiapause()) return "Diapause Cluster";
        if (this.hydration < 28) return "Low Hydration! Drop Water";
        const p = this.queen.phase;
        if (p === "searching") return "Queen Searching";
        if (p === "digging_shaft") return "Digging Burrow";
        if (p === "carving_chamber") return "Carving Cell";
        if (p === "foraging" || p === "returning") return "Queen Foraging";
        if (p === "founding") return this.world.entranceSealed ? `Claustral (${this.broodItems.length})` : `Founding (${this.broodItems.length})`;
        if (this.ants.length < 8) return "Nanitic Stage";
        if (this.ants.length < 16) return "Growing Colony";
        return "Mature Colony";
    }

    _resize() {
        const wrap = this.canvas.parentElement;
        if (!wrap) return;
        this.canvas.width = wrap.clientWidth; this.canvas.height = wrap.clientHeight; this._clampCamera();
    }

    _clampCamera() {
        this.cam.scale = Math.max(1.0, Math.min(3.5, this.cam.scale));
        const maxPanX = this.canvas.width * (this.cam.scale - 1), maxPanY = this.canvas.height * (this.cam.scale - 1);
        this.cam.offsetX = Math.min(0, Math.max(-maxPanX, this.cam.offsetX));
        this.cam.offsetY = Math.min(0, Math.max(-maxPanY, this.cam.offsetY));
        const rb = document.getElementById("zoom-reset");
        if (rb) { if (this.cam.scale > 1.05) { rb.style.display = "block"; rb.textContent = `Reset (${this.cam.scale.toFixed(1)}x)`; } else rb.style.display = "none"; }
    }

    screenToWorld(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        return { x: (clientX - rect.left - this.cam.offsetX) / this.cam.scale, y: (clientY - rect.top - this.cam.offsetY) / this.cam.scale };
    }

    spawnTrophallaxisFx(x, y) { if (this.trophFx.length <= 30) this.trophFx.push({ x, y, life: 22, maxLife: 22 }); }
    spawnChemicalMistPx(x, y, color = "#ebe15f") {
        if (this.mistParticles.length <= 48) this.mistParticles.push({ x: x + (Math.random() - 0.5) * 4, y, vx: (Math.random() - 0.5) * 0.4, vy: -0.25 - Math.random() * 0.25, r: 3 + Math.random() * 2, life: 24, color });
    }
    spawnChemicalMist(col, row, color = "#ebe15f") { const cs = this.world.cellSize; this.spawnChemicalMistPx(col * cs + cs * 0.5, row * cs + cs * 0.2, color); }

    spawnLadybug(count = 1) {
        if (!this.species.tendsAphids || this.isSnowingNow() || this.ladybugs.length >= 4) return;
        const base = this.world.getShrubBasePos();
        for (let i = 0; i < count; i++) {
            const branch = Math.floor(Math.random() * SHRUB_BRANCHES.length), target = evalBranchPos(base.x, base.y, branch, 0.96);
            this.ladybugs.push({ x: Math.random() < 0.5 ? this.canvas.width + 12 : -12, y: Math.max(12, target.y - 25 - Math.random() * 20), targetX: target.x, targetY: target.y, branch, hp: 16, state: "flying", eatTimer: 0 });
        }
    }

    _checkTrophallaxis() {
        const n = this.ants.length;
        if (n < 2) return;
        const cs = this.world.cellSize;
        for (let i = 0; i < n; i++) {
            const a = this.ants[i];
            if (a.climbState || a.caste === "replete" || a.trophTimer > 0 || a.trophCooldown > 0 || a.crop < 0.55) continue;
            if (this.queen && (this.queen.phase === "established" || this.queen.phase === "founding") && this.queen.reserves < 85 && Math.abs(a.c - this.queen.c) <= 2 && Math.abs(a.r - this.queen.r) <= 2) {
                a.crop -= 0.25; this.queen.reserves = Math.min(100, this.queen.reserves + 18); a.trophTimer = 20; a.trophCooldown = 70;
                a.targetAngle = Math.atan2(this.queen.r - a.r, this.queen.c - a.c);
                this.spawnTrophallaxisFx(((a.c + this.queen.c) * 0.5) * cs + 3, ((a.r + this.queen.r) * 0.5) * cs + 3);
                this.stats.trophallaxis++; continue;
            }
            for (let j = i + 1; j < n; j++) {
                const b = this.ants[j];
                if (b.climbState || b.caste === "replete" || b.trophTimer > 0 || b.trophCooldown > 0 || b.crop > 0.38) continue;
                if (Math.abs(a.c - b.c) <= 1 && Math.abs(a.r - b.r) <= 1) {
                    const avg = (a.crop + b.crop) * 0.5;
                    a.crop = avg; b.crop = avg; a.trophTimer = 20; b.trophTimer = 20; a.trophCooldown = 80; b.trophCooldown = 80;
                    a.targetAngle = Math.atan2(b.r - a.r, b.c - a.c); b.targetAngle = Math.atan2(a.r - b.r, a.c - b.c);
                    this.spawnTrophallaxisFx(((a.c + b.c) * 0.5) * cs + 3, ((a.r + b.r) * 0.5) * cs + 3);
                    this.stats.trophallaxis++; break;
                }
            }
        }
    }

    getSlotKey(slot = this.activeSlot) { return `${SLOT_SAVE_PREFIX}${slot}`; }

    getSlotSummary(slot) {
        try {
            let raw = localStorage.getItem(this.getSlotKey(slot));
            if (!raw && slot === 1) {
                for (const k of LEGACY_SAVE_KEYS) { raw = localStorage.getItem(k); if (raw) break; }
            }
            if (!raw) return null;
            const d = JSON.parse(raw);
            if (!d || !d.speciesKey || !SPECIES_CONFIG[d.speciesKey]) return null;
            const sp = SPECIES_CONFIG[d.speciesKey];
            const ants = Array.isArray(d.ants) ? d.ants.length + 1 : 1;
            const day = (d.stats && d.stats.days) ? d.stats.days : 1;
            const savedAt = typeof d.savedAt === "number" ? d.savedAt : 0;
            return { slot, speciesKey: d.speciesKey, name: sp.name, city: sp.habitat.city, ants, day, savedAt };
        } catch (err) { return null; }
    }

    _updateSpeciesBadge() {
        const el = document.getElementById("btn-species");
        if (el && this.species) el.textContent = `#${this.activeSlot} ${this.species.name}`;
        const clr = document.getElementById("btn-clear-save");
        if (clr) clr.textContent = `Reset Terrarium #${this.activeSlot} Only`;
    }

    renderTerrariumRack() {
        const buildHTML = () => {
            let html = "";
            for (let s = 1; s <= MAX_SLOTS; s++) {
                const isAct = s === this.activeSlot;
                const info = (isAct && !this.pendingNewSlot && this.species)
                    ? { name: this.species.name, city: this.species.habitat.city, ants: this.ants.length + 1, day: this.stats.days }
                    : this.getSlotSummary(s);
                const cls = `rack-slot${isAct ? " active" : ""}${!info ? " empty" : ""}`;
                const badge = isAct ? `<span class="rack-pill">ACTIVE</span>` : (info ? "" : `<span style="color:#7ee36f;">+</span>`);
                const title = info ? info.name : "Empty Slot";
                const meta = info ? `Day ${info.day} • ${info.ants} ants` : "Tap to found";
                const awayMs = (!isAct && info && info.savedAt) ? (Date.now() - info.savedAt) : 0;
                const idleTag = awayMs >= IDLE_MIN_MS ? `<div class="rack-idle">${formatAwayDuration(Math.min(awayMs, IDLE_MAX_MS))} idle</div>` : "";
                html += `<div class="${cls}" data-slot="${s}">` +
                        `<div class="rack-slot-num"><span>#${s}</span>${badge}</div>` +
                        `<div class="rack-slot-name">${title}</div>` +
                        `<div class="rack-slot-meta">${meta}</div>` +
                        idleTag +
                        `</div>`;
            }
            return html;
        };
        const html = buildHTML();
        for (const id of ["species-rack-grid", "menu-rack-grid"]) {
            const container = document.getElementById(id);
            if (!container) continue;
            container.innerHTML = html;
            container.querySelectorAll(".rack-slot").forEach((card) => {
                card.addEventListener("click", () => {
                    this.sound.unlock();
                    this.switchSlot(Number(card.dataset.slot), id === "menu-rack-grid");
                });
            });
        }
        const hint = document.getElementById("species-rack-hint");
        if (hint) {
            const cur = this.getSlotSummary(this.activeSlot);
            hint.textContent = cur
                ? `Terrarium #${this.activeSlot} has ${cur.name} (Day ${cur.day}). Tap an Empty Slot above to keep it, or tap a species to replace #${this.activeSlot}.`
                : `Terrarium #${this.activeSlot} is empty! Tap any species below to found a new colony here.`;
        }
    }

    switchSlot(targetSlot, fromMenu = false) {
        if (targetSlot < 1 || targetSlot > MAX_SLOTS) return;
        if (targetSlot === this.activeSlot) {
            if (fromMenu) document.getElementById("logs-modal").classList.add("hidden");
            return;
        }
        // Always save current live colony before switching (unless currently picking a species for an empty slot)
        if (!this.pendingNewSlot) {
            this.saveColony(false);
            this.prevActiveSlot = this.activeSlot;
        }
        this.activeSlot = targetSlot;

        const existing = this.getSlotSummary(targetSlot);
        if (existing && this.loadColony(targetSlot)) {
            this.pendingNewSlot = false;
            this.prevActiveSlot = targetSlot;
            localStorage.setItem(ACTIVE_SLOT_KEY, String(this.activeSlot));
            this.currentWx = this.wxService.getEffective(this.species, this.getSimSeasonKey(), this.manualRain);
            const idleRep = this.applyOfflineCatchUp(this.lastLoadedSavedAt, targetSlot);
            this.world.seasonGrassColor = this.currentSeason.grassColor;
            this.world.terrainDirty = true;
            this._syncSpeedUI(); this._syncWeatherUI(); this._syncFoodSubbarLabels(); this._updateSpeciesBadge();
            this.refreshLiveWeather(false);
            this.renderTerrariumRack();
            document.getElementById("species-modal").classList.add("hidden");
            document.getElementById("logs-modal").classList.add("hidden");
            this.sound.playClick(540);
            if (idleRep) this.showIdleReport(idleRep);
            else showToast(`Switched to #${targetSlot}: ${this.species.name} (Day ${this.stats.days}, ${this.ants.length + 1} ants)!`);
        } else {
            // Empty slot -> guard autosave until user picks a species!
            this.pendingNewSlot = true;
            this.sound.playClick(460);
            document.getElementById("logs-modal").classList.add("hidden");
            document.getElementById("species-modal").classList.remove("hidden");
            this.renderTerrariumRack();
            showToast(`Terrarium #${targetSlot} selected — pick a species to found!`);
        }
    }

    takeSnapshot() {
        try {
            // Render a crisp frame first
            this.render();
            const out = document.createElement("canvas");
            out.width = this.canvas.width;
            out.height = this.canvas.height;
            const octx = out.getContext("2d");
            octx.drawImage(this.canvas, 0, 0);

            // Clean unobtrusive terrarium museum stamp at bottom-right
            const wx = this.currentWx || { city: this.species.habitat.city, tempF: "--", condition: "" };
            const stamp = `Terrarium #${this.activeSlot} • ${this.species.name} (${this.species.scientific}) • Day ${this.stats.days} • ${this.ants.length + 1} Ants • ${wx.city} ${wx.tempF}°F`;
            octx.font = "600 10.5px system-ui, sans-serif";
            const tw = octx.measureText(stamp).width;
            const padX = 10, boxH = 22;
            const bx = Math.max(6, out.width - tw - padX * 2 - 8);
            const by = out.height - boxH - 8;
            octx.fillStyle = "rgba(18, 14, 11, 0.80)";
            octx.beginPath();
            if (octx.roundRect) octx.roundRect(bx, by, tw + padX * 2, boxH, 6);
            else octx.rect(bx, by, tw + padX * 2, boxH);
            octx.fill();
            octx.strokeStyle = "rgba(245, 204, 71, 0.55)";
            octx.lineWidth = 1;
            octx.stroke();
            octx.fillStyle = "#f5e6c4";
            octx.textBaseline = "middle";
            octx.fillText(stamp, bx + padX, by + boxH * 0.52);

            // Shutter flash & sound
            const fl = document.getElementById("shutter-flash");
            if (fl) {
                fl.classList.add("flash");
                requestAnimationFrame(() => requestAnimationFrame(() => fl.classList.remove("flash")));
            }
            this.sound.playShutter();

            const url = out.toDataURL("image/png");
            const a = document.createElement("a");
            a.href = url;
            a.download = `ant_terrarium_slot${this.activeSlot}_${this.speciesKey}_day${this.stats.days}.png`;
            a.click();
            showToast(`PNG Snapshot saved (#${this.activeSlot} ${this.species.name})!`);
        } catch (err) {
            this.logger.logError("takeSnapshot", "MEDIUM", "SnapshotError", err.message, err.stack);
            showToast("Snapshot failed — see error log.");
        }
    }

    applyOfflineCatchUp(savedAt, slotNum = this.activeSlot) {
        if (!savedAt || typeof savedAt !== "number") return null;
        const rawElapsedMs = Date.now() - savedAt;
        if (rawElapsedMs < IDLE_MIN_MS) return null;

        const capped = rawElapsedMs > IDLE_MAX_MS;
        const elapsedMs = Math.min(IDLE_MAX_MS, rawElapsedMs);
        const elapsedMin = elapsedMs / 60000;
        const elapsedHours = elapsedMin / 60;
        const simDays = elapsedHours / 2.0; // Calm pacing: 1 sim day per 2 real hours away (max 12 days / 24h)

        const beforeAnts = this.ants.length;
        const beforeFood = this.foodStored;
        const beforeProt = this.proteinStored;
        const beforeCompost = this.stats.wasteComposted || 0;
        const beforePupaeCarved = this.world.pupaeCarved;
        const beforeGranaryCarved = this.world.granaryCarved;
        const beforeDeepCarved = this.world.deepCarved;
        const highlights = [];

        // Advance calendar gently
        const prevTod = this.timeOfDay;
        const totalTod = prevTod + simDays;
        const wholeDays = Math.floor(totalTod);
        this.timeOfDay = totalTod % 1.0;
        if (wholeDays > 0) {
            this.stats.days += wholeDays;
            if (this.wxService.mode === "sim") {
                this.seasonDayCounter += wholeDays;
                while (this.seasonDayCounter >= DAYS_PER_SEASON) {
                    this.seasonDayCounter -= DAYS_PER_SEASON;
                    this.simSeasonIdx = (this.simSeasonIdx + 1) % this.species.habitat.seasonCycle.length;
                }
            }
        }
        this.currentWx = this.wxService.getEffective(this.species, this.getSimSeasonKey(), this.manualRain);

        // Diapause check: colony sleeps safely & conserves resources!
        if (this.isInDiapause()) {
            const isoCompost = Math.min(this.refusePileCount, Math.floor(elapsedMin / 45));
            if (isoCompost > 0) {
                this.refusePileCount -= isoCompost;
                this.stats.wasteComposted = (this.stats.wasteComposted || 0) + isoCompost;
            }
            if (this.isRainingNow()) this.hydration = Math.min(100, this.hydration + 10);
            else this.hydration = Math.max(52, this.hydration - elapsedHours * 0.4);
            highlights.push(`Winter Diapause (${this.currentWx.tempF}°F) — colony huddled safely and conserved stores.`);
            this.addJournal(`Offline ${formatAwayDuration(elapsedMs)} (Diapause): colony rested safely.`);
            this.saveColony(false);
            return {
                slot: slotNum, speciesName: this.species.name, foodLabel: this.species.foodLabel,
                awayStr: formatAwayDuration(elapsedMs) + (capped ? " (24h cap)" : ""),
                deltaAnts: 0, deltaFood: 0, deltaProt: 0,
                broodNow: this.broodItems.length, composted: isoCompost,
                hydration: Math.round(this.hydration), highlights
            };
        }

        // 1. Founding Queen excavation catch-up if she was still digging
        if (this.queen && (this.queen.phase === "searching" || this.queen.phase === "digging_shaft" || this.queen.phase === "carving_chamber") && elapsedMin >= 3) {
            this.queen.hasWings = false;
            const w = this.world;
            for (let r = w.surfaceRow; r <= w.targetFoundingRow; r++) {
                w.cells[w.idx(w.nestCol, r)] = 0; w.cells[w.idx(w.nestCol + 1, r)] = 0;
            }
            w.queenCol = w.nestCol; w.queenRow = w.targetFoundingRow;
            w._carveEllipse(w.queenCol, w.queenRow, 4, 2);
            if (this.species.usesCarton) w.applyCartonLiningAround(w.queenCol, w.queenRow, 5);
            if (this.species.foundingMode === "claustral" || this.species.foundingMode === "fungus") {
                w.sealClaustralEntrance();
                if (this.species.foundingMode === "fungus" && this.fungusSize < 6) this.fungusSize = 6;
            }
            w.rebuildNavigation(); w.terrainDirty = true;
            this.queen.c = w.queenCol; this.queen.r = w.queenRow;
            this.queen.prevC = w.queenCol; this.queen.prevR = w.queenRow;
            this.queen.phase = "founding";
            highlights.push(`Queen finished excavating her founding cell!`);
        }

        // 2. Bioactive Clean-Up Crew composting (Isopods & Springtails)
        const isoPower = Math.max(1, this.isopods.length);
        const compostedRefuse = Math.min(this.refusePileCount, Math.floor((elapsedMin / 14) * isoPower));
        if (compostedRefuse > 0) {
            this.refusePileCount -= compostedRefuse;
            this.stats.wasteComposted = (this.stats.wasteComposted || 0) + compostedRefuse;
            if (this.isopods.length > 0) {
                for (let i = 0; i < compostedRefuse; i++) this.isopods[i % this.isopods.length].composted++;
            }
        }
        const cleanedCorpses = this.corpses.length;
        if (cleanedCorpses > 0 && elapsedMin >= 5) {
            this.corpses = [];
            this.stats.burials += cleanedCorpses;
        }

        // 3. Cooperative Heavy-Prey Hauling & Surface Resource Foraging
        const foragers = this.ants.filter((a) => a.caste === "forager").length;
        const majors = this.ants.filter((a) => a.caste === "major").length;
        let coopHauled = 0;
        if (!this.world.entranceSealed && (foragers + majors) >= 2 && elapsedMin >= 6 && this.wildPrey.length > 0) {
            for (let i = this.wildPrey.length - 1; i >= 0; i--) {
                const wp = this.wildPrey[i];
                this.proteinStored += wp.rewardProtein;
                this.foodStored += wp.rewardSugar;
                if (this.species.usesFungus) this.fungusSize = Math.min(44, this.fungusSize + 3.5);
                this.stats.foodHarvested += wp.rewardProtein;
                this.stats.coopHauls++;
                coopHauled++;
                this.wildPrey.splice(i, 1);
            }
            if (coopHauled > 0) highlights.push(`Workers cooperatively hauled ${coopHauled} surface prey home!`);
        }

        if (!this.world.entranceSealed && (foragers > 0 || (this.species.foundingMode === "semi-claustral" && this.queen))) {
            let harvestBudget = Math.min(48, Math.max(1, Math.round((Math.max(1, foragers) * 1.35) * elapsedHours + 1)));
            // Harvest existing dropped surface food first
            for (let i = this.foods.length - 1; i >= 0 && harvestBudget > 0; i--) {
                const f = this.foods[i];
                const take = Math.min(f.units, harvestBudget);
                for (let k = 0; k < take; k++) this.deliverFood(f.type || "sugar");
                f.units -= take;
                harvestBudget -= take;
                if (f.units <= 0) this.foods.splice(i, 1);
            }
            // Ambient wild foraging (dew, aphids, stray insects, seeds/leaves)
            if (harvestBudget > 0 && !this.isSnowingNow()) {
                const wildCarb = Math.min(18, Math.floor(harvestBudget * 0.55));
                const wildProt = Math.min(10, Math.floor(harvestBudget * 0.25));
                if (wildCarb > 0) {
                    this.foodStored += wildCarb;
                    this.stats.foodHarvested += wildCarb;
                    if (this.species.usesFungus) this.fungusSize = Math.min(44, this.fungusSize + wildCarb * 0.65);
                }
                if (wildProt > 0) {
                    this.proteinStored += wildProt;
                    this.stats.foodHarvested += wildProt;
                }
                if (this.species.tendsAphids) this.aphidHoneydew = Math.min(15, this.aphidHoneydew + Math.floor(elapsedHours * 2));
            }
        }

        // 4. Hydration balance (safe offline floor at 32% so colonies never desiccate overnight)
        if (this.isRainingNow()) {
            this.hydration = Math.min(100, this.hydration + elapsedHours * 14);
        } else if (this.species.usesRepletes && this.world.deepCarved) {
            this.hydration = Math.min(100, this.hydration + elapsedHours * 4);
        } else {
            const dryFactor = (this.currentWx && this.currentWx.humidity < 40) ? 1.3 : 1.0;
            this.hydration = Math.max(32, this.hydration - elapsedHours * 1.9 * (this.species.hydrationDrain || 0.6) * dryFactor);
        }

        // 5. Brood Growth, Queen Egg-Laying & Worker Eclosion (stepped cleanly in slices)
        const slices = Math.min(24, Math.max(1, Math.round(elapsedMin / 6)));
        const sliceMin = elapsedMin / slices;
        const seasonMult = this.currentWx.tempF < 55 ? 0.5 : (this.currentSeason.broodMult || 1.0);
        const bioBonus = this.springtails.length > 0 ? 1.05 : 1.0;
        const stageRate = (sliceMin / (7.2 * (this.species.broodDuration / 145))) * seasonMult * bioBonus;
        let newAntsEclosed = 0;
        const maxOfflineEclose = 18;

        for (let s = 0; s < slices; s++) {
            // Advance existing brood
            for (let i = this.broodItems.length - 1; i >= 0; i--) {
                const b = this.broodItems[i];
                if (b.stage === "egg") {
                    b.progress += stageRate * 1.1;
                    if (b.progress >= 1.0) { b.stage = "larva"; b.progress = 0; }
                } else if (b.stage === "larva") {
                    const hasFood = b.isNanitic || this.proteinStored > 0 || (this.species.usesFungus && this.fungusSize > 3) || (this.species.hasBeard && this.foodStored > 1) || (this.queen && this.queen.reserves > 12);
                    if (hasFood) {
                        b.progress += stageRate * 0.92;
                        if (b.progress >= 1.0) { b.stage = "pupa"; b.progress = 0; if (this.world.pupaeCarved) b.zone = "dry"; }
                    }
                } else if (b.stage === "pupa") {
                    b.progress += stageRate * (b.zone === "dry" ? 1.25 : 1.0);
                    if (b.progress >= 1.0 && newAntsEclosed < maxOfflineEclose && this.ants.length < this.maxAnts) {
                        this.broodItems.splice(i, 1);
                        this._ecloseFromPupa(b.isNanitic, b.zone);
                        newAntsEclosed++;
                        if (this.queen && this.queen.phase === "founding" && this.ants.length >= 2 && !this.world.entranceSealed) {
                            this.queen.phase = "established";
                            this.world._carveEllipse(this.world.queenCol, this.world.queenRow, 5, 3);
                            highlights.push("First Nanitics opened the nest entrance!");
                        }
                    }
                }
            }
            // Queen lays new eggs if resources permit
            if (this.queen && (this.queen.phase === "founding" || this.queen.phase === "established") && this.ants.length < this.maxAnts) {
                const maxBrood = this.queen.phase === "founding" ? 5 : Math.min(28, 6 + Math.floor(this.ants.length * 0.45));
                if (this.broodItems.length < maxBrood) {
                    if (this.queen.phase === "founding" && (this.queen.reserves >= 14 || this.proteinStored >= 1)) {
                        if (this.proteinStored >= 1) this.proteinStored--; else this.queen.reserves -= 14;
                        this.broodItems.push({ stage: "egg", progress: 0, isNanitic: true, zone: "humid" });
                    } else if (this.queen.phase === "established") {
                        if (this.proteinStored >= 1) { this.proteinStored--; this.broodItems.push({ stage: "egg", progress: 0, isNanitic: false, zone: "humid" }); }
                        else if (this.species.usesFungus && this.fungusSize >= 6) { this.fungusSize = Math.max(4, this.fungusSize - 0.5); this.broodItems.push({ stage: "egg", progress: 0, isNanitic: false, zone: "humid" }); }
                        else if (this.species.hasBeard && this.foodStored >= 2) { this.foodStored -= 2; this.broodItems.push({ stage: "egg", progress: 0, isNanitic: false, zone: "humid" }); }
                    }
                }
            }
        }

        // 6. Gentle offline aging & automatic burial (capped & safe!)
        const ageDelta = Math.round(simDays * 1600);
        let offlineDeaths = 0;
        for (let i = this.ants.length - 1; i >= 0; i--) {
            const a = this.ants[i];
            a.age += ageDelta;
            a.crop = Math.max(0.45, a.crop);
            if (a.age >= (a.maxAge || 30000) && this.ants.length > 5 && offlineDeaths < 4 && !this.world.entranceSealed) {
                this.ants.splice(i, 1);
                this.stats.deaths++;
                this.stats.burials++;
                this.refusePileCount = Math.min(45, this.refusePileCount + 1);
                offlineDeaths++;
            }
        }

        if (!beforePupaeCarved && this.world.pupaeCarved) highlights.push(`Workers carved the <b>${this.species.chamberNames.upper}</b>!`);
        if (!beforeGranaryCarved && this.world.granaryCarved) highlights.push(`Workers carved the <b>${this.species.chamberNames.side}</b>!`);
        if (!beforeDeepCarved && this.world.deepCarved) highlights.push(`Colony expanded into the <b>${this.species.chamberNames.deep}</b>!`);
        if (compostedRefuse > 0) highlights.push(`Powder Blue Isopods composted <b>${compostedRefuse}</b> refuse piles.`);
        if (offlineDeaths > 0) highlights.push(`${offlineDeaths} elderly worker${offlineDeaths > 1 ? "s" : ""} passed naturally and were buried.`);
        if (highlights.length === 0) highlights.push("Colony tended brood, patrolled tunnels, and maintained nest hygiene.");

        const deltaAnts = this.ants.length - beforeAnts;
        const deltaFood = this.foodStored - beforeFood;
        const deltaProt = this.proteinStored - beforeProt;
        const awayStr = formatAwayDuration(elapsedMs) + (capped ? " (24h cap)" : "");

        this.addJournal(`Offline ${awayStr}: ${deltaAnts >= 0 ? "+" : ""}${deltaAnts} ants, ${deltaFood >= 0 ? "+" : ""}${deltaFood} ${this.species.foodLabel}, ${deltaProt >= 0 ? "+" : ""}${deltaProt} Pro.`);
        this.saveColony(false);

        return {
            slot: slotNum, speciesName: this.species.name, foodLabel: this.species.foodLabel,
            awayStr, deltaAnts, deltaFood, deltaProt,
            broodNow: this.broodItems.length, composted: compostedRefuse,
            hydration: Math.round(this.hydration), highlights
        };
    }

    showIdleReport(rep) {
        if (!rep) return;
        const modal = document.getElementById("idle-modal");
        if (!modal) return;
        const fmt = (n) => (n >= 0 ? `+${n}` : `${n}`);
        document.getElementById("idle-sub").textContent = `Terrarium #${rep.slot} • ${rep.speciesName} • Away ${rep.awayStr}`;
        document.getElementById("idle-ants").textContent = fmt(rep.deltaAnts);
        document.getElementById("idle-food").textContent = `${fmt(rep.deltaFood)} / ${fmt(rep.deltaProt)}`;
        document.getElementById("idle-brood").textContent = String(rep.broodNow);
        document.getElementById("idle-bio").textContent = `${rep.composted} / ${rep.hydration}%`;
        document.getElementById("idle-highlights").innerHTML = rep.highlights.map((h) => `<div>&bull; ${h}</div>`).join("");
        modal.classList.remove("hidden");
    }

    _buildSavePayload() {
        return {
            v: "3.6.1", savedAt: Date.now(), speedScaleV34: true, speciesKey: this.speciesKey, speedIndex: this.speedIndex, wxMode: this.wxService.mode,
            showPheromones: this.showPheromones, timeOfDay: this.timeOfDay, simSeasonIdx: this.simSeasonIdx, seasonDayCounter: this.seasonDayCounter,
            foodStored: this.foodStored, proteinStored: this.proteinStored, hydration: Number(this.hydration.toFixed(1)),
            fungusSize: this.fungusSize, aphidHoneydew: this.aphidHoneydew,
            pendingWaste: this.pendingWaste, refusePileCount: this.refusePileCount,
            stats: this.stats, broodItems: this.broodItems, corpses: this.corpses, journal: this.journal,
            queen: { c: this.queen.c, r: this.queen.r, phase: this.queen.phase, reserves: this.queen.reserves, hasWings: this.queen.hasWings },
            cols: this.world.cols, rows: this.world.rows, surfaceRow: this.world.surfaceRow, nestCol: this.world.nestCol,
            queenCol: this.world.queenCol, queenRow: this.world.queenRow, pupaeCol: this.world.pupaeCol, pupaeRow: this.world.pupaeRow, pupaeCarved: this.world.pupaeCarved,
            granaryCol: this.world.granaryCol, granaryRow: this.world.granaryRow, granaryCarved: this.world.granaryCarved,
            deepCol: this.world.deepCol, deepRow: this.world.deepRow, deepCarved: this.world.deepCarved,
            entranceSealed: this.world.entranceSealed, refuseCol: this.world.refuseCol, aphidPlantCol: this.world.aphidPlantCol,
            cells: Array.from(this.world.cells), foods: this.foods,
            isopods: this.isopods.map((iso) => [Number(iso.cFloat.toFixed(1)), iso.r, iso.isUnderground ? 1 : 0, iso.composted]),
            springtails: this.springtails.map((st) => [Number(st.cFloat.toFixed(1)), st.r]),
            wildPrey: this.wildPrey.map((wp) => [Number(wp.cFloat.toFixed(1)), wp.kind, wp.alive ? 1 : 0, Math.round(wp.hp)]),
            ants: this.ants.map((a) => [a.c, a.r, a.caste, a.carrying === "pupa" ? null : a.carrying, a.isNanitic ? 1 : 0, Math.round(a.age), Number(a.crop.toFixed(2)), a.morphClass || "", Math.round(a.maxAge || 20000)])
        };
    }

    saveColony(notify = false) {
        if (this.pendingNewSlot) return;
        try {
            localStorage.setItem(ACTIVE_SLOT_KEY, String(this.activeSlot));
            localStorage.setItem(this.getSlotKey(this.activeSlot), JSON.stringify(this._buildSavePayload()));
            if (notify) showToast(`Terrarium #${this.activeSlot} saved!`);
        } catch (err) { this.logger.logError("saveColony", "MEDIUM", "StorageError", err.message, err.stack); }
    }

    exportSaveJson() {
        try {
            const payload = this._buildSavePayload();
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `ant_colony_slot${this.activeSlot}_${this.speciesKey}_day${this.stats.days}.json`;
            a.click();
            URL.revokeObjectURL(url);
            showToast("Colony .json backup downloaded!");
        } catch (err) {
            this.logger.logError("exportSaveJson", "MEDIUM", "ExportError", err.message, err.stack);
            showToast("Could not export save file.");
        }
    }

    importSaveJson(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(String(reader.result || ""));
                if (!parsed || !parsed.cells || !SPECIES_CONFIG[parsed.speciesKey] || !parsed.queen) {
                    showToast("Invalid colony save .json file.");
                    return;
                }
                localStorage.setItem(this.getSlotKey(this.activeSlot), JSON.stringify(parsed));
                if (this.loadColony(this.activeSlot)) {
                    this.currentWx = this.wxService.getEffective(this.species, this.getSimSeasonKey(), this.manualRain);
                    this.world.seasonGrassColor = this.currentSeason.grassColor;
                    this.world.terrainDirty = true;
                    this._syncSpeedUI(); this._syncWeatherUI(); this._syncFoodSubbarLabels();
                    this.refreshLiveWeather(false);
                    showToast(`Imported ${this.species.name} colony (Day ${this.stats.days})!`);
                } else showToast("Import failed — corrupted save data.");
            } catch (err) {
                this.logger.logError("importSaveJson", "MEDIUM", "ImportError", err.message, err.stack);
                showToast("Could not read .json save file.");
            }
        };
        reader.readAsText(file);
    }

    loadColony(slot = this.activeSlot) {
        try {
            let raw = localStorage.getItem(this.getSlotKey(slot));
            if (!raw && slot === 1) {
                for (const k of LEGACY_SAVE_KEYS) { raw = localStorage.getItem(k); if (raw) break; }
            }
            if (!raw) return false;
            const d = JSON.parse(raw);
            if (!d || !d.cells || !SPECIES_CONFIG[d.speciesKey] || !d.queen) return false;

            this.speciesKey = d.speciesKey; this.species = SPECIES_CONFIG[this.speciesKey];
            this.lastLoadedSavedAt = typeof d.savedAt === "number" ? d.savedAt : 0;
            this.speedIndex = (d.speedScaleV34 && typeof d.speedIndex === "number" && d.speedIndex >= 0 && d.speedIndex < SPEED_PRESETS.length) ? d.speedIndex : 1;
            this.wxService.mode = d.wxMode === "sim" ? "sim" : "live";
            this.showPheromones = !!d.showPheromones; this.timeOfDay = d.timeOfDay ?? 0.25;
            this.simSeasonIdx = d.simSeasonIdx ?? d.seasonIndex ?? 0; this.seasonDayCounter = d.seasonDayCounter ?? 0;
            this.foodStored = d.foodStored ?? 0;
            this.proteinStored = typeof d.proteinStored === "number" ? d.proteinStored : Math.max(4, Math.floor((d.foodStored ?? 0) * 0.4));
            this.hydration = typeof d.hydration === "number" ? d.hydration : 84;
            this.fungusSize = d.fungusSize ?? 0;
            this.aphidHoneydew = d.aphidHoneydew ?? 8; this.pendingWaste = d.pendingWaste ?? 0; this.refusePileCount = d.refusePileCount ?? 0;
            this.stats = d.stats || { days: 1, soilDug: 0, foodHarvested: 0, raidersDefeated: 0, trophallaxis: 0, alatesFlown: 0, deaths: 0, burials: 0 };
            if (typeof this.stats.alatesFlown !== "number") this.stats.alatesFlown = 0;
            if (typeof this.stats.deaths !== "number") this.stats.deaths = 0;
            if (typeof this.stats.burials !== "number") this.stats.burials = 0;
            if (typeof this.stats.coopHauls !== "number") this.stats.coopHauls = 0;
            if (typeof this.stats.wasteComposted !== "number") this.stats.wasteComposted = 0;
            this.journal = Array.isArray(d.journal) ? d.journal : [{ day: this.stats.days, text: `Migrated ${this.species.name} colony to v3.1.0.` }];
            this.corpses = Array.isArray(d.corpses) ? d.corpses : [];
            this.broodItems = (Array.isArray(d.broodItems) ? d.broodItems : []).map((b) => ({ stage: b.stage || "egg", progress: b.progress || 0, isNanitic: !!b.isNanitic, zone: b.zone || "humid" }));

            this.world = new SoilWorld(this.canvas.width, this.canvas.height, this.species, 6);
            if (d.cols === this.world.cols && d.rows === this.world.rows && d.cells.length === this.world.cells.length) {
                this.world.cells = Uint8Array.from(d.cells); this.world.surfaceRow = d.surfaceRow; this.world.nestCol = d.nestCol;
                this.world.queenCol = d.queenCol ?? d.nestCol; this.world.queenRow = d.queenRow;
                if (d.pupaeCol) this.world.pupaeCol = d.pupaeCol; if (d.pupaeRow) this.world.pupaeRow = d.pupaeRow; this.world.pupaeCarved = !!d.pupaeCarved;
                if (d.granaryCol) this.world.granaryCol = d.granaryCol; if (d.granaryRow) this.world.granaryRow = d.granaryRow; this.world.granaryCarved = !!d.granaryCarved;
                if (d.deepCol) this.world.deepCol = d.deepCol; if (d.deepRow) this.world.deepRow = d.deepRow; this.world.deepCarved = !!d.deepCarved;
                this.world.entranceSealed = !!d.entranceSealed;
                if (d.refuseCol) this.world.refuseCol = d.refuseCol; if (d.aphidPlantCol) this.world.aphidPlantCol = d.aphidPlantCol;
            }
            this.world.terrainDirty = true; this.world.rebuildNavigation();

            this.queen = new FoundingQueen(d.queen.c, d.queen.r, this.species);
            this.queen.phase = d.queen.phase || "founding"; this.queen.reserves = d.queen.reserves ?? 60; this.queen.hasWings = !!d.queen.hasWings;
            this.foods = (Array.isArray(d.foods) ? d.foods : []).map((f) => ({ c: f.c, r: this.world.getSurfaceYCol(f.c), units: f.units, type: f.type || "sugar" }));
            this.raiders = []; this.ladybugs = []; this.mistParticles = []; this.trophFx = []; this.alates = [];
            if (Array.isArray(d.isopods) && d.isopods.length > 0) {
                this.isopods = d.isopods.map((arr) => { const iso = new Isopod(arr[0], arr[1], !!arr[2]); iso.composted = arr[3] || 0; return iso; });
            } else { this._seedBioactiveCrew(); }
            if (Array.isArray(d.springtails) && d.springtails.length > 0) {
                this.springtails = d.springtails.map((arr) => new Springtail(arr[0], arr[1]));
            } else if (this.springtails.length === 0) { this._seedSpringtails(); }
            this.wildPrey = Array.isArray(d.wildPrey) ? d.wildPrey.map((arr) => {
                const wp = new WildPrey(arr[0], this.world.getSurfaceYCol(Math.round(arr[0])), arr[1]);
                wp.alive = !!arr[2]; wp.hp = arr[3] ?? wp.maxHp; return wp;
            }) : [];
            this.ants = (d.ants || []).map((arr) => {
                const caste = arr[2] || "forager";
                const mc = arr[7] || (caste === "major" ? "major" : (caste === "replete" ? "replete" : (this.species.hasMinims && caste === "nurse" ? "minim" : (this.species.monomorphic ? null : "media"))));
                const a = new Ant(Math.min(this.world.cols - 2, Math.max(1, arr[0])), Math.min(this.world.rows - 2, Math.max(1, arr[1])), caste, !!arr[4], mc, this.species);
                a.carrying = arr[3] === "food" ? "sugar" : (arr[3] || null);
                a.age = arr[5] || 0; a.crop = typeof arr[6] === "number" ? arr[6] : 0.65;
                if (typeof arr[8] === "number" && arr[8] > 1000) a.maxAge = arr[8];
                return a;
            });

            this._updateSpeciesBadge();
            document.getElementById("btn-scent").classList.toggle("scent-on", this.showPheromones);
            document.getElementById("scent-legend").classList.toggle("show", this.showPheromones);
            document.getElementById("hud-food-label").innerHTML = `${this.species.foodLabel}:<span id="hud-food">${this.foodStored}</span>`;
            this._syncFoodSubbarLabels();
            return true;
        } catch (err) { this.logger.logError("loadColony", "MEDIUM", "LoadError", err.message, err.stack); return false; }
    }

    resetColony(speciesKey) {
        try {
            this.pendingNewSlot = false;
            this.prevActiveSlot = this.activeSlot;
            this.speciesKey = speciesKey; this.species = SPECIES_CONFIG[speciesKey];
            this.simSeasonIdx = 0; this.seasonDayCounter = 0; this.inspector.clear();
            this.currentWx = this.wxService.getEffective(this.species, this.getSimSeasonKey(), this.manualRain);
            this.world = new SoilWorld(this.canvas.width, this.canvas.height, this.species, 6);
            this.world.seasonGrassColor = this.currentSeason.grassColor;
            this.world.rebuildNavigation(); this.world.rebuildTerrainCache();

            const startCol = Math.max(8, this.world.nestCol - 11);
            this.queen = new FoundingQueen(startCol, this.world.getSurfaceYCol(startCol), this.species);
            this.ants = []; this.broodItems = []; this.foods = []; this.raiders = []; this.ladybugs = [];
            this.corpses = []; this.mistParticles = []; this.trophFx = []; this.alates = [];
            this.foodStored = 0; this.proteinStored = 3; this.hydration = 88;
            this.fungusSize = 0; this.aphidHoneydew = this.species.tendsAphids ? 6 : 0;
            this.pendingWaste = 0; this.refusePileCount = 0; this.timeOfDay = 0.22;
            this.stats = { days: 1, soilDug: 0, foodHarvested: 0, raidersDefeated: 0, trophallaxis: 0, alatesFlown: 0, deaths: 0, burials: 0, coopHauls: 0, wasteComposted: 0 };
            this.journal = [{ day: 1, text: `New ${this.species.name} (${this.species.scientific}) Founding Queen arrived in ${this.species.habitat.city}.` }];

            this.isopods = []; this.springtails = []; this.wildPrey = [];
            this._seedBioactiveCrew();
            this._seedSpringtails();

            // Drop balanced starter sugar + insect prey protein on surface!
            this.dropFood(Math.floor(this.world.cols * 0.28), 16, "sugar");
            this.dropFood(Math.floor(this.world.cols * 0.72), 14, "protein");

            this._updateSpeciesBadge();
            document.getElementById("hud-food-label").innerHTML = `${this.species.foodLabel}:<span id="hud-food">${this.foodStored}</span>`;
            this._syncFoodSubbarLabels();
            this._syncWeatherUI(); this.refreshLiveWeather(false); this.saveColony(false);
        } catch (err) { this.logger.logError("resetColony", "HIGH", "InitError", err.message, err.stack); }
    }

    _ecloseFromPupa(isNanitic, zone) {
        if (this.ants.length >= this.maxAnts) return;
        let caste = "nurse", morphClass = null;

        if (isNanitic) {
            caste = this.ants.length === 0 ? "nurse" : "forager";
            morphClass = this.species.hasMinims ? "minim" : (this.species.monomorphic ? null : "minor");
        } else if (this.species.usesRepletes && this.world.granaryCarved &&
                   this.ants.filter((a) => a.caste === "replete").length < Math.min(7, 1 + Math.floor(this.foodStored / 3))) {
            const rc = this.ants.filter((a) => a.caste === "replete").length;
            const rep = new Ant(this.world.granaryCol - 3 + (rc % 7), this.world.granaryRow - 2 + (rc % 2 === 0 ? 0 : 1), "replete", false, "replete", this.species);
            rep.crop = 0.85; this.ants.push(rep);
            if (rc === 0) { showToast("First golden Honeypot Replete hung from the larder ceiling!"); this.addJournal("First living Honeypot Replete hung from the larder ceiling."); }
            return;
        } else if (!this.species.monomorphic && this.ants.length >= this.species.majorUnlockAt && Math.random() < this.species.majorRatio) {
            caste = "major"; morphClass = "major";
            if (!this.ants.some((a) => a.caste === "major")) this.addJournal(`First ${this.species.name} Major Soldier eclosed!`);
        } else {
            const nurses = this.ants.filter((a) => a.caste === "nurse").length;
            caste = nurses < Math.max(2, Math.floor(this.ants.length * 0.24)) ? "nurse" : (Math.random() < 0.40 ? "digger" : "forager");
            if (this.species.hasMinims) morphClass = caste === "nurse" ? "minim" : "media";
            else if (!this.species.monomorphic) morphClass = Math.random() < 0.45 ? "minor" : "media";
        }

        const baseCol = (zone === "dry" && this.world.pupaeCarved) ? this.world.pupaeCol : this.world.queenCol;
        const baseRow = (zone === "dry" && this.world.pupaeCarved) ? this.world.pupaeRow : this.world.queenRow;
        this.ants.push(new Ant(Math.max(2, Math.min(this.world.cols - 3, baseCol + Math.floor(Math.random() * 3) - 1)), baseRow, caste, isNanitic, morphClass, this.species));

        if (this.world.entranceSealed && this.ants.length >= 2) {
            this.world.openClaustralEntrance(); this.world.rebuildNavigation(); this.ants[this.ants.length - 1].caste = "forager"; this.sound.playDig();
        }
        if (this.isopods.length >= 3 && !this.isopods[2].isUnderground && this.world.queenRow >= this.world.surfaceRow) { this.isopods[2].isUnderground = true; this.isopods[2].cFloat = this.world.queenCol; this.isopods[2].r = this.world.queenRow; }
        if (!this.world.pupaeCarved && this.ants.length >= 4) { this.world.carvePupaeNursery(); this.world.rebuildNavigation(); showToast(`Workers carved the ${this.species.chamberNames.upper}!`); this.addJournal(`Workers excavated the ${this.species.chamberNames.upper}.`); }
        if (!this.world.granaryCarved && this.ants.length >= 6) { this.world.carveGranaryChamber(); this.world.rebuildNavigation(); showToast(`Workers excavated the ${this.species.chamberNames.side}!`); this.addJournal(`Workers excavated the ${this.species.chamberNames.side}.`); }
        if (!this.world.deepCarved && this.ants.length >= 9) { this.world.carveDeepSpecialtyChamber(); this.world.rebuildNavigation(); showToast(`Colony expanded into the ${this.species.chamberNames.deep}!`); this.addJournal(`Colony expanded into the ${this.species.chamberNames.deep}.`); }
    }

    _seedBioactiveCrew() {
        const w = this.world;
        const surfIso1 = new Isopod(Math.max(4, w.refuseCol + 2), w.getSurfaceYCol(Math.max(4, w.refuseCol + 2)), false);
        const surfIso2 = new Isopod(Math.min(w.cols - 5, w.nestCol + 14), w.getSurfaceYCol(Math.min(w.cols - 5, w.nestCol + 14)), false);
        const underIso = new Isopod(w.queenCol, w.queenRow >= w.surfaceRow ? w.queenRow : w.getSurfaceYCol(w.queenCol), w.queenRow >= w.surfaceRow);
        this.isopods = [surfIso1, surfIso2, underIso];
    }

    _seedSpringtails() {
        const w = this.world;
        this.springtails = [];
        for (let i = 0; i < 5; i++) {
            const c = Math.max(4, Math.min(w.cols - 5, w.refuseCol - 2 + i * 2));
            this.springtails.push(new Springtail(c, w.getSurfaceYCol(c)));
        }
    }

    spawnWildPrey(col, kind = null) {
        if (this.wildPrey.length >= 3) { showToast("Max 3 heavy surface prey active at once!"); return; }
        const c = Math.max(5, Math.min(this.world.cols - 6, col));
        const chosen = kind || (Math.random() < 0.55 ? "cricket" : "beetle");
        const wp = new WildPrey(c, this.world.getSurfaceYCol(c), chosen);
        this.wildPrey.push(wp);
        this.sound.playClick(chosen === "cricket" ? 520 : 320);
        showToast(`Live ${wp.label} wandered onto the surface!`);
    }

    deliverHeavyPrey(prey) {
        const cs = this.world.cellSize;
        const count = prey.carriers.length;
        this.proteinStored += prey.rewardProtein;
        this.foodStored += prey.rewardSugar;
        if (this.species.usesFungus) this.fungusSize = Math.min(44, this.fungusSize + 3.5);
        this.stats.foodHarvested += prey.rewardProtein;
        this.stats.coopHauls++;
        for (let k = 0; k < 4; k++) {
            this.spawnTrophallaxisFx((this.world.nestCol + 0.5 + (Math.random() - 0.5) * 2) * cs, (this.world.surfaceRow - 0.5) * cs);
        }
        // Detach carriers cleanly with full bellies
        for (let i = prey.carriers.length - 1; i >= 0; i--) {
            const a = prey.carriers[i];
            a.crop = 1.0;
            a.restTimer = 18;
            a.detachCoop();
        }
        this.sound.playClick(620);
        showToast(`Co-op Haul! ${count} ants dragged ${prey.label} home (+${prey.rewardProtein} Pro)!`);
        if (this.stats.coopHauls === 1 || this.stats.coopHauls % 5 === 0) {
            this.addJournal(`Cooperative haul #${this.stats.coopHauls}: ${count} ants dragged a ${prey.label} home (+${prey.rewardProtein} Pro).`);
        }
    }

    dropFood(col, units = 18, type = null) {
        const c = Math.max(3, Math.min(this.world.cols - 4, col));
        const ft = type || this.foodDropType || "sugar";
        this.foods.push({ c, r: this.world.getSurfaceYCol(c), units, type: ft });
    }

    tryPickupFood(c, r) {
        for (let i = this.foods.length - 1; i >= 0; i--) {
            const f = this.foods[i];
            if (Math.abs(f.c - c) <= 2 && Math.abs(f.r - r) <= 3) {
                const ftype = f.type || "sugar";
                f.units -= 1;
                if (f.units <= 0) this.foods.splice(i, 1);
                return ftype;
            }
        }
        return null;
    }

    deliverFood(type = "sugar") {
        this.stats.foodHarvested++;
        if (type === "protein") {
            this.proteinStored += 2;
        } else if (type === "water") {
            this.hydration = Math.min(100, this.hydration + 14);
        } else {
            this.foodStored += 1;
            if (this.species.usesFungus) this.fungusSize = Math.min(44, this.fungusSize + 1.3);
        }
        if (Math.random() < 0.25) this.pendingWaste++;
    }

    spawnRaid(col) {
        if (this.world.entranceSealed || this.ants.length < 2) { showToast("Raise your first Nanitics before triggering a raid!"); return; }
        if (this.isSnowingNow() || this.currentWx.tempF < 46) { showToast("Too cold in the habitat for surface raids!"); return; }
        if (this.species.tendsAphids && Math.abs(col - this.world.aphidPlantCol) <= 8) { this.spawnLadybug(2); showToast("Ladybugs attacking the Aphid Shrub!"); this.sound.playClick(480); return; }
        const baseC = Math.max(5, Math.min(this.world.cols - 6, col));
        for (let i = 0; i < 4; i++) { const c = Math.max(3, Math.min(this.world.cols - 4, baseC + i - 1)); this.raiders.push({ c, r: this.world.getSurfaceYCol(c), hp: 22, slowTimer: 0, dir: c < this.world.nestCol ? 1 : -1 }); }
        this.sound.playClick(180);
    }

    _bindUI() {
        this.canvas.addEventListener("pointerdown", (e) => {
            this.sound.unlock(); this.driftYieldUntil = Date.now() + 12000; this.canvas.setPointerCapture(e.pointerId);
            this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (this.pointers.size === 1) this.wasGesture = false;
            else if (this.pointers.size === 2) {
                this.wasGesture = true;
                const pts = Array.from(this.pointers.values());
                this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
                this.lastPinchMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
            }
        });
        this.canvas.addEventListener("pointermove", (e) => {
            if (!this.pointers.has(e.pointerId)) return;
            const prev = this.pointers.get(e.pointerId); this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (this.pointers.size === 2) {
                const pts = Array.from(this.pointers.values());
                const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
                const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
                if (this.lastPinchDist > 0) {
                    const rect = this.canvas.getBoundingClientRect(), oldScale = this.cam.scale;
                    const newScale = Math.max(1.0, Math.min(3.5, oldScale * (dist / this.lastPinchDist)));
                    const mx = mid.x - rect.left, my = mid.y - rect.top;
                    this.cam.offsetX = mx - ((mx - this.cam.offsetX) / oldScale) * newScale + (mid.x - this.lastPinchMid.x);
                    this.cam.offsetY = my - ((my - this.cam.offsetY) / oldScale) * newScale + (mid.y - this.lastPinchMid.y);
                    this.cam.scale = newScale; this._clampCamera();
                }
                this.lastPinchDist = dist; this.lastPinchMid = mid;
            } else if (this.pointers.size === 1 && this.cam.scale > 1.05) {
                const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
                if (Math.hypot(dx, dy) > 3) { this.wasGesture = true; this.cam.offsetX += dx; this.cam.offsetY += dy; this._clampCamera(); }
            }
        });
        const endPointer = (e) => {
            const wasSingleTap = this.pointers.size === 1 && !this.wasGesture;
            this.pointers.delete(e.pointerId);
            if (this.pointers.size < 2) { this.lastPinchDist = 0; this.lastPinchMid = null; }
            if (wasSingleTap) {
                try {
                    const wp = this.screenToWorld(e.clientX, e.clientY), col = Math.floor(wp.x / this.world.cellSize), row = Math.floor(wp.y / this.world.cellSize);
                    if (this.activeTool === "food") {
                        if (this.foodDropType === "prey") {
                            this.spawnWildPrey(col);
                        } else {
                            const units = this.foodDropType === "water" ? 12 : (this.foodDropType === "protein" ? 14 : 18);
                            this.dropFood(col, units, this.foodDropType);
                            this.sound.playClick(this.foodDropType === "water" ? 560 : (this.foodDropType === "protein" ? 340 : 440));
                        }
                    } else if (this.activeTool === "nudge") {
                        if (row > this.world.surfaceRow + 2) { this.world.digNudge = { col, row, ttl: 260 }; this.sound.playClick(300); }
                    } else if (this.activeTool === "raid") this.spawnRaid(col);
                    else if (this.activeTool === "inspect") this.inspector.inspectAt(wp.x, wp.y, col, row);
                } catch (err) { this.logger.logError("pointerup", "MEDIUM", "InputError", err.message, err.stack); }
            }
        };
        this.canvas.addEventListener("pointerup", endPointer);
        this.canvas.addEventListener("pointercancel", endPointer);
        this.canvas.addEventListener("wheel", (e) => {
            e.preventDefault(); this.driftYieldUntil = Date.now() + 12000;
            const rect = this.canvas.getBoundingClientRect(), mx = e.clientX - rect.left, my = e.clientY - rect.top, oldScale = this.cam.scale;
            const newScale = Math.max(1.0, Math.min(3.5, oldScale * (e.deltaY < 0 ? 1.15 : 0.87)));
            this.cam.offsetX = mx - ((mx - this.cam.offsetX) / oldScale) * newScale;
            this.cam.offsetY = my - ((my - this.cam.offsetY) / oldScale) * newScale;
            this.cam.scale = newScale; this._clampCamera();
        }, { passive: false });

        document.getElementById("zoom-reset").addEventListener("click", () => { if (this.soundscape && this.soundscape.autoDrift) { this.soundscape.setAutoDrift(false); this._syncSleepUI(); } this.cam = { scale: 1.0, offsetX: 0, offsetY: 0 }; this._clampCamera(); });
        document.getElementById("insp-close").addEventListener("click", () => this.inspector.clear());

        document.querySelectorAll(".btn[data-tool]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.sound.unlock();
                document.querySelectorAll(".btn[data-tool]").forEach((b) => b.classList.remove("active", "inspect-on"));
                this.activeTool = btn.dataset.tool;
                btn.classList.add(this.activeTool === "inspect" ? "inspect-on" : "active");
                this._syncFoodSubbarLabels();
                if (this.activeTool === "inspect") showToast("Tap any ant, chamber, prey, corpse, or sky!");
            });
        });

        document.querySelectorAll(".sub-btn[data-food-type]").forEach((sb) => {
            sb.addEventListener("click", () => {
                this.sound.unlock();
                document.querySelectorAll(".sub-btn[data-food-type]").forEach((b) => b.classList.remove("active"));
                this.foodDropType = sb.dataset.foodType;
                sb.classList.add("active");
                this.sound.playClick(this.foodDropType === "water" ? 560 : (this.foodDropType === "protein" ? 360 : 460));
            });
        });

        document.getElementById("btn-pause").addEventListener("click", () => { this.sound.unlock(); this.togglePause(); });
        document.getElementById("pause-banner").addEventListener("click", () => { this.sound.unlock(); if (this.isPaused) this.togglePause(); });
        document.getElementById("btn-speed").addEventListener("click", () => { this.sound.unlock(); this.setSpeedIndex(this.speedIndex + 1, true); this.sound.playClick(300 + this.speedIndex * 55); });
        document.querySelectorAll(".spd-pill").forEach((p) => p.addEventListener("click", () => { this.sound.unlock(); this.setSpeedIndex(Number(p.dataset.speedIdx), true); this.sound.playClick(300 + this.speedIndex * 55); }));

        document.getElementById("season-pill").addEventListener("click", () => { this.sound.unlock(); if (this.wxService.mode === "live") this.toggleWeatherMode(); else this.advanceSimSeason(true); this.sound.playClick(380); });
        document.getElementById("weather-strip").addEventListener("click", () => { this.sound.unlock(); this.inspector.selectWeather(); this.sound.playClick(460); });
        document.getElementById("btn-wx-mode").addEventListener("click", () => { this.sound.unlock(); this.toggleWeatherMode(); });
        document.getElementById("btn-wx-refresh").addEventListener("click", () => { this.sound.unlock(); this.wxService.mode = "live"; this.refreshLiveWeather(true); });
        document.getElementById("btn-next-season").addEventListener("click", () => { this.sound.unlock(); this.advanceSimSeason(true); document.getElementById("logs-modal").classList.add("hidden"); });
        document.getElementById("btn-nuptial").addEventListener("click", () => { this.sound.unlock(); document.getElementById("logs-modal").classList.add("hidden"); this.launchNuptialFlight(true); });

        const scentBtn = document.getElementById("btn-scent"), scentLegend = document.getElementById("scent-legend");
        scentBtn.addEventListener("click", () => { this.sound.unlock(); this.showPheromones = !this.showPheromones; scentBtn.classList.toggle("scent-on", this.showPheromones); scentLegend.classList.toggle("show", this.showPheromones); this.sound.playClick(this.showPheromones ? 520 : 280); });

        const rainBtn = document.getElementById("btn-rain");
        rainBtn.addEventListener("click", () => { this.sound.unlock(); this.manualRain = !this.manualRain; rainBtn.classList.toggle("rain-on", this.manualRain); this._syncWeatherUI(); });

        const sleepModal = document.getElementById("sleep-modal");
        const openSleepModal = () => { this.sound.unlock(); this._syncSleepUI(); sleepModal.classList.remove("hidden"); };
        document.getElementById("btn-audio").addEventListener("click", openSleepModal);
        document.getElementById("sleep-pill").addEventListener("click", openSleepModal);
        document.getElementById("btn-open-sleep").addEventListener("click", () => { document.getElementById("logs-modal").classList.add("hidden"); openSleepModal(); });
        document.getElementById("btn-close-sleep").addEventListener("click", () => sleepModal.classList.add("hidden"));

        const stopBedtimeAction = (closeModal = true) => {
            this.sound.unlock();
            this.soundscape.stopBedtimeMode(this);
            this._syncSleepUI();
            if (closeModal) sleepModal.classList.add("hidden");
            showToast("Bedtime Mode stopped — previous configuration restored!");
        };

        document.getElementById("btn-quick-sleep").addEventListener("click", () => {
            this.sound.unlock();
            this.soundscape.startBedtimeMode(this);
            this.badges.unlock("sleep_sanctuary", this);
            this._syncSpeedUI();
            this._syncSleepUI();
            sleepModal.classList.add("hidden");
            showToast(`Bedtime Mode active (${this.soundscape.formatBedtimeSummary()}). Sweet dreams!`);
        });

        document.getElementById("btn-stop-bedtime").addEventListener("click", () => stopBedtimeAction(true));
        document.getElementById("btn-stop-bedtime-float").addEventListener("click", () => stopBedtimeAction(false));

        const customPanel = document.getElementById("bedtime-custom-panel");
        const toggleCustomBtn = document.getElementById("btn-toggle-custom");
        toggleCustomBtn.addEventListener("click", () => {
            const isHidden = customPanel.classList.toggle("hidden");
            toggleCustomBtn.classList.toggle("open", !isHidden);
            toggleCustomBtn.innerHTML = isHidden ? "Customize Bedtime &#9662;" : "Customize Bedtime &#9652;";
        });

        document.getElementById("btn-save-bedtime-now").addEventListener("click", () => {
            this.soundscape.captureCurrentAsBedtimeProfile(this);
            this._syncSleepUI();
            showToast("Saved current live settings as your Bedtime Mode default!");
        });

        document.getElementById("btn-reset-bedtime-cfg").addEventListener("click", () => {
            this.soundscape.resetBedtimeProfile();
            this._syncSleepUI();
            showToast("Bedtime Mode settings reset to factory defaults.");
        });

        document.querySelectorAll(".cfg-pill[data-cfg-preset]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const preset = btn.dataset.cfgPreset;
                if (preset === "custom") {
                    this.soundscape.updateBedtimeProfile({ preset: "custom", layers: Object.assign({}, this.soundscape.layers) });
                } else {
                    this.soundscape.updateBedtimeProfile({ preset });
                }
                this._syncSleepUI();
            });
        });

        document.querySelectorAll(".cfg-pill[data-cfg-timer]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.soundscape.updateBedtimeProfile({ timerMin: Number(btn.dataset.cfgTimer) });
                this._syncSleepUI();
            });
        });

        document.querySelectorAll(".cfg-pill[data-cfg-speed]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.soundscape.updateBedtimeProfile({ speedIdx: Number(btn.dataset.cfgSpeed) });
                this._syncSleepUI();
            });
        });

        document.getElementById("cfg-dim-slider").addEventListener("input", (e) => {
            this.soundscape.updateBedtimeProfile({ dimLevel: Number(e.target.value) / 100 });
            document.getElementById("cfg-dim-val").textContent = `${e.target.value}%`;
            this._syncSleepUI();
        });

        document.getElementById("cfg-tog-dim").addEventListener("click", () => {
            this.soundscape.updateBedtimeProfile({ nightDim: !this.soundscape.bedtimeProfile.nightDim });
            this._syncSleepUI();
        });
        document.getElementById("cfg-tog-drift").addEventListener("click", () => {
            this.soundscape.updateBedtimeProfile({ autoDrift: !this.soundscape.bedtimeProfile.autoDrift });
            this._syncSleepUI();
        });
        document.getElementById("cfg-tog-zen").addEventListener("click", () => {
            this.soundscape.updateBedtimeProfile({ zenClean: !this.soundscape.bedtimeProfile.zenClean });
            this._syncSleepUI();
        });
        document.getElementById("cfg-tog-quiet").addEventListener("click", () => {
            this.soundscape.updateBedtimeProfile({ muteClicksInSleep: !this.soundscape.bedtimeProfile.muteClicksInSleep });
            this._syncSleepUI();
        });
        document.getElementById("cfg-tog-autopause").addEventListener("click", () => {
            const cur = this.soundscape.bedtimeProfile.autoPauseOnEnd !== false;
            this.soundscape.updateBedtimeProfile({ autoPauseOnEnd: !cur });
            this._syncSleepUI();
        });

        document.querySelectorAll(".sleep-pill-btn[data-sound-preset]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.sound.unlock();
                this.soundscape.setPreset(btn.dataset.soundPreset);
                this._syncSleepUI();
            });
        });

        for (const layerKey of ["earth", "rain", "crickets", "rustle"]) {
            document.getElementById(`mix-${layerKey}`).addEventListener("input", (e) => {
                this.sound.unlock();
                this.soundscape.setLayerLevel(layerKey, Number(e.target.value) / 100);
                document.getElementById(`mix-${layerKey}-val`).textContent = `${e.target.value}%`;
                this._syncSleepUI();
            });
        }

        document.querySelectorAll(".sleep-pill-btn[data-sleep-min]").forEach((btn) => {
            btn.addEventListener("click", () => {
                this.sound.unlock();
                const mins = Number(btn.dataset.sleepMin);
                this.soundscape.setSleepTimer(mins);
                if (mins > 0) this.badges.unlock("sleep_sanctuary", this);
                this._syncSleepUI();
            });
        });

        document.getElementById("btn-extend-sleep").addEventListener("click", () => {
            this.sound.unlock();
            this.soundscape.extendSleepTimer(15);
            this.badges.unlock("sleep_sanctuary", this);
            this._syncSleepUI();
            showToast("Sleep Timer extended +15m");
        });

        document.getElementById("sleep-vol-slider").addEventListener("input", (e) => {
            this.soundscape.setVolume(Number(e.target.value) / 100);
            document.getElementById("sleep-vol-val").textContent = `${e.target.value}%`;
        });

        document.getElementById("dim-level-slider").addEventListener("input", (e) => {
            this.soundscape.setDimLevel(Number(e.target.value) / 100);
            if (!this.soundscape.nightDim) this.soundscape.setNightDim(true);
            this._syncSleepUI();
        });

        document.getElementById("btn-night-dim").addEventListener("click", () => {
            this.soundscape.setNightDim(!this.soundscape.nightDim);
            this._syncSleepUI();
        });
        document.getElementById("btn-auto-drift").addEventListener("click", () => {
            this.soundscape.setAutoDrift(!this.soundscape.autoDrift);
            this.driftYieldUntil = 0;
            this._syncSleepUI();
        });
        document.getElementById("btn-zen-clean").addEventListener("click", () => {
            this.soundscape.setZenClean(!this.soundscape.zenClean);
            this._syncSleepUI();
        });
        document.getElementById("btn-sleep-quiet").addEventListener("click", () => {
            this.soundscape.setMuteClicksInSleep(!this.soundscape.muteClicksInSleep);
            this._syncSleepUI();
        });
        document.getElementById("btn-sleep-chill").addEventListener("click", () => {
            this.setSpeedIndex(0, true);
            this._syncSleepUI();
        });
        document.getElementById("btn-toggle-sfx").addEventListener("click", () => {
            this.sound.enabled = !this.sound.enabled;
            this._syncSleepUI();
        });

        document.getElementById("btn-open-badges").addEventListener("click", () => {
            document.getElementById("logs-modal").classList.add("hidden");
            this.openBadgesModal();
        });
        document.getElementById("btn-close-badges").addEventListener("click", () => document.getElementById("badges-modal").classList.add("hidden"));

        const helpModal = document.getElementById("help-modal");
        document.getElementById("btn-help").addEventListener("click", () => helpModal.classList.remove("hidden"));
        document.getElementById("btn-close-help").addEventListener("click", () => helpModal.classList.add("hidden"));
        document.getElementById("btn-close-idle").addEventListener("click", () => { this.sound.unlock(); document.getElementById("idle-modal").classList.add("hidden"); this.sound.playClick(520); });

        document.getElementById("btn-snap").addEventListener("click", () => { this.sound.unlock(); this.takeSnapshot(); });
        document.getElementById("btn-menu-snap").addEventListener("click", () => { this.sound.unlock(); document.getElementById("logs-modal").classList.add("hidden"); this.takeSnapshot(); });

        document.getElementById("update-banner").addEventListener("click", () => {
            this.saveColony(false);
            if (pendingUpdateWorker) {
                pendingUpdateWorker.postMessage({ type: "SKIP_WAITING" });
                setTimeout(() => window.location.reload(), 250);
            } else {
                window.location.reload();
            }
        });

        const speciesModal = document.getElementById("species-modal");
        document.getElementById("btn-species").addEventListener("click", () => {
            this.saveColony(false);
            this.renderTerrariumRack();
            speciesModal.classList.remove("hidden");
        });
        document.getElementById("btn-close-species").addEventListener("click", () => {
            if (this.pendingNewSlot) {
                this.activeSlot = this.prevActiveSlot || 1;
                this.pendingNewSlot = false;
                this._updateSpeciesBadge();
            }
            speciesModal.classList.add("hidden");
        });
        document.querySelectorAll(".species-card").forEach((card) => card.addEventListener("click", () => {
            this.sound.unlock();
            this.resetColony(card.dataset.species);
            speciesModal.classList.add("hidden");
            showToast(`Founded ${this.species.name} in Terrarium #${this.activeSlot}!`);
        }));

        const logsModal = document.getElementById("logs-modal");
        document.getElementById("btn-logs").addEventListener("click", () => {
            this.sound.unlock();
            const e = this.broodItems.filter((b) => b.stage === "egg").length;
            const l = this.broodItems.filter((b) => b.stage === "larva").length;
            const p = this.broodItems.filter((b) => b.stage === "pupa").length;
            document.getElementById("st-days").textContent = `Day ${this.stats.days} (${this.currentSeason.name})`;
            document.getElementById("st-brood-detail").textContent = `${e}E / ${l}L / ${p}P`;
            document.getElementById("st-special").textContent = `${this.stats.coopHauls} / ${this.stats.alatesFlown} / ${this.stats.burials}`;
            document.getElementById("st-troph").textContent = this.stats.trophallaxis;
            this.badges.evaluate(this);
            const ob = document.getElementById("btn-open-badges"); if (ob) ob.textContent = `Field Badges (${this.badges.getCount()}/${this.badges.getTotal()})`;
            this.saveColony(false); this.renderTerrariumRack(); this._updateSpeciesBadge(); this._renderJournalUI(); this._syncSpeedUI(); this._syncWeatherUI(); logsModal.classList.remove("hidden");
        });
        document.getElementById("btn-close-logs").addEventListener("click", () => logsModal.classList.add("hidden"));
        document.getElementById("btn-save-now").addEventListener("click", () => { this.saveColony(true); logsModal.classList.add("hidden"); });
        document.getElementById("btn-export-save").addEventListener("click", () => { this.exportSaveJson(); logsModal.classList.add("hidden"); });
        const importInput = document.getElementById("import-file-input");
        document.getElementById("btn-import-save").addEventListener("click", () => { importInput.value = ""; importInput.click(); });
        importInput.addEventListener("change", (e) => {
            const file = e.target.files && e.target.files[0];
            if (file) { this.importSaveJson(file); logsModal.classList.add("hidden"); }
        });
        document.getElementById("btn-clear-save").addEventListener("click", () => {
            localStorage.removeItem(this.getSlotKey(this.activeSlot));
            if (this.activeSlot === 1) LEGACY_SAVE_KEYS.forEach((k) => localStorage.removeItem(k));
            this.pendingNewSlot = true;
            logsModal.classList.add("hidden");
            this.renderTerrariumRack();
            speciesModal.classList.remove("hidden");
            showToast(`Terrarium #${this.activeSlot} cleared — choose a new Founding Queen!`);
        });
        document.getElementById("btn-test-ping").addEventListener("click", () => { this.logger.logError("WebhookTest", "LOW", "TestPing", "Live Google Sheets sync verified from v3.6.1 PWA", "No stack"); logsModal.classList.add("hidden"); showToast("Test ping sent! Check Error_Log tab."); });
        document.getElementById("btn-export-csv").addEventListener("click", () => { this.logger.exportCSV(); logsModal.classList.add("hidden"); });
    }

    _stepBroodLifecycle() {
        const dur = this.species.broodDuration, nurseCount = this.ants.filter((a) => a.caste === "nurse").length;
        const seasonMult = this.isInDiapause() ? 0.0 : (this.currentWx.tempF < 55 ? 0.45 : this.currentSeason.broodMult);
        if (seasonMult <= 0) return;
        const hydMult = this.hydration < 25 ? 0.45 : (this.hydration < 45 ? 0.78 : 1.0);
        const bioBonus = this.springtails.length > 0 ? 1.05 : 1.0;
        const careRate = ((1.0 + Math.min(0.6, nurseCount * 0.12)) * seasonMult * hydMult * bioBonus) / dur;
        for (let i = this.broodItems.length - 1; i >= 0; i--) {
            const b = this.broodItems[i];
            if (b.stage === "egg") { b.progress += careRate * 1.1; if (b.progress >= 1.0) { b.stage = "larva"; b.progress = 0; } }
            else if (b.stage === "larva") {
                const hasLarvaFood = b.isNanitic || this.proteinStored > 0 || (this.species.usesFungus && this.fungusSize > 3) || (this.species.hasBeard && this.foodStored > 1) || this.queen.reserves > 10;
                if (hasLarvaFood) {
                    const protBoost = this.proteinStored > 0 ? 1.15 : 0.65;
                    b.progress += careRate * 0.9 * protBoost;
                    if (b.progress >= 1.0) { b.stage = "pupa"; b.progress = 0; }
                }
            } else if (b.stage === "pupa") {
                b.progress += careRate * (b.zone === "dry" ? 1.3 : 1.0);
                if (b.progress >= 1.0) { this.broodItems.splice(i, 1); this._ecloseFromPupa(b.isNanitic, b.zone); }
            }
        }
    }

    _stepDiscreteTick() {
        this.tick++;
        if (this.world.navDirty && this.tick % 8 === 0) this.world.rebuildNavigation();
        if (this.tick % 4 === 0) this.world.stepWater(this.isRainingNow());
        if (this.tick % 3 === 0) this.world.evaporatePheromones();
        if (this.tick % 10 === 0) this._checkTrophallaxis();
        this._stepBroodLifecycle();

        // Colony Hydration Balance (rain & Honeypot water storage replenish; arid heat drains)
        if (this.tick % 12 === 0) {
            if (this.isRainingNow()) {
                this.hydration = Math.min(100, this.hydration + 0.95);
            } else if (this.species.usesRepletes && this.world.deepCarved) {
                this.hydration = Math.min(100, this.hydration + 0.14);
            } else {
                const heatBoost = (this.currentWx && this.currentWx.tempF > 82) ? 1.45 : 1.0;
                const dryBoost = (this.currentWx && this.currentWx.humidity < 40) ? 1.35 : 1.0;
                const drain = 0.055 * (this.species.hydrationDrain || 0.9) * heatBoost * dryBoost * (this.isInDiapause() ? 0.2 : 1.0);
                this.hydration = Math.max(8, this.hydration - drain);
            }
        }

        const isDay = this.timeOfDay >= 0.12 && this.timeOfDay <= 0.78;
        // Bioactive Ecosystem: occasional wild live Field Cricket or Darkling Beetle wanders onto surface!
        if (this.tick % 960 === 0 && !this.world.entranceSealed && this.ants.length >= 4 && !this.isInDiapause() && !this.isSnowingNow() && !this.isRainingNow() && this.currentWx.tempF >= 54 && this.wildPrey.length < 2) {
            const spawnCol = Math.random() < 0.5 ? 5 : (this.world.cols - 6);
            const wp = new WildPrey(spawnCol, this.world.getSurfaceYCol(spawnCol), Math.random() < 0.55 ? "cricket" : "beetle");
            wp.dir = spawnCol < this.world.nestCol ? 1 : -1;
            this.wildPrey.push(wp);
        }

        // Pack 2 Autonomous Ecology: occasional wild morning dew, stray insect prey, or fallen seeds/leaves when surface is bare
        if (this.tick % 540 === 0 && !this.world.entranceSealed && !this.isInDiapause() && !this.isSnowingNow() && this.currentWx.tempF >= 50 && this.foods.length < 3) {
            const wildCol = Math.random() < 0.5 ? Math.max(5, this.world.nestCol - 10 - Math.floor(Math.random() * 12)) : Math.min(this.world.cols - 6, this.world.nestCol + 10 + Math.floor(Math.random() * 12));
            let wildType = "sugar";
            if (this.hydration < 48 && Math.random() < 0.55) wildType = "water";
            else if (this.proteinStored < 4 && Math.random() < 0.65) wildType = "protein";
            else if (Math.random() < 0.42) wildType = "protein";
            this.dropFood(wildCol, wildType === "water" ? 10 : 12, wildType);
        }

        if (this.species.tendsAphids && !this.isRainingNow() && isDay && !this.isSnowingNow() && this.currentWx.tempF >= 48) {
            if (this.tick % (this.currentSeason.key === "summer" ? 85 : 115) === 0 && this.aphidHoneydew < 15) this.aphidHoneydew++;
            if (this.tick % 680 === 0 && this.ants.length >= 4 && this.ladybugs.length === 0 && this.aphidHoneydew >= 4) this.spawnLadybug(1);
        }
        if (this.tick % 900 === 0 && this.ants.length >= 12 && this.alates.length === 0 && isDay && this.wxService.isFlightReady(this.species, this.currentWx)) this.launchNuptialFlight(false);
        if (this.tick % 30 === 0 && this.world.checkQueenEvacuation()) { showToast("Flood alert! Queen relocated to a dry chamber."); this.addJournal("Flood alert — Queen evacuated to dry high chamber."); this.sound.playClick(520); }
        if (this.world.digNudge) { this.world.digNudge.ttl--; if (this.world.digNudge.ttl <= 0) this.world.digNudge = null; }

        // Expire very old unburied corpses slowly so map never clogs
        if (this.tick % 60 === 0) {
            for (let i = this.corpses.length - 1; i >= 0; i--) {
                this.corpses[i].timer = (this.corpses[i].timer || 0) + 1;
                if (this.corpses[i].timer > 180) this.corpses.splice(i, 1);
            }
        }

        for (let i = this.raiders.length - 1; i >= 0; i--) {
            const r = this.raiders[i];
            if (r.slowTimer > 0) r.slowTimer--;
            if (this.tick % (9 * (r.slowTimer > 0 ? 2 : 1)) === 0) {
                r.c += r.dir; if (Math.abs(r.c - this.world.nestCol) > 22 || r.c < 3 || r.c > this.world.cols - 4) r.dir *= -1;
                r.r = this.world.getSurfaceYCol(r.c);
            }
            if (r.hp <= 0) {
                this.dropFood(r.c, 10, "protein");
                this.stats.raidersDefeated++; this.pendingWaste++; this.raiders.splice(i, 1);
            }
        }
    }

    update(baseDt) {
        this.hudRefreshAccum += baseDt;
        if (this.hudRefreshAccum >= 14) {
            this.hudRefreshAccum = 0;
            document.getElementById("hud-ants").textContent = this.ants.length + 1;
            const foodEl = document.getElementById("hud-food"); if (foodEl) foodEl.textContent = this.foodStored;
            const protEl = document.getElementById("hud-prot"); if (protEl) protEl.textContent = this.proteinStored;
            const watEl = document.getElementById("hud-water"); if (watEl) watEl.textContent = `${Math.round(this.hydration)}%`;
            const watWrap = document.getElementById("hud-water-wrap"); if (watWrap) watWrap.classList.toggle("low", this.hydration < 30);
            const stEl = document.getElementById("stage-text"); if (stEl) stEl.textContent = this._getStageText();
            if (this.inspector.selectedTarget) this.inspector.renderCard();
        }
        this._stepAutoCameraDrift(baseDt);
        const stepScale = baseDt * this.speedMult;
        if (stepScale <= 0) return;

        this.simTime += stepScale;
        const prevTime = this.timeOfDay;
        this.timeOfDay = (this.timeOfDay + 0.00024 * stepScale) % 1.0;
        if (this.timeOfDay < prevTime) {
            this.stats.days++;
            if (this.wxService.mode === "sim") { this.seasonDayCounter++; if (this.seasonDayCounter >= DAYS_PER_SEASON) this.advanceSimSeason(true); }
        }

        this.tickAccum += stepScale;
        let loops = 0;
        while (this.tickAccum >= 1.0 && loops < 12) { this.tickAccum -= 1.0; loops++; this._stepDiscreteTick(); }

        if (this.queen) this.queen.step(this, stepScale);
        for (let i = this.ants.length - 1; i >= 0; i--) {
            const a = this.ants[i];
            a.step(this, stepScale);
            if (a.dead) {
                a.detachCoop();
                if (a.carrying === "pupa" && a.carriedBrood) this.broodItems.push(a.carriedBrood);
                this.corpses.push({ c: a.c, r: a.r, caste: a.caste, timer: 0 });
                this.stats.deaths++;
                if (this.stats.deaths === 1) this.addJournal(`First worker (${a.isNanitic ? "Nanitic" : a.caste}) passed naturally — awaiting graveyard burial.`);
                this.ants.splice(i, 1);
            }
        }

        // Step Bioactive Clean-Up Crew (Powder Blue Isopods & White Springtails) + Live/Heavy Prey!
        for (let i = 0; i < this.isopods.length; i++) this.isopods[i].step(this, stepScale);
        for (let i = 0; i < this.springtails.length; i++) this.springtails[i].step(this, stepScale);
        for (let i = this.wildPrey.length - 1; i >= 0; i--) {
            this.wildPrey[i].step(this, stepScale);
            if (this.wildPrey[i].delivered) this.wildPrey.splice(i, 1);
        }

        const surfaceY = (this.world.surfaceRow - 0.8) * this.world.cellSize;
        for (let i = this.alates.length - 1; i >= 0; i--) {
            const al = this.alates[i]; al.wingPhase += 1.4 * stepScale;
            if (al.phase === "climbing") { al.y -= 0.75 * stepScale; al.x += Math.sin(this.simTime * 0.2 + i) * 0.12 * stepScale; if (al.y <= surfaceY) { al.y = surfaceY; al.phase = "buzzing"; } }
            else if (al.phase === "buzzing") { al.buzzTimer -= stepScale; al.x += (al.vx * 0.18) * stepScale; if (al.buzzTimer <= 0) { al.phase = "flying"; this.stats.alatesFlown++; } }
            else { al.x += al.vx * stepScale; al.y += al.vy * stepScale + Math.sin(this.simTime * 0.35 + i) * 0.25 * stepScale; if (al.y < -20 || al.x < -20 || al.x > this.canvas.width + 20) this.alates.splice(i, 1); }
        }

        const isDay = this.timeOfDay >= 0.12 && this.timeOfDay <= 0.78;
        for (let i = this.ladybugs.length - 1; i >= 0; i--) {
            const b = this.ladybugs[i];
            if (b.state === "flying") {
                const dx = b.targetX - b.x, dy = b.targetY - b.y, d = Math.hypot(dx, dy);
                if (d < 2.2) { b.x = b.targetX; b.y = b.targetY; b.state = "feeding"; }
                else { const spd = 1.05 * stepScale; b.x += (dx / d) * spd; b.y += (dy / d) * spd + Math.sin(this.simTime * 0.25) * 0.25 * Math.min(1.5, stepScale); }
            } else if (b.state === "feeding") {
                b.eatTimer += stepScale; if (b.eatTimer >= 120) { b.eatTimer -= 120; if (this.aphidHoneydew > 0) this.aphidHoneydew--; }
                if (this.isRainingNow() || !isDay || this.isSnowingNow()) b.state = "fleeing";
                if (b.hp <= 0) { this.dropFood(this.world.aphidPlantCol, 12, "protein"); this.stats.raidersDefeated++; this.pendingWaste++; this.ladybugs.splice(i, 1); }
            } else if (b.state === "fleeing") { b.x += 1.4 * stepScale; b.y -= 0.9 * stepScale; if (b.x > this.canvas.width + 20 || b.y < -20) this.ladybugs.splice(i, 1); }
        }

        for (let i = this.mistParticles.length - 1; i >= 0; i--) { const p = this.mistParticles[i]; p.x += p.vx * stepScale; p.y += p.vy * stepScale; p.r += 0.12 * stepScale; p.life -= stepScale; if (p.life <= 0) this.mistParticles.splice(i, 1); }
        for (let i = this.trophFx.length - 1; i >= 0; i--) { this.trophFx[i].life -= stepScale; if (this.trophFx[i].life <= 0) this.trophFx.splice(i, 1); }

        if (this.isRainingNow()) {
            const wd = Math.min(0.015, (this.currentWx.windMph || 4) * 0.0008);
            for (let i = 0; i < this.raindrops.length; i++) { const d = this.raindrops[i]; d.y += 0.038 * stepScale; d.x = (d.x + wd * stepScale) % 1; if (d.y > 1) { d.y = 0; d.x = Math.random(); } }
            if (this.currentWx.isStorm && Math.random() < 0.004 * stepScale) this.lightningFlash = 1.0;
        }
        if (this.lightningFlash > 0) this.lightningFlash = Math.max(0, this.lightningFlash - 0.08 * stepScale);
        if (this.isSnowingNow()) {
            for (let i = 0; i < this.snowflakes.length; i++) { const sf = this.snowflakes[i]; sf.y += 0.008 * stepScale; sf.x = (sf.x + Math.sin(this.simTime * 0.04 + i) * 0.0008 * stepScale + 1) % 1; if (sf.y > 1) { sf.y = 0; sf.x = Math.random(); } }
        }
    }

    _getSkyColor() {
        const dl = Math.max(0, Math.sin(this.timeOfDay * Math.PI));
        if (this.lightningFlash > 0.25) return `rgb(${Math.min(255, Math.floor(175 + dl * 60))},${Math.min(255, Math.floor(185 + dl * 50))},230)`;
        if (this.isSnowingNow()) return `rgb(${Math.floor(32 + dl * 88)},${Math.floor(42 + dl * 102)},${Math.floor(58 + dl * 120)})`;
        if (this.isRainingNow() || (this.currentWx && this.currentWx.isCloudy)) return `rgb(${Math.floor(24 + dl * 42)},${Math.floor(30 + dl * 50)},${Math.floor(42 + dl * 64)})`;
        if (this.species.nestType === "desert_replete" || this.species.nestType === "arid_crater") return `rgb(${Math.floor(22 + dl * 98)},${Math.floor(24 + dl * 130)},${Math.floor(40 + dl * 155)})`;
        if (this.currentSeason.key === "autumn") return `rgb(${Math.floor(20 + dl * 74)},${Math.floor(22 + dl * 102)},${Math.floor(36 + dl * 135)})`;
        return `rgb(${Math.floor(14 + dl * 62)},${Math.floor(20 + dl * 115)},${Math.floor(38 + dl * 165)})`;
    }

    _renderPheromones(ctx, w, cs) {
        const fp = w.foodPher, tp = w.trailPher, ap = w.alarmPher;
        for (let r = Math.max(1, w.surfaceRow - 8); r < w.rows - 1; r++) {
            const py = r * cs, rowOff = r * w.cols;
            for (let c = 1; c < w.cols - 1; c++) {
                const i = rowOff + c;
                if (ap[i] > 0.04) { ctx.fillStyle = `rgba(255, 95, 70, ${Math.min(0.75, ap[i] * 0.72)})`; ctx.fillRect(c * cs, py, cs, cs); }
                else if (fp[i] > 0.04) { ctx.fillStyle = `rgba(75, 240, 120, ${Math.min(0.72, fp[i] * 0.68)})`; ctx.fillRect(c * cs, py, cs, cs); }
                else if (tp[i] > 0.04) { ctx.fillStyle = `rgba(70, 175, 255, ${Math.min(0.42, tp[i] * 0.40)})`; ctx.fillRect(c * cs + 1, py + 1, cs - 2, cs - 2); }
            }
        }
    }

    _drawChamberLabels(ctx, w, cs) {
        if (this.cam.scale < 1.55) return;
        const names = this.species.chamberNames;
        ctx.save(); ctx.font = "600 5.5px system-ui, sans-serif"; ctx.textAlign = "center";
        const drawTag = (col, row, text) => {
            const x = col * cs, y = (row - 2.6) * cs, tw = ctx.measureText(text).width + 6;
            ctx.fillStyle = "rgba(18, 14, 10, 0.78)"; ctx.fillRect(x - tw / 2, y - 5.5, tw, 7.5);
            ctx.fillStyle = "#f5dfab"; ctx.fillText(text, x, y);
        };
        if (w.queenRow >= w.surfaceRow) drawTag(w.queenCol, w.queenRow, names.queen);
        if (w.pupaeCarved) drawTag(w.pupaeCol, w.pupaeRow, names.upper);
        if (w.granaryCarved) drawTag(w.granaryCol, w.granaryRow, names.side);
        if (w.deepCarved) drawTag(w.deepCol, w.deepRow, names.deep);
        ctx.restore();
    }

    render() {
        const ctx = this.ctx, w = this.world, cs = w.cellSize, skyH = w.surfaceRow * cs;
        if (w.terrainDirty) w.rebuildTerrainCache();

        ctx.save();
        ctx.fillStyle = "#14110f"; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.translate(this.cam.offsetX, this.cam.offsetY); ctx.scale(this.cam.scale, this.cam.scale);

        ctx.fillStyle = this._getSkyColor(); ctx.fillRect(0, 0, this.canvas.width, skyH);
        const sunX = this.timeOfDay * this.canvas.width, sunY = skyH - Math.sin(this.timeOfDay * Math.PI) * (skyH * 0.72);
        ctx.fillStyle = this.timeOfDay < 0.78 ? (this.isSnowingNow() ? "#eef6ff" : "#ffe484") : "#dfe8f5";
        ctx.beginPath(); ctx.arc(sunX, Math.max(14, sunY), 9, 0, Math.PI * 2); ctx.fill();
        if (this.currentWx && this.currentWx.isFog) { ctx.fillStyle = "rgba(215, 225, 232, 0.25)"; ctx.fillRect(0, 0, this.canvas.width, skyH); }

        // Subterranean ambient depth gradient behind carved tunnels
        const caveGrad = ctx.createLinearGradient(0, skyH, 0, this.canvas.height);
        caveGrad.addColorStop(0, this.species.nestType === "wood_log" ? "#3e2918" : "#30241b");
        caveGrad.addColorStop(0.5, this.species.nestType === "wood_log" ? "#2d1d10" : "#231a13");
        caveGrad.addColorStop(1, "#18120d");
        ctx.fillStyle = caveGrad;
        ctx.fillRect(0, skyH, this.canvas.width, this.canvas.height - skyH);

        if (w.queenRow >= w.surfaceRow) { ctx.fillStyle = "rgba(60, 145, 210, 0.11)"; ctx.beginPath(); ctx.ellipse(w.queenCol * cs, w.queenRow * cs, 5.5 * cs, 3.2 * cs, 0, 0, Math.PI * 2); ctx.fill(); }
        if (w.pupaeCarved) { ctx.fillStyle = "rgba(235, 175, 80, 0.11)"; ctx.beginPath(); ctx.ellipse(w.pupaeCol * cs, w.pupaeRow * cs, 4.8 * cs, 2.5 * cs, 0, 0, Math.PI * 2); ctx.fill(); }

        ctx.drawImage(w.terrainCanvas, 0, 0);
        if (this.showPheromones) this._renderPheromones(ctx, w, cs);
        AntRenderer.drawSurfaceBiomeProps(ctx, this, w, cs, skyH);
        if (!w.entranceSealed && w.cells[w.idx(w.nestCol, w.surfaceRow)] === 0) { ctx.fillStyle = "#120d0a"; ctx.fillRect(w.nestCol * cs, skyH - 2, cs * 2, 4); }
        if (this.species.tendsAphids) AntRenderer.drawAphidShrub(ctx, this, w);

        for (let r = w.surfaceRow; r < w.rows - 2; r++) {
            const py = r * cs, rowOff = r * w.cols;
            for (let c = 1; c < w.cols - 1; c++) { const wt = w.water[rowOff + c]; if (wt > 0 && w.cells[rowOff + c] === 0) { ctx.fillStyle = `rgba(65, 165, 245, ${0.28 + wt * 0.13})`; ctx.fillRect(c * cs, py, cs, cs); } }
        }
        if (this.refusePileCount > 0) {
            const refY = w.getSurfaceYCol(w.refuseCol) * cs + cs;
            ctx.fillStyle = this.species.nestType === "wood_log" ? "#d6b582" : "#57524c";
            for (let i = 0; i < Math.min(this.refusePileCount, 26); i++) ctx.fillRect(w.refuseCol * cs + ((i % 7) - 3) * 2.4, refY - Math.floor(i / 7) * 2.2 - 2, 2.5, 2.2);
        }
        if (this.species.usesFungus && this.fungusSize > 0) {
            AntRenderer.drawFungusGarden(ctx, (w.queenCol - 2.2) * cs, (w.queenRow + 0.8) * cs, Math.min(20, this.fungusSize));
            if (w.granaryCarved && this.fungusSize > 10) AntRenderer.drawFungusGarden(ctx, w.granaryCol * cs, (w.granaryRow + 0.5) * cs, this.fungusSize - 6);
        } else if (!this.species.usesRepletes && w.granaryCarved && this.foodStored > 0) {
            ctx.fillStyle = this.species.foodColor;
            for (let i = 0; i < Math.min(this.foodStored, 20); i++) { ctx.beginPath(); ctx.ellipse(w.granaryCol * cs + ((i % 6) - 2.5) * 3.1, (w.granaryRow + 1) * cs - Math.floor(i / 6) * 2.6, 2.0, 1.3, 0.3, 0, Math.PI * 2); ctx.fill(); }
        }

        if (this.isSnowingNow()) {
            ctx.fillStyle = "rgba(235, 245, 255, 0.80)";
            for (let i = 0; i < this.snowflakes.length; i++) { const sf = this.snowflakes[i]; ctx.beginPath(); ctx.arc(sf.x * this.canvas.width, sf.y * skyH, sf.r, 0, Math.PI * 2); ctx.fill(); }
        } else if (this.isRainingNow()) {
            ctx.strokeStyle = "rgba(170, 215, 255, 0.58)"; ctx.lineWidth = 1; ctx.beginPath();
            const slant = Math.min(5, 1.5 + (this.currentWx.windMph || 3) * 0.25);
            for (let i = 0; i < this.raindrops.length; i++) { const d = this.raindrops[i], rx = d.x * this.canvas.width, ry = d.y * skyH; ctx.moveTo(rx, ry); ctx.lineTo(rx - slant, ry + 8); }
            ctx.stroke();
        }
        if (w.digNudge) { ctx.strokeStyle = "rgba(126, 227, 111, 0.8)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w.digNudge.col * cs, w.digNudge.row * cs, 12, 0, Math.PI * 2); ctx.stroke(); }

        // Authentic Brood (Pearlescent Eggs, C-shaped Segmented Larvae w/ gut shadow, Silky Cocoons/Naked Pupae)
        if (this.broodItems.length > 0 && w.queenRow >= w.surfaceRow) {
            let hIdx = 0, dIdx = 0;
            for (let i = 0; i < this.broodItems.length; i++) {
                const b = this.broodItems[i];
                let bx, by;
                if (b.zone === "dry" && w.pupaeCarved) { if (dIdx >= 14) continue; bx = (w.pupaeCol - 1.6 + (dIdx % 5) * 0.85) * cs; by = (w.pupaeRow - 0.3 + Math.floor(dIdx / 5) * 0.72) * cs; dIdx++; }
                else { if (hIdx >= 16) continue; bx = (w.queenCol + 1.8 + (hIdx % 5) * 0.78) * cs; by = (w.queenRow - 0.5 + Math.floor(hIdx / 5) * 0.72) * cs; hIdx++; }
                AntRenderer.drawBroodItem(ctx, bx, by, b.stage, this.species);
            }
        }

        // Corpses awaiting necrophoresis burial
        for (let i = 0; i < this.corpses.length; i++) {
            const cp = this.corpses[i];
            AntRenderer.drawCorpse(ctx, cp.c * cs + cs * 0.5, cp.r * cs + cs * 0.65, this.species);
        }

        if (this.queen) {
            const qp = this.queen.getRenderPos(w);
            const qMoving = (this.queen.phase === "searching" || this.queen.phase === "digging_shaft" || this.queen.phase === "foraging" || this.queen.phase === "returning");
            AntRenderer.drawAnt(ctx, qp.x, qp.y, this.queen.angle, this.queen.legPhase, this.species, "queen", 1.48, {
                hasWings: this.queen.hasWings, cropLevel: 1.0, simTime: this.simTime, isMoving: qMoving,
                carrying: this.queen.carryingType, seedPhase: 1.1
            });
        }

        for (let i = 0; i < this.foods.length; i++) {
            const f = this.foods[i];
            AntRenderer.drawFoodPile(ctx, f.c * cs + cs / 2, f.r * cs + cs / 2, f, this.species);
        }

        // Bioactive Clean-Up Crew & Live/Heavy Cooperative Prey
        for (let i = 0; i < this.springtails.length; i++) AntRenderer.drawSpringtail(ctx, this.springtails[i], this.simTime);
        for (let i = 0; i < this.isopods.length; i++) AntRenderer.drawIsopod(ctx, this.isopods[i], this.simTime);
        for (let i = 0; i < this.wildPrey.length; i++) AntRenderer.drawWildPrey(ctx, this.wildPrey[i], this.simTime);

        for (let i = 0; i < this.ladybugs.length; i++) AntRenderer.drawLadybug(ctx, this.ladybugs[i], this.simTime);
        for (let i = 0; i < this.mistParticles.length; i++) {
            const p = this.mistParticles[i];
            ctx.fillStyle = p.color === "#dcebff" ? `rgba(218, 236, 255, ${(Math.max(0, p.life) / 24) * 0.48})` : `rgba(235, 225, 95, ${(Math.max(0, p.life) / 24) * 0.48})`;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        }

        for (let i = 0; i < this.raiders.length; i++) {
            const r = this.raiders[i];
            AntRenderer.drawAnt(ctx, r.c * cs + 3, r.r * cs + 3, r.dir > 0 ? 0 : Math.PI, this.simTime * 0.35, this.species, "raider", 1.24, { simTime: this.simTime, seedPhase: i });
        }

        for (let i = 0; i < this.ants.length; i++) {
            const a = this.ants[i], pos = a.getRenderPos(w);
            AntRenderer.drawAnt(ctx, pos.x, pos.y, a.angle, a.legPhase, this.species, a.getVisualCaste(), a.getRenderScale(this.species), {
                gasterRaised: a.gasterRaised > 0, cropLevel: a.crop, simTime: this.simTime,
                isMoving: a.trophTimer <= 0 && !this.isInDiapause(), seedPhase: a.seedPhase,
                carrying: a.carrying, hitchhiker: a.hitchhiker, alert: a.alertTimer > 0,
                forceDorsal: !!a.climbState
            });
        }

        for (let i = 0; i < this.alates.length; i++) {
            const al = this.alates[i];
            AntRenderer.drawAnt(ctx, al.x, al.y, al.phase === "climbing" ? -Math.PI / 2 : Math.atan2(al.vy, al.vx), al.wingPhase, this.species, al.isPrincess ? "queen" : "worker", al.isPrincess ? 1.40 : 0.92, {
                hasWings: true, cropLevel: 0.85, simTime: this.simTime, seedPhase: al.seedPhase, forceDorsal: true
            });
        }

        for (let i = 0; i < this.trophFx.length; i++) {
            const fx = this.trophFx[i], pct = Math.max(0, fx.life / fx.maxLife), pulse = 1.6 + Math.sin((1 - pct) * Math.PI) * 1.9;
            ctx.fillStyle = `rgba(255, 222, 92, ${pct * 0.45})`; ctx.beginPath(); ctx.arc(fx.x, fx.y, pulse + 1.8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = `rgba(255, 245, 165, ${pct * 0.95})`; ctx.beginPath(); ctx.arc(fx.x, fx.y, pulse * 0.7, 0, Math.PI * 2); ctx.fill();
        }

        this._drawChamberLabels(ctx, w, cs);
        this.inspector.drawHighlight(ctx, w, cs);
        ctx.restore();
    }

    loop(now) {
        try {
            const ts = typeof now === "number" ? now : performance.now();
            const rawDt = Math.min(0.05, Math.max(0, (ts - this.lastFrameTime) / 1000));
            this.lastFrameTime = ts;
            this.update(rawDt * 60); this.render();
        } catch (err) { this.logger.logError("GameLoop", "CRITICAL", "LoopCrash", err.message, err.stack); }
        requestAnimationFrame((t) => this.loop(t));
    }
}

const logger = new ErrorAndChangeLogger(WEBHOOK_URL);
const sound = new SoundEngine();
const wxService = new HabitatWeatherService(logger);
const game = new AntFarmGame(document.getElementById("game-canvas"), logger, sound, wxService);
requestAnimationFrame((t) => game.loop(t));
