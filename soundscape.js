// File: /ant_colony_web/soundscape.js | Version: 3.6.1
// Zero-dependency Web Audio API procedural 4-Layer Sleep Soundscape Mixer
// (Earth Hum, Gentle Rain, Night Crickets, Subtle Soil Rustle) with real-time GainNodes,
// smooth 60-second Sleep Timer fade-out + +15m extend + Screen Wake Lock,
// Customizable Bedtime Profile, Stop Bedtime Mode with full previous-configuration restore,
// adjustable Red-Light Night Dimmer, Zen Clean View, Auto-Camera Drift preference, and Field Badges.

const BADGES_STORAGE_KEY = "bat_ant_badges_v350";
const SLEEP_PREFS_KEY = "bat_ant_sleep_prefs_v350";

const SOUNDSCAPE_PRESETS = {
    cozy:     { label: "Cozy Mix",       earth: 0.55, rain: 0.52, crickets: 0.40, rustle: 0.32 },
    rain:     { label: "Gentle Rain",    earth: 0.30, rain: 0.85, crickets: 0.00, rustle: 0.15 },
    earth:    { label: "Earth Hum",      earth: 0.90, rain: 0.00, crickets: 0.00, rustle: 0.45 },
    crickets: { label: "Night Crickets", earth: 0.35, rain: 0.00, crickets: 0.78, rustle: 0.18 }
};

const DEFAULT_BEDTIME_PROFILE = {
    preset: "cozy",
    layers: { earth: 0.55, rain: 0.52, crickets: 0.40, rustle: 0.32 },
    volume: 0.48,
    timerMin: 30,
    speedIdx: 0,           // 0 = 0.5x Chill, 1 = 1x Normal, -1 = Keep Current
    nightDim: true,
    dimLevel: 0.62,
    autoDrift: true,
    zenClean: true,
    muteClicksInSleep: true,
    autoPauseOnEnd: true
};

const FIELD_BADGES = [
    { id: "first_founding",  icon: "👑", name: "First Founding",      desc: "Establish your first colony beyond the claustral stage." },
    { id: "nanitic_nursery", icon: "🐜", name: "Growing Colony",      desc: "Reach 10+ total ants in a single terrarium." },
    { id: "metropolis",      icon: "🏰", name: "Subterranean City",   desc: "Grow a mature colony to 25+ total ants." },
    { id: "master_arch",     icon: "⛏️", name: "Master Architect",    desc: "Excavate all 4 specialized chambers in one nest." },
    { id: "trophallaxis_25", icon: "💧", name: "Social Stomach",      desc: "Witness 25+ trophallaxis food-sharing exchanges." },
    { id: "coop_haul",       icon: "🦗", name: "Team Hauler",         desc: "Complete your first cooperative multi-ant prey haul." },
    { id: "bioactive_10",    icon: "🪲", name: "Bioactive Custodian", desc: "Let Powder Blue Isopods compost 10+ refuse piles." },
    { id: "nuptial_flight",  icon: "🪽", name: "Winged Skies",        desc: "Launch a Nuptial Flight of winged alates." },
    { id: "sweet_larder",    icon: "🍯", name: "Golden Larder",       desc: "Raise a ceiling-hanging Replete or harvest 40+ food." },
    { id: "dual_habitat",    icon: "🌿", name: "Dual Keeper",         desc: "Keep 2 living colonies active on the Terrarium Rack." },
    { id: "full_rack",       icon: "🏛️", name: "Full Rack Curator",   desc: "Fill all 3 Terrarium Rack slots with living habitats." },
    { id: "sleep_sanctuary", icon: "🌙", name: "Night Watch",         desc: "Start a Sleep Sanctuary soundscape with a Sleep Timer." }
];

function _cloneBedtimeProfile(src) {
    const base = Object.assign({}, DEFAULT_BEDTIME_PROFILE, src || {});
    base.layers = Object.assign({}, DEFAULT_BEDTIME_PROFILE.layers, (src && src.layers) || {});
    return base;
}

class SleepSoundscapeEngine {
    constructor(soundEngine, logger) {
        this.soundEngine = soundEngine;
        this.logger = logger;

        const savedPrefs = this._loadPrefs();
        this.preset = "off"; // Always start quiet until user interacts (browser autoplay policy)
        this.preferredPreset = savedPrefs.preferredPreset || "cozy";
        this.volume = typeof savedPrefs.volume === "number" ? savedPrefs.volume : 0.48;
        this.layers = Object.assign(
            { earth: 0.55, rain: 0.52, crickets: 0.40, rustle: 0.32 },
            savedPrefs.layers || {}
        );
        this.nightDim = !!savedPrefs.nightDim;
        this.dimLevel = typeof savedPrefs.dimLevel === "number" ? savedPrefs.dimLevel : 0.62;
        this.zenClean = !!savedPrefs.zenClean;
        this.autoDrift = !!savedPrefs.autoDrift;
        this.muteClicksInSleep = savedPrefs.muteClicksInSleep !== false;

        // v3.6.1 Customizable Bedtime Mode Profile + Previous-Configuration Snapshot for Revert
        this.bedtimeProfile = _cloneBedtimeProfile(savedPrefs.bedtimeProfile);
        this.bedtimeActive = !!savedPrefs.bedtimeActive;
        this.preBedtimeSnapshot = savedPrefs.preBedtimeSnapshot || null;

        this.masterGain = null;
        this.layerGains = { earth: null, rain: null, crickets: null, rustle: null };
        this.activeNodes = [];
        this.cricketTimer = null;
        this.dropTimer = null;
        this.rustleTimer = null;

        // Sleep Timer state
        this.timerDurationMin = 0;
        this.timerEndAt = 0;
        this.fadeDurationSec = 60;
        this.isFading = false;
        this.wakeLock = null;
        this.onTimerFinish = null;
    }

    _loadPrefs() {
        try { return JSON.parse(localStorage.getItem(SLEEP_PREFS_KEY) || "{}"); }
        catch (err) { return {}; }
    }

    _savePrefs() {
        try {
            localStorage.setItem(SLEEP_PREFS_KEY, JSON.stringify({
                preferredPreset: this.preferredPreset,
                volume: this.volume,
                layers: this.layers,
                nightDim: this.nightDim,
                dimLevel: this.dimLevel,
                zenClean: this.zenClean,
                autoDrift: this.autoDrift,
                muteClicksInSleep: this.muteClicksInSleep,
                bedtimeProfile: this.bedtimeProfile,
                bedtimeActive: this.bedtimeActive,
                preBedtimeSnapshot: this.preBedtimeSnapshot
            }));
        } catch (err) {
            if (this.logger) this.logger.logError("SleepSoundscape", "LOW", "PrefsSaveError", err.message, err.stack);
        }
    }

    getBedtimeProfile() {
        return this.bedtimeProfile;
    }

    updateBedtimeProfile(partial) {
        try {
            if (!partial || typeof partial !== "object") return;
            const next = Object.assign({}, this.bedtimeProfile, partial);
            if (partial.layers) {
                next.layers = Object.assign({}, this.bedtimeProfile.layers, partial.layers);
            } else if (partial.preset && SOUNDSCAPE_PRESETS[partial.preset]) {
                const cfg = SOUNDSCAPE_PRESETS[partial.preset];
                next.layers = { earth: cfg.earth, rain: cfg.rain, crickets: cfg.crickets, rustle: cfg.rustle };
            }
            next.dimLevel = Math.max(0.20, Math.min(0.90, Number(next.dimLevel) || 0.62));
            next.volume = Math.max(0.05, Math.min(1.0, Number(next.volume) || 0.48));
            next.timerMin = Math.max(0, Number(next.timerMin) || 0);
            this.bedtimeProfile = next;
            this._savePrefs();
        } catch (err) {
            if (this.logger) this.logger.logError("SleepSoundscape", "MEDIUM", "ProfileUpdateError", err.message, err.stack);
        }
    }

    captureCurrentAsBedtimeProfile(game) {
        try {
            const p = this.bedtimeProfile;
            const capturedTimer = this.timerDurationMin > 0 ? this.timerDurationMin : p.timerMin;
            const capturedSpeed = (game && typeof game.speedIndex === "number" && game.speedIndex <= 1)
                ? game.speedIndex
                : p.speedIdx;
            this.bedtimeProfile = _cloneBedtimeProfile({
                preset: this.preset,
                layers: Object.assign({}, this.layers),
                volume: this.volume,
                timerMin: capturedTimer,
                speedIdx: capturedSpeed,
                nightDim: this.nightDim,
                dimLevel: this.dimLevel,
                autoDrift: this.autoDrift,
                zenClean: this.zenClean,
                muteClicksInSleep: this.muteClicksInSleep,
                autoPauseOnEnd: p.autoPauseOnEnd !== false
            });
            this._savePrefs();
            return this.bedtimeProfile;
        } catch (err) {
            if (this.logger) this.logger.logError("SleepSoundscape", "MEDIUM", "ProfileCaptureError", err.message, err.stack);
            return this.bedtimeProfile;
        }
    }

    resetBedtimeProfile() {
        this.bedtimeProfile = _cloneBedtimeProfile(DEFAULT_BEDTIME_PROFILE);
        this._savePrefs();
        return this.bedtimeProfile;
    }

    formatBedtimeSummary() {
        const p = this.bedtimeProfile;
        const pNames = { off: "Silent", cozy: "Cozy", rain: "Rain", earth: "Earth", crickets: "Crickets", custom: "Custom" };
        const parts = [pNames[p.preset] || "Cozy"];
        parts.push(p.timerMin > 0 ? `${p.timerMin}m` : "No Timer");
        if (p.nightDim) parts.push(`Dim ${Math.round(p.dimLevel * 100)}%`);
        if (p.autoDrift) parts.push("Drift");
        if (p.zenClean) parts.push("Zen");
        if (p.speedIdx === 0) parts.push("0.5x");
        else if (p.speedIdx === 1) parts.push("1x");
        return parts.join(" • ");
    }

    formatRevertSummary() {
        const snap = this.preBedtimeSnapshot;
        if (!snap) return "Restores normal daytime view, pace & audio";
        const spdLabel = (typeof SPEED_PRESETS !== "undefined" && SPEED_PRESETS[snap.speedIndex])
            ? SPEED_PRESETS[snap.speedIndex].label
            : "1x";
        const pNames = { off: "Audio Off", cozy: "Cozy", rain: "Rain", earth: "Earth", crickets: "Crickets", custom: "Custom" };
        const parts = [
            snap.isPaused ? "Paused" : spdLabel,
            snap.nightDim ? `Dim ${Math.round((snap.dimLevel || 0.62) * 100)}%` : "Lights On",
            pNames[snap.preset] || "Audio Off"
        ];
        if (!snap.zenClean) parts.push("Full HUD");
        return `Reverts to: ${parts.join(" • ")}`;
    }

    startBedtimeMode(game) {
        try {
            // Capture pre-bedtime configuration only on initial entry so re-applying doesn't overwrite daytime state!
            if (!this.bedtimeActive || !this.preBedtimeSnapshot) {
                this.preBedtimeSnapshot = {
                    preset: this.preset,
                    layers: Object.assign({}, this.layers),
                    volume: this.volume,
                    nightDim: this.nightDim,
                    dimLevel: this.dimLevel,
                    zenClean: this.zenClean,
                    autoDrift: this.autoDrift,
                    muteClicksInSleep: this.muteClicksInSleep,
                    speedIndex: game ? game.speedIndex : 1,
                    isPaused: game ? !!game.isPaused : false,
                    cam: game ? { scale: game.cam.scale, offsetX: game.cam.offsetX, offsetY: game.cam.offsetY } : { scale: 1.0, offsetX: 0, offsetY: 0 },
                    sfxEnabled: game && game.sound ? !!game.sound.enabled : true
                };
            }

            const p = this.bedtimeProfile;
            this.setVolume(p.volume);
            if (p.preset === "off") {
                this.setPreset("off");
            } else if (p.preset === "custom") {
                this.layers = Object.assign({}, DEFAULT_BEDTIME_PROFILE.layers, p.layers || {});
                this.preset = "custom";
                this.preferredPreset = "custom";
                if (!this.masterGain) this._startGraph();
                else this._applyLayerGainsSmooth();
            } else {
                this.setPreset(p.preset);
            }

            this.setDimLevel(p.dimLevel);
            this.setNightDim(!!p.nightDim);
            this.setAutoDrift(!!p.autoDrift);
            this.setZenClean(!!p.zenClean);
            this.setMuteClicksInSleep(!!p.muteClicksInSleep);
            this.setSleepTimer(p.timerMin, true);

            if (game) {
                game.driftYieldUntil = 0;
                if (typeof p.speedIdx === "number" && p.speedIdx >= 0) {
                    game.setSpeedIndex(p.speedIdx, false);
                } else if (game.isPaused) {
                    game.isPaused = false;
                }
            }

            this.bedtimeActive = true;
            this._savePrefs();
            return true;
        } catch (err) {
            if (this.logger) this.logger.logError("SleepSoundscape", "MEDIUM", "StartBedtimeError", err.message, err.stack);
            return false;
        }
    }

    stopBedtimeMode(game) {
        try {
            const snap = this.preBedtimeSnapshot || {
                preset: "off",
                layers: Object.assign({}, DEFAULT_BEDTIME_PROFILE.layers),
                volume: this.volume,
                nightDim: false,
                dimLevel: 0.62,
                zenClean: false,
                autoDrift: false,
                muteClicksInSleep: true,
                speedIndex: 1,
                isPaused: false,
                cam: { scale: 1.0, offsetX: 0, offsetY: 0 },
                sfxEnabled: true
            };

            // Stop timer & wake lock first
            this.setSleepTimer(0, true);

            // Restore audio configuration
            this.volume = typeof snap.volume === "number" ? snap.volume : 0.48;
            this.layers = Object.assign({}, DEFAULT_BEDTIME_PROFILE.layers, snap.layers || {});
            if (!snap.preset || snap.preset === "off") {
                this.preset = "off";
                this.stopAudio(false);
            } else if (snap.preset === "custom") {
                this.preset = "custom";
                this.preferredPreset = "custom";
                if (!this.masterGain) this._startGraph();
                else this._applyLayerGainsSmooth();
            } else {
                this.setPreset(snap.preset);
            }

            // Restore visual & sleep toggles
            this.dimLevel = typeof snap.dimLevel === "number" ? snap.dimLevel : 0.62;
            this.nightDim = !!snap.nightDim;
            this.zenClean = !!snap.zenClean;
            this.autoDrift = !!snap.autoDrift;
            this.muteClicksInSleep = snap.muteClicksInSleep !== false;
            this._applyVisualSleepStyles();

            // Restore game speed, pause state, SFX & camera framing
            if (game) {
                if (game.sound) {
                    game.sound.enabled = snap.sfxEnabled !== false;
                    game.sound.sleepQuiet = this.shouldSuppressClicks();
                }
                if (typeof snap.speedIndex === "number" && snap.speedIndex >= 0 && typeof SPEED_PRESETS !== "undefined" && snap.speedIndex < SPEED_PRESETS.length) {
                    game.speedIndex = snap.speedIndex;
                }
                game.isPaused = !!snap.isPaused;
                if (snap.cam && typeof snap.cam.scale === "number") {
                    game.cam = {
                        scale: snap.cam.scale,
                        offsetX: snap.cam.offsetX || 0,
                        offsetY: snap.cam.offsetY || 0
                    };
                    game._clampCamera();
                }
                game._syncSpeedUI();
            }

            this.bedtimeActive = false;
            this.preBedtimeSnapshot = null;
            this._savePrefs();
            return true;
        } catch (err) {
            if (this.logger) this.logger.logError("SleepSoundscape", "MEDIUM", "StopBedtimeError", err.message, err.stack);
            return false;
        }
    }

    _ensureContext() {
        this.soundEngine.unlock();
        return this.soundEngine.ctx;
    }

    _createNoiseBuffer(ctx, type = "pink", seconds = 4) {
        const sr = ctx.sampleRate;
        const length = Math.floor(sr * seconds);
        const buf = ctx.createBuffer(1, length, sr);
        const out = buf.getChannelData(0);

        if (type === "brown") {
            let last = 0;
            for (let i = 0; i < length; i++) {
                const white = Math.random() * 2 - 1;
                last = (last + 0.02 * white) / 1.02;
                out[i] = last * 3.1;
            }
        } else {
            let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
            for (let i = 0; i < length; i++) {
                const white = Math.random() * 2 - 1;
                b0 = 0.99886 * b0 + white * 0.0555179;
                b1 = 0.99332 * b1 + white * 0.0750759;
                b2 = 0.96900 * b2 + white * 0.1538520;
                b3 = 0.86650 * b3 + white * 0.3104856;
                b4 = 0.55000 * b4 + white * 0.5329522;
                b5 = -0.7616 * b5 - white * 0.0168980;
                out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
                b6 = white * 0.115926;
            }
        }
        const fade = Math.min(2048, Math.floor(length * 0.05));
        for (let i = 0; i < fade; i++) {
            const t = i / fade;
            out[length - fade + i] = out[length - fade + i] * (1 - t) + out[i] * t;
        }
        return buf;
    }

    stopAudio(immediate = false) {
        if (this.cricketTimer) { clearTimeout(this.cricketTimer); this.cricketTimer = null; }
        if (this.dropTimer) { clearTimeout(this.dropTimer); this.dropTimer = null; }
        if (this.rustleTimer) { clearTimeout(this.rustleTimer); this.rustleTimer = null; }

        const ctx = this.soundEngine.ctx;
        const nodesToStop = this.activeNodes.slice();
        const oldMaster = this.masterGain;
        this.activeNodes = [];
        this.masterGain = null;
        this.layerGains = { earth: null, rain: null, crickets: null, rustle: null };

        if (ctx && oldMaster && !immediate) {
            const now = ctx.currentTime;
            try {
                oldMaster.gain.cancelScheduledValues(now);
                oldMaster.gain.setValueAtTime(Math.max(0.0001, oldMaster.gain.value), now);
                oldMaster.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
            } catch (err) {}
            setTimeout(() => this._disposeNodes(nodesToStop, oldMaster), 700);
        } else {
            this._disposeNodes(nodesToStop, oldMaster);
        }
    }

    _disposeNodes(nodes, master) {
        for (let i = 0; i < nodes.length; i++) {
            try { if (nodes[i].stop) nodes[i].stop(); } catch (err) {}
            try { if (nodes[i].disconnect) nodes[i].disconnect(); } catch (err) {}
        }
        try { if (master) master.disconnect(); } catch (err) {}
    }

    _startGraph() {
        const ctx = this._ensureContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, now);
        master.gain.exponentialRampToValueAtTime(Math.max(0.0001, this.volume * 0.56), now + 1.3);
        master.connect(ctx.destination);
        this.masterGain = master;
        this.isFading = false;

        // 1. EARTH HUM LAYER (Deep warm 195 Hz brown noise + 14s breathing LFO)
        const earthGain = ctx.createGain();
        earthGain.gain.setValueAtTime(Math.max(0.0001, this.layers.earth), now);
        earthGain.connect(master);
        {
            const src = ctx.createBufferSource();
            src.buffer = this._createNoiseBuffer(ctx, "brown", 5);
            src.loop = true;
            const lp = ctx.createBiquadFilter();
            lp.type = "lowpass"; lp.frequency.setValueAtTime(195, now); lp.Q.setValueAtTime(0.6, now);
            const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
            lfo.type = "sine"; lfo.frequency.setValueAtTime(0.07, now); lfoG.gain.setValueAtTime(32, now);
            lfo.connect(lfoG); lfoG.connect(lp.frequency);
            src.connect(lp); lp.connect(earthGain);
            src.start(now); lfo.start(now);
            this.activeNodes.push(src, lp, lfo, lfoG, earthGain);
        }

        // 2. GENTLE RAIN LAYER (Warm pink noise + 18s organic rainfall swell + distant droplets)
        const rainGain = ctx.createGain();
        rainGain.gain.setValueAtTime(Math.max(0.0001, this.layers.rain), now);
        rainGain.connect(master);
        {
            const src = ctx.createBufferSource();
            src.buffer = this._createNoiseBuffer(ctx, "pink", 4.5);
            src.loop = true;
            const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.setValueAtTime(170, now);
            const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(920, now); lp.Q.setValueAtTime(0.45, now);
            const swell = ctx.createGain(); swell.gain.setValueAtTime(0.85, now);
            const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
            lfo.type = "sine"; lfo.frequency.setValueAtTime(0.055, now); lfoG.gain.setValueAtTime(0.18, now);
            lfo.connect(lfoG); lfoG.connect(swell.gain);
            src.connect(hp); hp.connect(lp); lp.connect(swell); swell.connect(rainGain);
            src.start(now); lfo.start(now);
            this.activeNodes.push(src, hp, lp, swell, lfo, lfoG, rainGain);
        }

        // 3. NIGHT CRICKETS LAYER (Soft night air bed + warm low-passed distant cricket pulses)
        const cricketsGain = ctx.createGain();
        cricketsGain.gain.setValueAtTime(Math.max(0.0001, this.layers.crickets), now);
        cricketsGain.connect(master);
        {
            const src = ctx.createBufferSource();
            src.buffer = this._createNoiseBuffer(ctx, "pink", 4);
            src.loop = true;
            const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(420, now);
            const bedG = ctx.createGain(); bedG.gain.setValueAtTime(0.42, now);
            src.connect(lp); lp.connect(bedG); bedG.connect(cricketsGain);
            src.start(now);
            this.activeNodes.push(src, lp, bedG, cricketsGain);
        }

        // 4. SUBTLE SOIL RUSTLE LAYER (Ultra-soft muffled subterranean sand/soil whisper grains!)
        const rustleGain = ctx.createGain();
        rustleGain.gain.setValueAtTime(Math.max(0.0001, this.layers.rustle), now);
        rustleGain.connect(master);
        this.activeNodes.push(rustleGain);

        this.layerGains = { earth: earthGain, rain: rainGain, crickets: cricketsGain, rustle: rustleGain };

        this._scheduleSoftRaindrop(master, rainGain);
        this._scheduleDistantCricket(master, cricketsGain);
        this._scheduleSoilRustle(master, rustleGain);
    }

    setPreset(presetName) {
        try {
            if (presetName === "off") {
                this.preset = "off";
                this.stopAudio(false);
                this._savePrefs();
                return;
            }
            const cfg = SOUNDSCAPE_PRESETS[presetName];
            if (cfg) {
                this.layers = { earth: cfg.earth, rain: cfg.rain, crickets: cfg.crickets, rustle: cfg.rustle };
                this.preset = presetName;
                this.preferredPreset = presetName;
            } else {
                this.preset = "custom";
                this.preferredPreset = "custom";
            }
            this._savePrefs();

            if (!this.masterGain) {
                this._startGraph();
            } else {
                this._applyLayerGainsSmooth();
            }
        } catch (err) {
            if (this.logger) this.logger.logError("SleepSoundscape", "MEDIUM", "AudioError", err.message, err.stack);
        }
    }

    setLayerLevel(layerKey, val) {
        if (!(layerKey in this.layers)) return;
        this.layers[layerKey] = Math.max(0, Math.min(1, Number(val) || 0));
        const allZero = (this.layers.earth + this.layers.rain + this.layers.crickets + this.layers.rustle) < 0.02;
        if (allZero) {
            this.preset = "off";
            this.stopAudio(false);
            this._savePrefs();
            return;
        }
        this.preset = "custom";
        this.preferredPreset = "custom";
        this._savePrefs();
        if (!this.masterGain) this._startGraph();
        else this._applyLayerGainsSmooth();
    }

    _applyLayerGainsSmooth() {
        const ctx = this.soundEngine.ctx;
        if (!ctx || !this.masterGain) return;
        const now = ctx.currentTime;
        for (const k of ["earth", "rain", "crickets", "rustle"]) {
            const g = this.layerGains[k];
            if (g) {
                g.gain.cancelScheduledValues(now);
                g.gain.setTargetAtTime(Math.max(0.0001, this.layers[k]), now, 0.18);
            }
        }
    }

    _scheduleSoftRaindrop(master, rainBus) {
        if (!this.masterGain || this.masterGain !== master) return;
        const delayMs = 1500 + Math.random() * 3200;
        this.dropTimer = setTimeout(() => {
            if (!this.masterGain || this.masterGain !== master) return;
            const ctx = this.soundEngine.ctx;
            if (ctx && ctx.state === "running" && this.layers.rain > 0.05) {
                const now = ctx.currentTime;
                const osc = ctx.createOscillator(), g = ctx.createGain();
                osc.type = "sine";
                const f = 370 + Math.random() * 230;
                osc.frequency.setValueAtTime(f, now);
                osc.frequency.exponentialRampToValueAtTime(f * 1.45, now + 0.075);
                g.gain.setValueAtTime(0.0001, now);
                g.gain.linearRampToValueAtTime(0.042, now + 0.012);
                g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
                osc.connect(g); g.connect(rainBus);
                osc.start(now); osc.stop(now + 0.12);
            }
            this._scheduleSoftRaindrop(master, rainBus);
        }, delayMs);
    }

    _scheduleDistantCricket(master, cricketBus) {
        if (!this.masterGain || this.masterGain !== master) return;
        const delayMs = 2600 + Math.random() * 4800;
        this.cricketTimer = setTimeout(() => {
            if (!this.masterGain || this.masterGain !== master) return;
            const ctx = this.soundEngine.ctx;
            if (ctx && ctx.state === "running" && this.layers.crickets > 0.05) {
                const now = ctx.currentTime;
                const pulses = 2 + Math.floor(Math.random() * 2);
                const baseFreq = 2320 + Math.random() * 300;
                const lp = ctx.createBiquadFilter();
                lp.type = "lowpass"; lp.frequency.setValueAtTime(2750, now);
                lp.connect(cricketBus);

                for (let p = 0; p < pulses; p++) {
                    const start = now + p * 0.088;
                    const osc = ctx.createOscillator(), g = ctx.createGain();
                    osc.type = "sine";
                    osc.frequency.setValueAtTime(baseFreq, start);
                    g.gain.setValueAtTime(0.0001, start);
                    g.gain.linearRampToValueAtTime(0.026, start + 0.015);
                    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.068);
                    osc.connect(g); g.connect(lp);
                    osc.start(start); osc.stop(start + 0.074);
                }
            }
            this._scheduleDistantCricket(master, cricketBus);
        }, delayMs);
    }

    _scheduleSoilRustle(master, rustleBus) {
        if (!this.masterGain || this.masterGain !== master) return;
        const delayMs = 950 + Math.random() * 2400;
        this.rustleTimer = setTimeout(() => {
            if (!this.masterGain || this.masterGain !== master) return;
            const ctx = this.soundEngine.ctx;
            if (ctx && ctx.state === "running" && this.layers.rustle > 0.05) {
                const now = ctx.currentTime;
                const dur = 0.09 + Math.random() * 0.14;
                const len = Math.max(64, Math.floor(ctx.sampleRate * dur));
                const buf = ctx.createBuffer(1, len, ctx.sampleRate);
                const d = buf.getChannelData(0);
                for (let i = 0; i < len; i++) {
                    const env = Math.sin((i / len) * Math.PI);
                    d[i] = (Math.random() * 2 - 1) * env * 0.35;
                }
                const src = ctx.createBufferSource();
                src.buffer = buf;
                const bp = ctx.createBiquadFilter();
                bp.type = "bandpass";
                bp.frequency.setValueAtTime(480 + Math.random() * 440, now);
                bp.Q.setValueAtTime(1.8, now);
                const g = ctx.createGain();
                g.gain.setValueAtTime(0.11, now);
                src.connect(bp); bp.connect(g); g.connect(rustleBus);
                src.start(now);
            }
            this._scheduleSoilRustle(master, rustleBus);
        }, delayMs);
    }

    setVolume(v) {
        this.volume = Math.max(0.02, Math.min(1.0, Number(v) || 0.48));
        this._savePrefs();
        if (this.masterGain && !this.isFading && this.soundEngine.ctx) {
            const now = this.soundEngine.ctx.currentTime;
            this.masterGain.gain.cancelScheduledValues(now);
            this.masterGain.gain.setTargetAtTime(this.volume * 0.56, now, 0.12);
        }
    }

    setNightDim(enabled) {
        this.nightDim = !!enabled;
        this._savePrefs();
        this._applyVisualSleepStyles();
    }

    setDimLevel(level) {
        this.dimLevel = Math.max(0.20, Math.min(0.90, Number(level) || 0.62));
        this._savePrefs();
        this._applyVisualSleepStyles();
    }

    setZenClean(enabled) {
        this.zenClean = !!enabled;
        this._savePrefs();
        this._applyVisualSleepStyles();
    }

    setAutoDrift(enabled) {
        this.autoDrift = !!enabled;
        this._savePrefs();
    }

    _applyVisualSleepStyles() {
        document.body.classList.toggle("night-dim", this.nightDim);
        document.body.classList.toggle("zen-clean", this.zenClean);
        const ov = document.getElementById("night-dim-overlay");
        if (ov) {
            const aCenter = (this.dimLevel * 0.56).toFixed(2);
            const aEdge = Math.min(0.92, this.dimLevel * 1.12).toFixed(2);
            ov.style.background = `radial-gradient(circle at 50% 42%, rgba(36, 9, 4, ${aCenter}), rgba(12, 2, 1, ${aEdge}))`;
        }
    }

    setMuteClicksInSleep(enabled) {
        this.muteClicksInSleep = !!enabled;
        this._savePrefs();
    }

    async requestWakeLock() {
        if (!("wakeLock" in navigator) || this.wakeLock) return;
        try {
            this.wakeLock = await navigator.wakeLock.request("screen");
            this.wakeLock.addEventListener("release", () => { this.wakeLock = null; });
        } catch (err) {}
    }

    releaseWakeLock() {
        if (this.wakeLock) {
            try { this.wakeLock.release(); } catch (err) {}
            this.wakeLock = null;
        }
    }

    setSleepTimer(minutes, respectSilent = false) {
        this.timerDurationMin = Number(minutes) || 0;
        this.isFading = false;
        if (this.timerDurationMin <= 0) {
            this.timerEndAt = 0;
            this.releaseWakeLock();
            return;
        }
        this.timerEndAt = Date.now() + this.timerDurationMin * 60 * 1000;
        this.requestWakeLock();
        if (!respectSilent && this.preset === "off") {
            this.setPreset(this.preferredPreset || "cozy");
        }
    }

    extendSleepTimer(addMinutes = 15) {
        if (!this.timerEndAt) {
            this.setSleepTimer(addMinutes, false);
            return;
        }
        this.isFading = false;
        this.timerEndAt += addMinutes * 60 * 1000;
        this.timerDurationMin += addMinutes;
        if (this.masterGain && this.soundEngine.ctx) {
            const now = this.soundEngine.ctx.currentTime;
            this.masterGain.gain.cancelScheduledValues(now);
            this.masterGain.gain.setTargetAtTime(this.volume * 0.56, now, 0.3);
        }
    }

    getRemainingMs() {
        if (!this.timerEndAt) return 0;
        return Math.max(0, this.timerEndAt - Date.now());
    }

    formatRemaining() {
        const rem = this.getRemainingMs();
        if (rem <= 0) return "";
        const totalSec = Math.ceil(rem / 1000);
        const m = Math.floor(totalSec / 60);
        const s = totalSec % 60;
        return `${m}:${s < 10 ? "0" : ""}${s}`;
    }

    isActiveSleepMode() {
        return this.bedtimeActive || this.preset !== "off" || this.timerEndAt > 0 || this.nightDim;
    }

    shouldSuppressClicks() {
        return this.muteClicksInSleep && (this.bedtimeActive || this.preset !== "off" || this.timerEndAt > 0);
    }

    tick() {
        if (!this.timerEndAt) return;
        const remMs = this.timerEndAt - Date.now();
        if (remMs <= 0) {
            this.timerEndAt = 0;
            this.timerDurationMin = 0;
            this.isFading = false;
            this.preset = "off";
            this.stopAudio(true);
            this.releaseWakeLock();
            if (typeof this.onTimerFinish === "function") this.onTimerFinish();
            return;
        }
        const fadeMs = this.fadeDurationSec * 1000;
        if (remMs <= fadeMs && this.masterGain && this.soundEngine.ctx) {
            this.isFading = true;
            const frac = Math.max(0.001, remMs / fadeMs);
            const curved = frac * frac;
            const now = this.soundEngine.ctx.currentTime;
            try {
                this.masterGain.gain.cancelScheduledValues(now);
                this.masterGain.gain.setTargetAtTime(Math.max(0.0001, this.volume * 0.56 * curved), now, 0.25);
            } catch (err) {}
        }
    }
}

class FieldBadgeTracker {
    constructor() {
        this.unlocked = this._load();
    }

    _load() {
        try { return JSON.parse(localStorage.getItem(BADGES_STORAGE_KEY) || "{}"); }
        catch (err) { return {}; }
    }

    _save() {
        try { localStorage.setItem(BADGES_STORAGE_KEY, JSON.stringify(this.unlocked)); }
        catch (err) {}
    }

    getCount() { return Object.keys(this.unlocked).length; }
    getTotal() { return FIELD_BADGES.length; }

    unlock(id, game) {
        if (this.unlocked[id]) return false;
        const def = FIELD_BADGES.find((b) => b.id === id);
        if (!def) return false;
        this.unlocked[id] = { at: new Date().toISOString().slice(0, 10) };
        this._save();
        game.addJournal(`Badge Unlocked: ${def.name} — ${def.desc}`);
        if (!game.soundscape || !game.soundscape.isActiveSleepMode()) {
            showToast(`Badge Unlocked: ${def.name}!`);
            game.sound.playClick(640);
        }
        return true;
    }

    evaluate(game) {
        if (!game || !game.queen || !game.world) return;
        const totalAnts = game.ants.length + 1;
        if (game.queen.phase === "established") this.unlock("first_founding", game);
        if (totalAnts >= 10) this.unlock("nanitic_nursery", game);
        if (totalAnts >= 25) this.unlock("metropolis", game);
        if (game.world.queenRow >= game.world.surfaceRow && game.world.pupaeCarved && game.world.granaryCarved && game.world.deepCarved) {
            this.unlock("master_arch", game);
        }
        if ((game.stats.trophallaxis || 0) >= 25) this.unlock("trophallaxis_25", game);
        if ((game.stats.coopHauls || 0) >= 1) this.unlock("coop_haul", game);
        if ((game.stats.wasteComposted || 0) >= 10) this.unlock("bioactive_10", game);
        if ((game.stats.alatesFlown || 0) >= 1) this.unlock("nuptial_flight", game);
        if (game.ants.some((a) => a.caste === "replete") || (game.stats.foodHarvested || 0) >= 40) {
            this.unlock("sweet_larder", game);
        }

        let occupiedSlots = 0;
        for (let s = 1; s <= MAX_SLOTS; s++) {
            if (s === game.activeSlot && !game.pendingNewSlot) occupiedSlots++;
            else if (game.getSlotSummary(s)) occupiedSlots++;
        }
        if (occupiedSlots >= 2) this.unlock("dual_habitat", game);
        if (occupiedSlots >= 3) this.unlock("full_rack", game);
    }

    renderListHTML() {
        return FIELD_BADGES.map((b) => {
            const info = this.unlocked[b.id];
            const cls = info ? "badge-item unlocked" : "badge-item locked";
            const status = info ? `<span class="badge-date">${info.at}</span>` : `<span class="badge-lock">Locked</span>`;
            return `<div class="${cls}">` +
                   `<div class="badge-ico">${b.icon}</div>` +
                   `<div class="badge-body"><div class="badge-name">${b.name} ${status}</div><div class="badge-desc">${b.desc}</div></div>` +
                   `</div>`;
        }).join("");
    }
}
