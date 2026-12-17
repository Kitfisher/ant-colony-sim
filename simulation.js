// File: /ant_colony_web/simulation.js | Version: 3.0.0
// Core simulation layer: Error/Change logging (Sheets webhook), procedural audio, SoilWorld,
// FoundingQueen, and species-realistic autonomous Ant agents.

function lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    return a + diff * t;
}

function tileHash(c, r) {
    const n = Math.sin(c * 127.1 + r * 311.7) * 43758.5453;
    return n - Math.floor(n);
}

class ErrorAndChangeLogger {
    constructor(webhookUrl = "") {
        this.webhookUrl = webhookUrl;
        this.errorLog = JSON.parse(localStorage.getItem("bat_ant_errors_v300") || "[]");
        this.changeLog = JSON.parse(localStorage.getItem("bat_ant_changes_v300") || "[]");
        if (this.changeLog.length === 0) {
            this.logChange(
                "3.0.0",
                "/ant_colony_web/",
                "Modular Refactor & Species-Realistic Ant Anatomy",
                "Refactored into 10 modular files (index.html, styles.css, species.js, weather.js, renderer.js, simulation.js, inspector.js, game.js, manifest.json, sw.js) and upgraded ants with alternating tripod gait, 3-segment legs, 1-node vs 2-node waists, species spines/beards/golden setae, Atta Minims hitchhiking leaves, Formicinae formic spray, Solenopsis stinger tip, and anatomical Inspector telemetry."
            );
        }
        window.addEventListener("error", (e) => {
            this.logError("GlobalWindow", "HIGH", "RuntimeError", e.message, e.error ? e.error.stack : "");
        });
    }

    logError(moduleName, severity, errType, message, stack = "") {
        const entry = {
            timestamp: new Date().toISOString(),
            module: moduleName,
            severity,
            errType,
            message: String(message).replace(/,/g, ";"),
            stack: String(stack).replace(/[\n\r,]/g, " | "),
            status: "Open"
        };
        this.errorLog.push(entry);
        localStorage.setItem("bat_ant_errors_v300", JSON.stringify(this.errorLog.slice(-200)));
        this._sendToWebhook("Error_Log", entry);
    }

    logChange(version, filePath, moduleName, summary, notes = "") {
        const entry = {
            timestamp: new Date().toISOString(),
            version,
            filePath,
            module: moduleName,
            summary: String(summary).replace(/,/g, ";"),
            notes: String(notes).replace(/,/g, ";")
        };
        this.changeLog.push(entry);
        localStorage.setItem("bat_ant_changes_v300", JSON.stringify(this.changeLog.slice(-100)));
        this._sendToWebhook("Change_Log", entry);
    }

    _sendToWebhook(tab, payload) {
        if (!this.webhookUrl) return;
        fetch(this.webhookUrl, {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ tab, payload })
        }).catch(() => {});
    }

    exportCSV() {
        let csv = "TAB,TIMESTAMP,COL2,COL3,COL4,COL5,COL6\n";
        this.errorLog.forEach((e) => {
            csv += `Error_Log,${e.timestamp},${e.module},${e.severity},${e.errType},${e.message},${e.status}\n`;
        });
        this.changeLog.forEach((c) => {
            csv += `Change_Log,${c.timestamp},${c.version},${c.filePath},${c.module},${c.summary},${c.notes}\n`;
        });
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ant_colony_v300_logs_${Date.now()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }
}

class SoundEngine {
    constructor() {
        this.enabled = true;
        this.ctx = null;
        this.lastDigTime = 0;
        this.lastMistTime = 0;
    }

    unlock() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    }

    playDig() {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        if (now - this.lastDigTime < 0.14) return;
        this.lastDigTime = now;
        const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(140 + Math.random() * 80, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.04);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(now); osc.stop(now + 0.05);
    }

    playChemicalPuff() {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        if (now - this.lastMistTime < 0.28) return;
        this.lastMistTime = now;
        const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(680 + Math.random() * 160, now);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.07);
        gain.gain.setValueAtTime(0.025, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(now); osc.stop(now + 0.08);
    }

    playFlightBuzz() {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(290, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.18);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(now); osc.stop(now + 0.23);
    }

    playClick(freq = 320) {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(now); osc.stop(now + 0.065);
    }
}

class SoilWorld {
    constructor(width, height, species, cellSize = 6) {
        this.species = species;
        this.cellSize = cellSize;
        this.cols = Math.max(30, Math.floor(width / cellSize));
        this.rows = Math.max(40, Math.floor(height / cellSize));
        this.surfaceRow = Math.floor(this.rows * 0.25);
        this.nestCol = Math.floor(this.cols / 2);
        this.queenCol = this.nestCol;
        this.queenRow = this.surfaceRow - 1;
        this.targetFoundingRow = Math.min(this.rows - 16, this.surfaceRow + 15);

        this.pupaeCol = Math.max(8, this.nestCol - 10);
        this.pupaeRow = Math.max(this.surfaceRow + 5, this.targetFoundingRow - 7);
        this.pupaeCarved = false;

        this.granaryCol = Math.min(this.cols - 8, this.nestCol + 11);
        this.granaryRow = Math.max(this.surfaceRow + 7, this.targetFoundingRow - 4);
        this.granaryCarved = false;

        this.deepCol = Math.min(this.cols - 8, this.nestCol + 8);
        this.deepRow = Math.min(this.rows - 7, this.targetFoundingRow + 8);
        this.deepCarved = false;

        this.ventCol = Math.max(7, this.nestCol - 13);
        this.entranceSealed = false;
        this.refuseCol = Math.max(4, this.nestCol - 22);
        this.aphidPlantCol = Math.min(this.cols - 6, this.nestCol + 17);
        this.seasonGrassColor = SEASON_DEFS.spring.grassColor;

        const total = this.cols * this.rows;
        this.cells = new Uint8Array(total);
        this.water = new Uint8Array(total);
        this.foodPher = new Float32Array(total);
        this.trailPher = new Float32Array(total);
        this.alarmPher = new Float32Array(total);

        this.distToQueen = new Uint16Array(total);
        this.distToPupae = new Uint16Array(total);
        this.distToGranary = new Uint16Array(total);
        this.distToSurface = new Uint16Array(total);
        this.digNudge = null;
        this.navDirty = true;
        this.terrainDirty = true;

        this.terrainCanvas = document.createElement("canvas");
        this.terrainCanvas.width = this.cols * cellSize;
        this.terrainCanvas.height = this.rows * cellSize;
        this.terrainCtx = this.terrainCanvas.getContext("2d");

        this._generateUntouchedTerrain();
    }

    idx(c, r) { return r * this.cols + c; }
    inBounds(c, r) { return c >= 1 && c < this.cols - 1 && r >= 1 && r < this.rows - 1; }

    getChamberClimate(chamberKey, wx) {
        const h = this.species.habitat;
        const depthBlend = chamberKey === "upper" ? 0.58 : (chamberKey === "side" ? 0.42 : (chamberKey === "queen" ? 0.28 : 0.16));
        const tempF = Math.round(wx.tempF * depthBlend + h.deepSoilTempF * (1 - depthBlend));
        let humOffset = chamberKey === "upper" ? -14 : (chamberKey === "side" ? -4 : (chamberKey === "queen" ? 10 : 16));
        if (this.species.usesRepletes && chamberKey === "deep") humOffset += 18;
        if (this.species.usesFungus && chamberKey === "side") humOffset += 12;
        if (wx.isRaining) humOffset += 6;
        const hum = Math.max(18, Math.min(98, Math.round(h.baseHumidity * 0.65 + wx.humidity * 0.35 + humOffset)));
        return { tempF, humidity: hum };
    }

    getChamberAt(col, row) {
        if (this.queenRow >= this.surfaceRow && Math.hypot(col - this.queenCol, row - this.queenRow) <= 6) {
            return { key: "queen", col: this.queenCol, row: this.queenRow, rx: 5.5, ry: 3.2 };
        }
        if (this.pupaeCarved && Math.hypot(col - this.pupaeCol, row - this.pupaeRow) <= 5.5) {
            return { key: "upper", col: this.pupaeCol, row: this.pupaeRow, rx: 5.2, ry: 2.8 };
        }
        if (this.granaryCarved && Math.hypot(col - this.granaryCol, row - this.granaryRow) <= 6.2) {
            return { key: "side", col: this.granaryCol, row: this.granaryRow, rx: 6.0, ry: 4.0 };
        }
        if (this.deepCarved && Math.hypot(col - this.deepCol, row - this.deepRow) <= 5.5) {
            return { key: "deep", col: this.deepCol, row: this.deepRow, rx: 5.2, ry: 3.2 };
        }
        return null;
    }

    depositPheromone(c, r, type, amount) {
        if (!this.inBounds(c, r)) return;
        const i = this.idx(c, r);
        if (type === "food") this.foodPher[i] = Math.min(1.0, this.foodPher[i] + amount);
        else if (type === "alarm") this.alarmPher[i] = Math.min(1.0, this.alarmPher[i] + amount);
        else this.trailPher[i] = Math.min(1.0, this.trailPher[i] + amount);
    }

    getFoodPheromone(c, r) { return this.inBounds(c, r) ? this.foodPher[this.idx(c, r)] : 0; }

    evaporatePheromones() {
        const len = this.foodPher.length;
        const fp = this.foodPher, tp = this.trailPher, ap = this.alarmPher;
        for (let i = 0; i < len; i++) {
            if (fp[i] > 0.02) fp[i] *= 0.985; else fp[i] = 0;
            if (tp[i] > 0.02) tp[i] *= 0.982; else tp[i] = 0;
            if (ap[i] > 0.02) ap[i] *= 0.965; else ap[i] = 0;
        }
    }

    _carveEllipse(cx, cy, rx, ry) {
        for (let dr = -ry; dr <= ry; dr++) {
            for (let dc = -rx; dc <= rx; dc++) {
                if ((dc * dc) / (rx * rx) + (dr * dr) / (ry * ry) <= 1) {
                    const nc = cx + dc, nr = cy + dr;
                    if (this.inBounds(nc, nr) && nr >= this.surfaceRow) this.cells[this.idx(nc, nr)] = 0;
                }
            }
        }
        this.navDirty = true; this.terrainDirty = true;
    }

    _carveTunnelPath(c1, r1, c2, r2) {
        const steps = Math.max(Math.abs(c2 - c1), Math.abs(r2 - r1), 1);
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const c = Math.round(c1 + (c2 - c1) * t), r = Math.round(r1 + (r2 - r1) * t);
            if (this.inBounds(c, r) && r >= this.surfaceRow) {
                this.cells[this.idx(c, r)] = 0;
                if (this.inBounds(c, r + 1)) this.cells[this.idx(c, r + 1)] = 0;
            }
        }
        this.navDirty = true; this.terrainDirty = true;
    }

    _generateUntouchedTerrain() {
        const nt = this.species.nestType;
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                const i = this.idx(c, r);
                if (r < this.surfaceRow) this.cells[i] = 0;
                else if (nt === "wood_log") {
                    if (r <= this.surfaceRow + 2) this.cells[i] = 7;
                    else if (r < this.surfaceRow + 12) this.cells[i] = 1;
                    else if (r < this.surfaceRow + 34) this.cells[i] = 2;
                    else this.cells[i] = 3;
                } else if (nt === "carton_stump") {
                    if (r <= this.surfaceRow + 3 && Math.abs(c - this.nestCol) < 15) this.cells[i] = 7;
                    else if (r < this.surfaceRow + 12) this.cells[i] = 1;
                    else if (r < this.surfaceRow + 34) this.cells[i] = 2;
                    else this.cells[i] = 3;
                } else {
                    if (r < this.surfaceRow + 10) this.cells[i] = 1;
                    else if (r < this.surfaceRow + 36) this.cells[i] = 2;
                    else this.cells[i] = 3;
                }
            }
        }
        const rockCount = nt === "wood_log" ? 6 : 14;
        for (let k = 0; k < rockCount; k++) {
            const rc = 4 + Math.floor(Math.random() * (this.cols - 8));
            const rr = this.surfaceRow + 8 + Math.floor(Math.random() * (this.rows - this.surfaceRow - 14));
            if (Math.abs(rc - this.nestCol) < 6 && rr < this.surfaceRow + 26) continue;
            if (Math.hypot(rc - this.granaryCol, rr - this.granaryRow) < 7) continue;
            if (Math.hypot(rc - this.pupaeCol, rr - this.pupaeRow) < 7) continue;
            if (Math.hypot(rc - this.deepCol, rr - this.deepRow) < 7) continue;
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    if (this.inBounds(rc + dc, rr + dr) && Math.random() < 0.72) this.cells[this.idx(rc + dc, rr + dr)] = 4;
                }
            }
        }
        this.navDirty = true; this.terrainDirty = true;
    }

    sealClaustralEntrance() {
        this.entranceSealed = true;
        for (let r = this.surfaceRow; r <= this.surfaceRow + 2; r++) {
            this.cells[this.idx(this.nestCol, r)] = 5; this.cells[this.idx(this.nestCol + 1, r)] = 5;
        }
        this.navDirty = true; this.terrainDirty = true;
    }

    openClaustralEntrance() {
        this.entranceSealed = false;
        for (let r = this.surfaceRow; r <= Math.min(this.rows - 4, this.queenRow); r++) {
            this.cells[this.idx(this.nestCol, r)] = 0; this.cells[this.idx(this.nestCol + 1, r)] = 0;
        }
        for (let r = 1; r < this.surfaceRow; r++) {
            this.cells[this.idx(this.nestCol, r)] = 0; this.cells[this.idx(this.nestCol + 1, r)] = 0;
        }
        this.navDirty = true; this.terrainDirty = true;
    }

    carvePupaeNursery() {
        if (this.pupaeCarved) return;
        this.pupaeCarved = true;
        const nt = this.species.nestType;
        if (nt === "carton_stump") {
            this._carveEllipse(this.pupaeCol, this.pupaeRow, 5, 1);
            this._carveEllipse(this.pupaeCol + 1, this.pupaeRow + 3, 4, 1);
            this._carveTunnelPath(this.nestCol, this.pupaeRow + 1, this.pupaeCol, this.pupaeRow);
            this.applyCartonLiningAround(this.pupaeCol, this.pupaeRow, 6);
        } else if (nt === "wood_log") {
            this._carveEllipse(this.pupaeCol, this.pupaeRow, 6, 2);
            this._carveTunnelPath(this.nestCol, this.pupaeRow, this.pupaeCol, this.pupaeRow);
        } else {
            this._carveEllipse(this.pupaeCol, this.pupaeRow, 4, 2);
            this._carveTunnelPath(this.nestCol, this.pupaeRow + 2, this.pupaeCol, this.pupaeRow);
            if (nt === "fungus_vents") {
                this._carveTunnelPath(this.pupaeCol, this.pupaeRow, this.ventCol, this.surfaceRow);
                this.cells[this.idx(this.ventCol, this.surfaceRow - 1)] = 5;
                this.cells[this.idx(this.ventCol + 2, this.surfaceRow - 1)] = 5;
            }
        }
        this.navDirty = true; this.terrainDirty = true;
    }

    carveGranaryChamber() {
        if (this.granaryCarved) return;
        this.granaryCarved = true;
        const nt = this.species.nestType;
        if (nt === "desert_replete") {
            this._carveEllipse(this.granaryCol, this.granaryRow, 6, 4);
            this._carveTunnelPath(this.nestCol, this.granaryRow + 1, this.granaryCol, this.granaryRow + 1);
        } else if (nt === "fungus_vents") {
            this._carveEllipse(this.granaryCol, this.granaryRow, 5, 4);
            this._carveTunnelPath(this.nestCol, this.granaryRow + 1, this.granaryCol, this.granaryRow);
        } else if (nt === "carton_stump") {
            this._carveEllipse(this.granaryCol, this.granaryRow, 5, 2);
            this._carveTunnelPath(this.nestCol, this.granaryRow + 1, this.granaryCol, this.granaryRow);
            this.applyCartonLiningAround(this.granaryCol, this.granaryRow, 6);
        } else if (nt === "wood_log") {
            this._carveEllipse(this.granaryCol, this.granaryRow, 6, 2);
            this._carveTunnelPath(this.nestCol, this.granaryRow, this.granaryCol, this.granaryRow);
        } else {
            this._carveEllipse(this.granaryCol, this.granaryRow, 5, 2);
            this._carveTunnelPath(this.nestCol, this.granaryRow + 2, this.granaryCol, this.granaryRow);
        }
        this.navDirty = true; this.terrainDirty = true;
    }

    carveDeepSpecialtyChamber() {
        if (this.deepCarved) return;
        this.deepCarved = true;
        const nt = this.species.nestType;
        this._carveEllipse(this.deepCol, this.deepRow, 5, 3);
        this._carveTunnelPath(this.queenCol, this.queenRow, this.deepCol, this.deepRow);
        if (nt === "desert_replete") {
            for (let dc = -3; dc <= 3; dc++) {
                const wc = this.deepCol + dc, wr = this.deepRow + 2;
                if (this.inBounds(wc, wr) && this.cells[this.idx(wc, wr)] === 0) this.water[this.idx(wc, wr)] = 4;
            }
        } else if (nt === "carton_stump") {
            this.applyCartonLiningAround(this.deepCol, this.deepRow, 6);
        }
        this.navDirty = true; this.terrainDirty = true;
    }

    applyCartonLiningAround(c, r, radius = 2) {
        for (let dr = -radius; dr <= radius; dr++) {
            for (let dc = -radius; dc <= radius; dc++) {
                const nc = c + dc, nr = r + dr;
                if (!this.inBounds(nc, nr) || nr <= this.surfaceRow + 1) continue;
                const val = this.cells[this.idx(nc, nr)];
                if ((val === 1 || val === 2 || val === 3 || val === 7) &&
                    (this.cells[this.idx(nc - 1, nr)] === 0 || this.cells[this.idx(nc + 1, nr)] === 0 ||
                     this.cells[this.idx(nc, nr - 1)] === 0 || this.cells[this.idx(nc, nr + 1)] === 0) &&
                    Math.random() < 0.72) {
                    this.cells[this.idx(nc, nr)] = 6;
                    this.terrainDirty = true;
                }
            }
        }
    }

    rebuildTerrainCache() {
        this.terrainDirty = false;
        const ctx = this.terrainCtx, cs = this.cellSize, nt = this.species.nestType, palette = this.species.soilPalette;
        ctx.clearRect(0, 0, this.terrainCanvas.width, this.terrainCanvas.height);

        for (let r = 0; r < this.rows; r++) {
            const py = r * cs, rowOff = r * this.cols;
            for (let c = 0; c < this.cols; c++) {
                const val = this.cells[rowOff + c];
                if (val === 0) {
                    if (r >= this.surfaceRow) {
                        if (r > 0 && this.cells[this.idx(c, r - 1)] !== 0) { ctx.fillStyle = "rgba(0, 0, 0, 0.32)"; ctx.fillRect(c * cs, py, cs, 2); }
                        if (r < this.rows - 1 && this.cells[this.idx(c, r + 1)] !== 0) { ctx.fillStyle = "rgba(255, 225, 185, 0.08)"; ctx.fillRect(c * cs, py + cs - 1.5, cs, 1.5); }
                    }
                    continue;
                }
                const h = tileHash(c, r);
                ctx.fillStyle = palette[val] || "#5c422a";
                ctx.fillRect(c * cs, py, cs, cs);
                if (nt === "wood_log" && (val === 1 || val === 2 || val === 3)) {
                    const ring = Math.sin((r * 0.85) + Math.sin(c * 0.14) * 1.4);
                    if (ring > 0.35) { ctx.fillStyle = "rgba(38, 22, 10, 0.28)"; ctx.fillRect(c * cs, py + 1, cs, 2); }
                    else if (ring < -0.55) { ctx.fillStyle = "rgba(185, 145, 95, 0.12)"; ctx.fillRect(c * cs, py + 2, cs, 1.5); }
                } else if (val === 6) {
                    ctx.fillStyle = h > 0.5 ? "rgba(225, 200, 160, 0.24)" : "rgba(65, 45, 25, 0.28)";
                    ctx.fillRect(c * cs + 1, py + 1, cs - 2, 1.5); ctx.fillRect(c * cs + 1, py + 4, cs - 2, 1);
                } else if (val === 4) {
                    ctx.fillStyle = "rgba(255, 255, 255, 0.18)"; ctx.fillRect(c * cs, py, cs - 1, 1.5);
                    ctx.fillStyle = "rgba(0, 0, 0, 0.28)"; ctx.fillRect(c * cs, py + cs - 1.5, cs, 1.5);
                } else {
                    if (h > 0.72) { ctx.fillStyle = "rgba(255, 232, 195, 0.11)"; ctx.fillRect(c * cs + 1, py + 1, 2, 2); }
                    else if (h < 0.25) { ctx.fillStyle = "rgba(15, 10, 5, 0.20)"; ctx.fillRect(c * cs + 2, py + 2, 2, 2); }
                }
            }
        }

        const surfY = this.surfaceRow * cs;
        if (nt === "wood_log") {
            ctx.fillStyle = "#4d351e"; ctx.fillRect(0, surfY - 2, this.terrainCanvas.width, 3);
            ctx.fillStyle = this.seasonGrassColor;
            for (let c = 2; c < this.cols - 2; c += 5) {
                if (tileHash(c, 9) > 0.35 && Math.abs(c - this.nestCol) > 2) ctx.fillRect(c * cs, surfY - 3, cs * 2.5, 2.5);
            }
        } else if (nt === "desert_replete" || nt === "arid_crater") {
            ctx.fillStyle = this.seasonGrassColor; ctx.fillRect(0, surfY - 2, this.terrainCanvas.width, 3);
            for (let c = 2; c < this.cols - 2; c += 3) {
                if (tileHash(c, 3) > 0.45 && Math.abs(c - this.nestCol) > 1) {
                    ctx.fillStyle = tileHash(c, 7) > 0.5 ? "#8f8577" : "#c7b28f";
                    ctx.fillRect(c * cs, surfY - 3, 3, 2);
                }
            }
        } else {
            ctx.fillStyle = this.seasonGrassColor;
            if (this.cells[this.idx(this.nestCol, this.surfaceRow)] === 0) {
                ctx.fillRect(0, surfY - 2, this.nestCol * cs, 3.5);
                ctx.fillRect((this.nestCol + 2) * cs, surfY - 2, this.terrainCanvas.width - (this.nestCol + 2) * cs, 3.5);
            } else ctx.fillRect(0, surfY - 2, this.terrainCanvas.width, 3.5);
        }
    }

    isWalkable(c, r) {
        if (!this.inBounds(c, r) || this.cells[this.idx(c, r)] !== 0) return false;
        if (r >= this.surfaceRow) return true;
        return this.cells[this.idx(c, r + 1)] !== 0 ||
               (c > 1 && this.cells[this.idx(c - 1, r + 1)] !== 0) ||
               (c < this.cols - 2 && this.cells[this.idx(c + 1, r + 1)] !== 0);
    }

    getSurfaceYCol(c) {
        const col = Math.max(1, Math.min(this.cols - 2, c));
        for (let r = 1; r <= this.surfaceRow; r++) {
            if (this.cells[this.idx(col, r)] !== 0) return r - 1;
        }
        return this.surfaceRow - 1;
    }

    getShrubBasePos() {
        const cs = this.cellSize;
        return { x: this.aphidPlantCol * cs + cs * 0.5, y: this.getSurfaceYCol(this.aphidPlantCol) * cs + cs };
    }

    dropSpoilDirt(c) {
        let col = Math.max(3, Math.min(this.cols - 4, c));
        const isEntrance = (x) => x >= this.nestCol - 1 && x <= this.nestCol + 2;
        if (isEntrance(col)) col = col <= this.nestCol ? this.nestCol - 2 : this.nestCol + 3;
        const outward = col < this.nestCol ? -1 : 1;
        const maxMoundH = this.species.nestType === "dome_mound" ? 9 : (this.species.nestType === "arid_crater" ? 4 : 6);
        for (let step = 0; step < 18; step++) {
            const hCurr = this.getSurfaceYCol(col);
            const heightAboveGround = (this.surfaceRow - 1) - hCurr;
            const distFromHole = Math.min(Math.abs(col - this.nestCol), Math.abs(col - (this.nestCol + 1)));
            const maxAllowedHeight = Math.min(maxMoundH, Math.max(1, distFromHole - 1));
            const nextOut = col + outward;
            if (heightAboveGround >= maxAllowedHeight && nextOut >= 3 && nextOut <= this.cols - 4) { col = nextOut; continue; }
            const hOut = (nextOut >= 3 && nextOut <= this.cols - 4) ? this.getSurfaceYCol(nextOut) : hCurr;
            if (hOut > hCurr + 1) col = nextOut; else break;
        }
        const topAirRow = this.getSurfaceYCol(col);
        if (topAirRow > 5 && ((this.surfaceRow - 1) - topAirRow) < maxMoundH && !isEntrance(col)) {
            this.cells[this.idx(col, topAirRow)] = 5;
            this._seedLocalDist(col, topAirRow - 1, this.distToQueen);
            this._seedLocalDist(col, topAirRow - 1, this.distToPupae);
            this._seedLocalDist(col, topAirRow - 1, this.distToGranary);
            this._seedLocalDist(col, topAirRow - 1, this.distToSurface);
            this.navDirty = true; this.terrainDirty = true;
        }
    }

    digCell(c, r, addCarton = false) {
        if (!this.inBounds(c, r) || r <= this.surfaceRow + 1) return false;
        const val = this.cells[this.idx(c, r)];
        if (val === 1 || val === 2 || val === 3 || val === 6 || val === 7) {
            this.cells[this.idx(c, r)] = 0;
            if (addCarton) this.applyCartonLiningAround(c, r, 1);
            this._seedLocalDist(c, r, this.distToQueen);
            this._seedLocalDist(c, r, this.distToPupae);
            this._seedLocalDist(c, r, this.distToGranary);
            this._seedLocalDist(c, r, this.distToSurface);
            this.navDirty = true; this.terrainDirty = true;
            return true;
        }
        return false;
    }

    _seedLocalDist(c, r, field) {
        if (!this.inBounds(c, r)) return;
        let minVal = 65535;
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if (dc === 0 && dr === 0) continue;
                const nc = c + dc, nr = r + dr;
                if (this.inBounds(nc, nr) && field[this.idx(nc, nr)] < minVal) minVal = field[this.idx(nc, nr)];
            }
        }
        if (minVal < 65534) field[this.idx(c, r)] = minVal + 1;
    }

    checkQueenEvacuation() {
        if (this.queenRow < this.surfaceRow + 3) return false;
        let waterNearQueen = 0;
        for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -3; dc <= 3; dc++) {
                const nc = this.queenCol + dc, nr = this.queenRow + dr;
                if (this.inBounds(nc, nr) && this.water[this.idx(nc, nr)] > 0) waterNearQueen++;
            }
        }
        if (waterNearQueen < 3) return false;
        let best = null, bestScore = -9999;
        for (let r = this.surfaceRow + 6; r < this.rows - 6; r += 2) {
            for (let c = 6; c < this.cols - 6; c += 2) {
                const idx = this.idx(c, r);
                if (this.cells[idx] === 0 && this.water[idx] === 0 && Math.hypot(c - this.queenCol, r - this.queenRow) >= 6) {
                    const score = r * 1.5 - Math.abs(c - this.nestCol) * 0.4;
                    if (score > bestScore) { bestScore = score; best = { c, r }; }
                }
            }
        }
        if (best) {
            this.queenCol = best.c; this.queenRow = best.r;
            this._carveEllipse(this.queenCol, this.queenRow, 5, 3);
            this.navDirty = true; this.terrainDirty = true; return true;
        }
        return false;
    }

    stepWater(isRaining) {
        if (isRaining) {
            for (let c = 2; c < this.cols - 2; c++) {
                if (this.cells[this.idx(c, this.surfaceRow)] === 0 && Math.random() < 0.16) {
                    this.water[this.idx(c, this.surfaceRow)] = Math.min(5, this.water[this.idx(c, this.surfaceRow)] + 2);
                }
            }
        }
        const maxFloodRow = Math.min(this.rows - 5, this.surfaceRow + 24);
        for (let r = maxFloodRow; r >= this.surfaceRow; r--) {
            for (let c = 2; c < this.cols - 2; c++) {
                const i = this.idx(c, r), w = this.water[i];
                if (w === 0) continue;
                if (this.species.usesRepletes && this.deepCarved && Math.hypot(c - this.deepCol, r - this.deepRow) <= 4) continue;
                if (!isRaining && Math.random() < 0.04) { this.water[i] = w - 1; continue; }
                const below = this.idx(c, r + 1);
                if (r + 1 <= maxFloodRow && this.cells[below] === 0 && this.water[below] < 5) { this.water[below]++; this.water[i]--; }
                else {
                    const side = this.idx(c + (Math.random() < 0.5 ? -1 : 1), r);
                    if (this.cells[side] === 0 && this.water[side] < w) { this.water[side]++; this.water[i]--; }
                }
            }
        }
    }

    rebuildNavigation() {
        this.navDirty = false;
        this._bfs(this.queenCol, this.queenRow, this.distToQueen);
        if (this.pupaeCarved) this._bfs(this.pupaeCol, this.pupaeRow, this.distToPupae); else this.distToPupae.fill(65535);
        if (this.granaryCarved) this._bfs(this.granaryCol, this.granaryRow, this.distToGranary); else this.distToGranary.fill(65535);
        this._bfs(this.nestCol, this.surfaceRow - 1, this.distToSurface);
    }

    _bfs(startC, startR, distArray) {
        distArray.fill(65535);
        if (!this.inBounds(startC, startR) || !this.isWalkable(startC, startR)) return;
        const queue = new Int32Array(this.cols * this.rows);
        let head = 0, tail = 0;
        const startIdx = this.idx(startC, startR);
        distArray[startIdx] = 0; queue[tail++] = startIdx;
        const dirs = [-1,0, 1,0, 0,-1, 0,1, -1,-1, 1,-1, -1,1, 1,1];
        while (head < tail) {
            const curr = queue[head++], cr = Math.floor(curr / this.cols), cc = curr - cr * this.cols, nextDist = distArray[curr] + 1;
            for (let d = 0; d < 16; d += 2) {
                const nc = cc + dirs[d], nr = cr + dirs[d + 1];
                if (!this.inBounds(nc, nr)) continue;
                const nIdx = this.idx(nc, nr);
                if (distArray[nIdx] === 65535 && this.isWalkable(nc, nr)) { distArray[nIdx] = nextDist; queue[tail++] = nIdx; }
            }
        }
    }
}

class FoundingQueen {
    constructor(startCol, startRow, species) {
        this.c = startCol; this.r = startRow; this.prevC = startCol; this.prevR = startRow;
        this.angle = 0; this.targetAngle = 0; this.moveProgress = 0; this.legPhase = 0;
        this.phase = "searching";
        this.reserves = species.foundingMode === "semi-claustral" ? 45 : 100;
        this.carryingFood = false; this.eggCooldown = 45; this.carveStep = 0;
        this.forageDir = Math.random() < 0.5 ? -1 : 1; this.hasWings = true;
    }

    getRenderPos(world) {
        const cs = world.cellSize, t = Math.min(1, Math.max(0, this.moveProgress));
        return { x: (this.prevC + (this.c - this.prevC) * t) * cs + cs * 0.5, y: (this.prevR + (this.r - this.prevR) * t) * cs + cs * 0.5 };
    }

    getPhaseLabel(inDiapause) {
        if (inDiapause) return "Overwintering (Diapause)";
        return {
            searching: "Searching for Nest Site", digging_shaft: "Excavating Founding Shaft",
            carving_chamber: "Carving Founding Cell", founding: "Raising First Nanitics",
            foraging: "Semi-Claustral Foraging", returning: "Returning With Food", established: "Laying Eggs in Royal Cell"
        }[this.phase] || this.phase;
    }

    step(sim, stepScale) {
        if (stepScale <= 0) return;
        const world = sim.world, sp = sim.species, inDiapause = sim.isInDiapause();
        if ((this.phase === "established" || this.phase === "founding") && Math.hypot(this.c - world.queenCol, this.r - world.queenRow) > 6) {
            this.c = world.queenCol; this.r = world.queenRow; this.prevC = this.c; this.prevR = this.r;
        }
        const isMoving = (this.phase === "searching" || this.phase === "digging_shaft" || this.phase === "foraging" || this.phase === "returning");
        const qSpeed = this.phase === "digging_shaft" ? 0.08 : 0.14;
        if (isMoving) { this.moveProgress += qSpeed * stepScale; this.legPhase += 0.42 * stepScale; this.angle = lerpAngle(this.angle, this.targetAngle, Math.min(1, 0.25 * stepScale)); }
        else { this.moveProgress = 1; this.angle = lerpAngle(this.angle, 0, Math.min(1, 0.12 * stepScale)); }

        if (this.phase === "searching") {
            if (this.moveProgress >= 1.0) {
                this.moveProgress -= 1.0; this.prevC = this.c; this.prevR = this.r;
                if (this.c !== world.nestCol) { const dir = Math.sign(world.nestCol - this.c); this.c += dir; this.r = world.getSurfaceYCol(this.c); this.targetAngle = dir > 0 ? 0 : Math.PI; }
                else { this.hasWings = false; this.phase = "digging_shaft"; this.targetAngle = Math.PI / 2; showToast(`${sp.name} Queen shed her wings & started digging!`); sim.sound.playDig(); }
            }
            return;
        }
        if (this.phase === "digging_shaft") {
            if (this.moveProgress >= 1.0) {
                this.moveProgress -= 1.0; this.prevC = this.c; this.prevR = this.r;
                const nextR = this.r + 1;
                if (nextR <= world.targetFoundingRow) {
                    world.cells[world.idx(world.nestCol, nextR)] = 0; world.cells[world.idx(world.nestCol + 1, nextR)] = 0;
                    if (sp.usesCarton && nextR > world.surfaceRow + 2) world.applyCartonLiningAround(world.nestCol, nextR, 1);
                    this.c = world.nestCol; this.r = nextR; this.targetAngle = Math.PI / 2;
                    world.dropSpoilDirt(world.nestCol + (Math.random() < 0.5 ? -3 : 4));
                    world.navDirty = true; world.terrainDirty = true; sim.stats.soilDug += 2; sim.sound.playDig();
                } else { this.phase = "carving_chamber"; this.carveStep = 0; }
            }
            return;
        }
        if (this.phase === "carving_chamber") {
            this.carveStep += stepScale;
            if (this.carveStep >= 22) {
                world.queenCol = world.nestCol; world.queenRow = this.r;
                world._carveEllipse(world.queenCol, world.queenRow, 4, 2);
                if (sp.usesCarton) world.applyCartonLiningAround(world.queenCol, world.queenRow, 5);
                if (sp.foundingMode === "claustral" || sp.foundingMode === "fungus") {
                    world.sealClaustralEntrance();
                    if (sp.foundingMode === "fungus") { sim.fungusSize = 6; showToast("Leafcutter Queen sealed her cell & planted starter Fungus!"); }
                    else showToast(`${sp.name} Queen sealed her claustral cell!`);
                } else showToast("Harvester Queen (Semi-Claustral) — drop Seeds for her!");
                world.rebuildNavigation(); this.phase = "founding"; this.eggCooldown = 25; sim.sound.playClick(460);
            }
            return;
        }
        if (this.phase === "foraging") {
            if (this.moveProgress >= 1.0) {
                this.moveProgress -= 1.0; this.prevC = this.c; this.prevR = this.r;
                if (inDiapause || sim.isRainingNow()) { this.phase = "returning"; return; }
                if (this.r >= world.surfaceRow) { this.r--; this.targetAngle = -Math.PI / 2; }
                else {
                    if (sim.tryPickupFood(this.c, this.r)) { this.carryingFood = true; this.phase = "returning"; sim.sound.playClick(420); return; }
                    if (sim.foods.length > 0) {
                        let nearest = sim.foods[0], bestD = Math.abs(nearest.c - this.c);
                        for (let i = 1; i < sim.foods.length; i++) { const d = Math.abs(sim.foods[i].c - this.c); if (d < bestD) { bestD = d; nearest = sim.foods[i]; } }
                        if (nearest.c !== this.c) this.forageDir = Math.sign(nearest.c - this.c);
                    } else if (this.c <= 4 || this.c >= world.cols - 5) this.forageDir *= -1;
                    const nc = this.c + this.forageDir;
                    if (nc >= 3 && nc <= world.cols - 4) { this.c = nc; this.r = world.getSurfaceYCol(nc); this.targetAngle = this.forageDir > 0 ? 0 : Math.PI; }
                }
            }
            return;
        }
        if (this.phase === "returning") {
            if (this.moveProgress >= 1.0) {
                this.moveProgress -= 1.0; this.prevC = this.c; this.prevR = this.r;
                if (this.r < world.surfaceRow) {
                    if (this.c === world.nestCol || this.c === world.nestCol + 1) { this.r = world.surfaceRow; this.targetAngle = Math.PI / 2; }
                    else { const dir = Math.sign(world.nestCol - this.c); this.c += dir; this.r = world.getSurfaceYCol(this.c); this.targetAngle = dir > 0 ? 0 : Math.PI; }
                } else if (this.r < world.queenRow) { this.r++; this.targetAngle = Math.PI / 2; }
                else {
                    this.c = world.queenCol; this.r = world.queenRow;
                    if (this.carryingFood) { this.carryingFood = false; this.reserves = Math.min(100, this.reserves + 35); sim.foodStored += 2; }
                    this.phase = sim.ants.length >= 2 ? "established" : "founding";
                }
            }
            return;
        }
        if (inDiapause) return;
        this.eggCooldown -= stepScale;
        if (this.phase === "founding") {
            if (sim.ants.length >= 2 && !world.entranceSealed) {
                this.phase = "established"; world._carveEllipse(world.queenCol, world.queenRow, 5, 3);
                if (sp.usesCarton) world.applyCartonLiningAround(world.queenCol, world.queenRow, 6);
                showToast("First Nanitics opened the nest! Colony established!"); sim.sound.playClick(580); return;
            }
            const isDay = sim.timeOfDay >= 0.12 && sim.timeOfDay <= 0.78;
            if (sp.foundingMode === "semi-claustral" && this.reserves < 35 && sim.foods.length > 0 && !sim.isRainingNow() && isDay) { this.phase = "foraging"; return; }
            if (this.eggCooldown <= 0 && sim.broodItems.length < 5 && (this.reserves >= 14 || sim.foodStored >= 1)) {
                if (sim.foodStored >= 1) sim.foodStored--; else this.reserves -= 14;
                sim.broodItems.push({ stage: "egg", progress: 0, isNanitic: true, zone: "humid" });
                this.eggCooldown = sp.eggInterval * 0.7;
            }
        } else if (this.phase === "established") {
            const maxBrood = Math.min(28, 6 + Math.floor(sim.ants.length * 0.45));
            const hasNutrition = sim.foodStored >= 1 || (sp.usesFungus && sim.fungusSize >= 6);
            if (this.eggCooldown <= 0 && sim.broodItems.length < maxBrood && hasNutrition && sim.ants.length < sim.maxAnts) {
                if (sim.foodStored >= 1) sim.foodStored--;
                else if (sp.usesFungus && sim.fungusSize >= 6) sim.fungusSize = Math.max(4, sim.fungusSize - 0.5);
                sim.broodItems.push({ stage: "egg", progress: 0, isNanitic: false, zone: "humid" });
                this.eggCooldown = sp.eggInterval;
            }
        }
    }
}

class Ant {
    constructor(col, row, caste, isNanitic = false, morphClass = null) {
        this.c = col; this.r = row; this.prevC = col; this.prevR = row; this.lastC = col; this.lastR = row;
        this.caste = caste;                // 'nurse', 'digger', 'forager', 'major', 'replete'
        this.morphClass = morphClass;      // 'minim', 'minor', 'media', 'major', 'replete', or null
        this.isNanitic = isNanitic;
        this.age = 0; this.carrying = null; this.carriedBrood = null;
        this.hitchhiker = false;           // Atta cephalotes Minim riding atop carried leaf!
        this.crop = 0.55; this.trophTimer = 0; this.trophCooldown = 40;
        this.dirX = Math.random() < 0.5 ? -1 : 1; this.digDirC = this.dirX; this.digDirR = 1;
        this.angle = 0; this.targetAngle = 0; this.moveProgress = Math.random(); this.legPhase = Math.random() * Math.PI * 2;
        this.seedPhase = Math.random() * 6.283;
        this.stuckTicks = 0; this.surfaceTimer = 0; this.restTimer = 0;
        this.guardInside = Math.random() < 0.45; this.gasterRaised = 0; this.alertTimer = 0;
        this.climbState = null; this.climbBranch = 0; this.climbT = 0; this.milkTimer = 0;
    }

    getRenderScale(sp) {
        if (this.caste === "major") return sp.attaSpines ? 1.54 : (sp.subfamily === "Formicinae" ? 1.46 : 1.36);
        if (this.caste === "replete") return 1.05;
        if (this.isNanitic) return 0.74;
        if (this.morphClass === "minim") return 0.68;
        if (this.morphClass === "minor") return 0.86;
        if (this.morphClass === "media") return 1.08;
        return 1.0;
    }

    getVisualCaste() {
        if (this.caste === "major") return "major";
        if (this.caste === "replete") return "replete";
        if (this.morphClass === "minim") return "minim";
        if (this.morphClass === "media") return "media";
        return "worker";
    }

    getRenderPos(world) {
        const cs = world.cellSize;
        if (this.climbState) {
            const base = world.getShrubBasePos();
            const bpos = evalBranchPos(base.x, base.y, this.climbBranch, this.climbT);
            return { x: bpos.x, y: bpos.y };
        }
        const t = Math.min(1, Math.max(0, this.moveProgress));
        return { x: (this.prevC + (this.c - this.prevC) * t) * cs + cs * 0.5, y: (this.prevR + (this.r - this.prevR) * t) * cs + cs * 0.5 };
    }

    getTaskLabel(sim) {
        if (this.caste === "replete") return "Living Larder (Ceiling-Hung)";
        if (sim.isInDiapause()) return "Diapause Cluster";
        if (this.trophTimer > 0) return "Trophallaxis Sharing";
        if (this.climbState === "milking") return "Drumming & Milking Aphids";
        if (this.climbState === "defending") return "Defending Aphid Shrub";
        if (this.climbState) return "Climbing Branch";
        if (this.carrying === "pupa") return `Sorting ${sim.species.spinsCocoons ? "Cocoon" : "Pupa"} to Dry Zone`;
        if (this.carrying === "food") return this.hitchhiker ? "Hauling Leaf (+ Minim Guard!)" : "Hauling Food Home";
        if (this.carrying === "dirt") return sim.species.nestType === "wood_log" ? "Clearing Sawdust Frass" : "Excavating Soil Clod";
        if (this.carrying === "waste") return "Hauling Refuse Out";
        if (this.gasterRaised > 0) return sim.species.heartGaster ? "Gaster-Flagging Mist!" : "Defensive Stinger/Spray!";
        if (sim.world.entranceSealed) return "Inside Sealed Cell";
        if (this.caste === "nurse") return sim.species.usesFungus ? "Tending Fungus & Brood" : "Tending Queen & Brood";
        if (this.caste === "major") return sim.raiders.length > 0 ? "Repelling Raiders!" : "Guarding Colony";
        if (this.caste === "digger") return "Expanding Galleries";
        return this.r < sim.world.surfaceRow ? "Foraging on Surface" : "Resting / Exiting";
    }

    _stepClimbing(sim, stepScale) {
        const world = sim.world, base = world.getShrubBasePos(), climbStep = 0.022 * stepScale;
        this.legPhase += 0.50 * stepScale;
        const bpos = evalBranchPos(base.x, base.y, this.climbBranch, this.climbT);
        const branchBug = sim.ladybugs.find((b) => b.state === "feeding" && b.branch === this.climbBranch);
        if (branchBug && this.climbT > 0.62) {
            this.gasterRaised = 26; this.alertTimer = 26;
            if (Math.random() < 0.16 * Math.min(2, stepScale)) {
                world.depositPheromone(world.aphidPlantCol, Math.max(2, world.surfaceRow - 2), "alarm", 0.35);
                branchBug.hp -= (this.caste === "major" ? 2.6 : 1.7);
                sim.spawnChemicalMistPx(bpos.x, bpos.y - 2, "#ebe15f"); sim.sound.playChemicalPuff();
            }
        }
        const turnLerp = Math.min(1, 0.32 * Math.max(0.25, stepScale));
        if (this.climbState === "up") {
            this.climbT += climbStep; this.angle = lerpAngle(this.angle, bpos.angle, turnLerp);
            if (this.climbT >= 0.94) { this.climbT = 0.94; this.climbState = branchBug ? "defending" : "milking"; this.milkTimer = branchBug ? 28 : (24 + Math.floor(Math.random() * 14)); }
        } else if (this.climbState === "milking") {
            this.angle = lerpAngle(this.angle, bpos.angle + Math.sin(sim.simTime * 0.35) * 0.3, turnLerp);
            this.milkTimer -= stepScale;
            if (this.milkTimer <= 0) { if (sim.aphidHoneydew > 0) { sim.aphidHoneydew--; this.carrying = "food"; this.crop = 1.0; } this.climbState = "down"; }
        } else if (this.climbState === "defending") {
            this.angle = lerpAngle(this.angle, bpos.angle + Math.sin(sim.simTime * 0.4) * 0.35, turnLerp);
            if (!branchBug) { this.milkTimer -= stepScale; if (this.milkTimer <= 0) this.climbState = "down"; }
        } else if (this.climbState === "down") {
            this.climbT -= climbStep; this.angle = lerpAngle(this.angle, bpos.angle + Math.PI, turnLerp);
            if (this.climbT <= 0.02) {
                this.climbT = 0; this.climbState = null;
                this.c = world.aphidPlantCol; this.r = world.getSurfaceYCol(world.aphidPlantCol);
                this.prevC = this.c; this.prevR = this.r; this.surfaceTimer = 0;
                if (this.carrying === "food") world.depositPheromone(this.c, this.r, "food", 0.55);
            }
        }
    }

    step(sim, stepScale) {
        if (stepScale <= 0) return;
        if (this.caste === "replete") {
            this.prevC = this.c; this.prevR = this.r; this.moveProgress = 1; this.angle = Math.PI / 2;
            this.crop = Math.min(1.0, Math.max(0.35, 0.4 + sim.foodStored * 0.035));
            return;
        }
        const inDiapause = sim.isInDiapause();
        this.age += stepScale * (inDiapause ? 0.1 : 1.0);
        this.crop = Math.max(0.05, this.crop - (inDiapause ? 0.00004 : 0.00028) * stepScale);
        if (this.gasterRaised > 0) this.gasterRaised = Math.max(0, this.gasterRaised - stepScale);
        if (this.alertTimer > 0) this.alertTimer = Math.max(0, this.alertTimer - stepScale);
        if (this.trophCooldown > 0) this.trophCooldown = Math.max(0, this.trophCooldown - stepScale);
        if (this.trophTimer > 0) { this.trophTimer = Math.max(0, this.trophTimer - stepScale); this.angle = lerpAngle(this.angle, this.targetAngle, 0.35); return; }

        // Temporal polyethism (Note: Atta Minims stay inside tending the fungus garden!)
        if (this.caste === "nurse" && !this.carrying && !sim.world.entranceSealed && !inDiapause && this.age > 340 && this.morphClass !== "minim") {
            const diggers = sim.ants.filter((a) => a.caste === "digger").length;
            this.caste = diggers < Math.max(1, Math.floor(sim.ants.length * 0.34)) ? "digger" : "forager";
        }
        if (this.climbState) { this._stepClimbing(sim, stepScale); return; }

        const sp = sim.species;
        const tempSlow = sim.currentWx.tempF < 55 ? 0.68 : 1.0;
        const seasonSpeed = inDiapause ? 0.26 : tempSlow;
        const stepSpeed = sp.speed * (this.isNanitic ? 0.90 : 1.0) * seasonSpeed * (this.caste === "major" ? 1.06 : 1.0);

        this.moveProgress += stepSpeed * stepScale;
        this.legPhase += stepSpeed * 3.1 * stepScale;
        this.angle = lerpAngle(this.angle, this.targetAngle, Math.min(1, 0.25 * Math.max(0.25, stepScale)));

        let cellSteps = 0;
        while (this.moveProgress >= 1.0 && cellSteps < 3) {
            this.moveProgress -= 1.0; cellSteps++;
            this._advanceOneCell(sim);
            if (this.climbState || this.trophTimer > 0) break;
        }
    }

    _advanceOneCell(sim) {
        const world = sim.world, sp = sim.species, oldC = this.c, oldR = this.r;
        this.prevC = oldC; this.prevR = oldR;

        if (world.cells[world.idx(this.c, this.r)] !== 0) { this.r = world.getSurfaceYCol(this.c); this.prevC = this.c; this.prevR = this.r; return; }
        if (world.entranceSealed) { this._wanderUnderground(world); this._finalizeStep(oldC, oldR, world); return; }

        if (sim.isInDiapause()) {
            if (this.carrying === "pupa" && this.carriedBrood) { sim.broodItems.push(this.carriedBrood); this.carriedBrood = null; this.carrying = null; }
            const tc = world.deepCarved && sp.nestType === "arid_crater" ? world.deepCol : world.queenCol;
            const tr = world.deepCarved && sp.nestType === "arid_crater" ? world.deepRow : world.queenRow;
            if (Math.hypot(this.c - tc, this.r - tr) > 4) this._enterOrFollow(world, world.distToQueen, sp);
            else if (Math.random() < 0.22) this._wanderUnderground(world);
            this._finalizeStep(oldC, oldR, world); return;
        }

        if (world.water[world.idx(this.c, this.r)] > 0) {
            world.depositPheromone(this.c, this.r, "alarm", 0.45);
            this._enterOrFollow(world, world.distToQueen); this._finalizeStep(oldC, oldR, world); return;
        }

        if (this.carrying === "pupa" && this.carriedBrood) {
            if (world.pupaeCarved && world.distToPupae[world.idx(this.c, this.r)] < 65535) {
                this._moveAlongField(world, world.distToPupae);
                if (Math.hypot(this.c - world.pupaeCol, this.r - world.pupaeRow) <= 3) {
                    this.carriedBrood.zone = "dry"; sim.broodItems.push(this.carriedBrood); this.carriedBrood = null; this.carrying = null;
                }
            } else { sim.broodItems.push(this.carriedBrood); this.carriedBrood = null; this.carrying = null; }
            this._finalizeStep(oldC, oldR, world); return;
        }

        // Species-accurate combat defenses (Acrobat gaster mist, Camponotus formic acid spray, Solenopsis stinger!)
        if (this.r < world.surfaceRow && sim.raiders.length > 0) {
            for (let i = 0; i < sim.raiders.length; i++) {
                const rd = sim.raiders[i];
                const range = (sp.chemicalDefense || sp.formicSpray) ? 4 : 2;
                if (Math.abs(this.c - rd.c) <= range) {
                    this.alertTimer = 24;
                    if (sp.chemicalDefense || sp.hasStinger) this.gasterRaised = 24;
                    world.depositPheromone(this.c, this.r, "alarm", 0.5);
                    if (Math.random() < (sp.chemicalDefense ? 0.35 : 0.24)) {
                        rd.hp -= (this.caste === "major" ? 3.0 : 1.6);
                        if (sp.chemicalDefense) { rd.slowTimer = 18; sim.spawnChemicalMist(this.c, this.r, "#ebe15f"); sim.sound.playChemicalPuff(); }
                        else if (sp.formicSpray && this.caste === "major") { sim.spawnChemicalMist(this.c, this.r, "#dcebff"); sim.sound.playChemicalPuff(); }
                    }
                    break;
                }
            }
        }

        if (this.carrying === "waste") {
            if (this.r >= world.surfaceRow) this._moveAlongField(world, world.distToSurface);
            else if (Math.abs(this.c - world.refuseCol) <= 2) { this.carrying = null; sim.refusePileCount = Math.min(45, sim.refusePileCount + 1); }
            else this._tryStepSurface(world, Math.sign(world.refuseCol - this.c), sp);
            this._finalizeStep(oldC, oldR, world); return;
        }

        const isNight = sim.timeOfDay > 0.80 || sim.timeOfDay < 0.08;
        const isCold = sim.currentWx.tempF < 48 || sim.currentWx.isSnowing;
        const isRaining = sim.isRainingNow();
        const activeLadybug = sp.tendsAphids ? sim.ladybugs.find((b) => b.state === "feeding") : null;

        if (this.caste === "nurse") {
            if (this.crop < 0.35 && (sim.foodStored > 0 || sim.fungusSize > 4)) this.crop = 0.92;
            if (world.pupaeCarved && Math.hypot(this.c - world.queenCol, this.r - world.queenRow) <= 5) {
                const pIdx = sim.broodItems.findIndex((b) => b.stage === "pupa" && b.zone !== "dry");
                if (pIdx !== -1) { this.carriedBrood = sim.broodItems.splice(pIdx, 1)[0]; this.carrying = "pupa"; this._finalizeStep(oldC, oldR, world); return; }
            }
            if (this.crop >= 0.45 && this.trophCooldown <= 0 && Math.hypot(this.c - world.queenCol, this.r - world.queenRow) <= 4) {
                const larva = sim.broodItems.find((b) => b.stage === "larva");
                if (larva && Math.random() < 0.16) {
                    this.crop -= 0.18; this.trophTimer = 18; this.trophCooldown = 65;
                    larva.progress = Math.min(0.99, larva.progress + 0.08);
                    sim.spawnTrophallaxisFx(this.c * world.cellSize + 3, this.r * world.cellSize + 3); sim.stats.trophallaxis++;
                    return;
                }
            }
            if (sim.pendingWaste > 0 && Math.random() < 0.08) { sim.pendingWaste--; this.carrying = "waste"; }
            else if (Math.hypot(this.c - world.queenCol, this.r - world.queenRow) > 5) this._enterOrFollow(world, world.distToQueen, sp);
            else this._wanderUnderground(world);
            this._finalizeStep(oldC, oldR, world); return;
        }

        if (this.caste === "major") {
            if (sim.raiders.length > 0) {
                const target = sim.raiders[0];
                if (this.r >= world.surfaceRow) this._moveAlongField(world, world.distToSurface);
                else {
                    this._tryStepSurface(world, Math.sign(target.c - this.c), sp);
                    if (Math.abs(this.c - target.c) <= 2) { world.depositPheromone(this.c, this.r, "alarm", 0.55); target.hp -= 3.0; this.alertTimer = 20; if (Math.random() < 0.15) sim.sound.playClick(200); }
                }
            } else if (this.guardInside || isRaining || isCold || (isNight && sp.diurnalOnly)) {
                if (Math.hypot(this.c - world.queenCol, this.r - world.queenRow) > 6) this._enterOrFollow(world, world.distToQueen, sp);
                else this._wanderUnderground(world);
            } else {
                if (this.r >= world.surfaceRow) this._moveAlongField(world, world.distToSurface);
                else { if (Math.abs(this.c - world.nestCol) > 16 || Math.random() < 0.05) this.dirX *= -1; this._tryStepSurface(world, this.dirX, sp); }
            }
            this._finalizeStep(oldC, oldR, world); return;
        }

        if (this.caste === "digger") {
            if (this.carrying === "dirt") {
                world.depositPheromone(this.c, this.r, "trail", 0.14);
                if (this.r >= world.surfaceRow) this._moveAlongField(world, world.distToSurface);
                else {
                    const dist = Math.abs(this.c - world.nestCol);
                    if (dist >= 3 && (Math.random() < 0.28 || dist > 14)) { world.dropSpoilDirt(this.c); this.carrying = null; }
                    else this._tryStepSurface(world, this.dirX, sp);
                }
                this._finalizeStep(oldC, oldR, world); return;
            }
            if (this.r < world.surfaceRow + 4) { this._enterOrFollow(world, world.distToQueen, sp); this._finalizeStep(oldC, oldR, world); return; }
            if (world.digNudge && Math.random() < 0.65) { this.digDirC = Math.sign(world.digNudge.col - this.c); this.digDirR = Math.sign(world.digNudge.row - this.r); }
            else if (Math.random() < 0.18) {
                this.digDirC = Math.floor(Math.random() * 3) - 1;
                this.digDirR = sp.nestType === "wood_log" ? (Math.random() < 0.28 ? 1 : (Math.random() < 0.8 ? 0 : -1)) : (Math.random() < 0.58 ? 1 : (Math.random() < 0.65 ? 0 : -1));
            }
            if (this.digDirC === 0 && this.digDirR === 0) this.digDirR = 1;
            const nc = this.c + this.digDirC, nr = this.r + this.digDirR;
            if (world.isWalkable(nc, nr) && nr >= world.surfaceRow) { this.c = nc; this.r = nr; world.depositPheromone(this.c, this.r, "trail", 0.10); }
            else if (Math.random() < sp.digChance && world.digCell(nc, nr, sp.usesCarton)) {
                this.c = nc; this.r = nr; this.carrying = "dirt"; this.dirX = Math.random() < 0.5 ? -1 : 1; sim.stats.soilDug++; sim.sound.playDig();
            } else this._wanderUnderground(world);
            this._finalizeStep(oldC, oldR, world); return;
        }

        // FORAGER
        if (sp.monomorphic && sim.raiders.length > 0 && !this.carrying) {
            const target = sim.raiders[0];
            if (this.r >= world.surfaceRow) this._moveAlongField(world, world.distToSurface);
            else this._tryStepSurface(world, Math.sign(target.c - this.c), sp);
            this._finalizeStep(oldC, oldR, world); return;
        }

        if (this.carrying === "food") {
            world.depositPheromone(this.c, this.r, "food", 0.42);
            const useSide = world.granaryCarved && world.distToGranary[world.idx(this.c, this.r)] < 65535;
            this._enterOrFollow(world, useSide ? world.distToGranary : world.distToQueen, sp);
            const tc = useSide ? world.granaryCol : world.queenCol, tr = useSide ? world.granaryRow : world.queenRow;
            if (Math.hypot(this.c - tc, this.r - tr) <= 4) {
                this.carrying = null; this.hitchhiker = false; this.crop = 0.95; this.surfaceTimer = 0; this.restTimer = 16 + Math.floor(Math.random() * 16);
                sim.deliverFood();
                if (sim.pendingWaste > 0) { sim.pendingWaste--; this.carrying = "waste"; }
            }
        } else {
            const hasFoodOrAphids = sim.foods.length > 0 || (sp.tendsAphids && !isCold && sim.aphidHoneydew > 0);
            const nightShelter = isNight && !sp.nocturnalForager && (sp.diurnalOnly || Math.random() < 0.72);
            const shouldShelter = isRaining || isCold || nightShelter || this.restTimer > 0 || (!hasFoodOrAphids && !activeLadybug && this.surfaceTimer > 35);
            if (shouldShelter) {
                if (this.restTimer > 0) this.restTimer--;
                if (Math.hypot(this.c - world.queenCol, this.r - world.queenRow) > 6) this._enterOrFollow(world, world.distToQueen, sp);
                else { this._wanderUnderground(world); if (!isRaining && !isCold && !nightShelter && this.restTimer <= 0 && hasFoodOrAphids) this.surfaceTimer = 0; }
            } else if (this.r >= world.surfaceRow) {
                world.depositPheromone(this.c, this.r, "trail", 0.16);
                this._moveAlongField(world, world.distToSurface);
                if (this.r < world.surfaceRow) {
                    const ls = world.getFoodPheromone(this.c - 3, this.r) + world.getFoodPheromone(this.c - 6, this.r);
                    const rs = world.getFoodPheromone(this.c + 3, this.r) + world.getFoodPheromone(this.c + 6, this.r);
                    this.dirX = ls > rs + 0.08 ? -1 : (rs > ls + 0.08 ? 1 : (Math.random() < 0.5 ? -1 : 1));
                }
            } else {
                this.surfaceTimer++; world.depositPheromone(this.c, this.r, "trail", 0.18);
                if (sim.tryPickupFood(this.c, this.r)) {
                    this.carrying = "food"; this.crop = 0.95; this.surfaceTimer = 0;
                    // Real Atta cephalotes phorid-fly defense: hitchhiking Minim riding atop cut leaf!
                    this.hitchhiker = !!(sp.usesFungus && Math.random() < 0.55);
                    world.depositPheromone(this.c, this.r, "food", 0.6); this._finalizeStep(oldC, oldR, world); return;
                }
                if (sp.tendsAphids && !isCold && Math.abs(this.c - world.aphidPlantCol) <= 1 && (activeLadybug || sim.aphidHoneydew > 0)) {
                    this.climbState = "up"; this.climbBranch = activeLadybug ? activeLadybug.branch : Math.floor(Math.random() * 3); this.climbT = 0.02; return;
                }
                if (activeLadybug && sp.tendsAphids) { if (world.aphidPlantCol !== this.c) this.dirX = Math.sign(world.aphidPlantCol - this.c); }
                else if (sim.foods.length > 0 && Math.random() < 0.18) {
                    let nearest = sim.foods[0], bestD = Math.abs(nearest.c - this.c);
                    for (let i = 1; i < sim.foods.length; i++) { const d = Math.abs(sim.foods[i].c - this.c); if (d < bestD) { bestD = d; nearest = sim.foods[i]; } }
                    if (nearest.c !== this.c) this.dirX = Math.sign(nearest.c - this.c);
                } else if (sp.tendsAphids && !isCold && sim.aphidHoneydew > 0 && Math.random() < 0.18) {
                    if (world.aphidPlantCol !== this.c) this.dirX = Math.sign(world.aphidPlantCol - this.c);
                } else if (Math.random() < 0.03 || this.c <= 3 || this.c >= world.cols - 4) this.dirX *= -1;
                this._tryStepSurface(world, this.dirX, sp);
            }
        }
        this._finalizeStep(oldC, oldR, world);
    }

    _enterOrFollow(world, field, sp = null) {
        if (this.r < world.surfaceRow) {
            if ((this.c === world.nestCol || this.c === world.nestCol + 1) && world.isWalkable(this.c, world.surfaceRow)) { this.r = world.surfaceRow; return; }
            if (field[world.idx(this.c, this.r)] < 65535) this._moveAlongField(world, field);
            else this._tryStepSurface(world, Math.sign(world.nestCol - this.c), sp);
            return;
        }
        this._moveAlongField(world, field);
    }

    _finalizeStep(oldC, oldR, world) {
        const dc = this.c - oldC, dr = this.r - oldR;
        if (dc !== 0 || dr !== 0) {
            this.targetAngle = Math.atan2(dr, dc);
            if (this.c === this.lastC && this.r === this.lastR) this.stuckTicks += 2;
            else this.stuckTicks = Math.max(0, this.stuckTicks - 1);
            this.lastC = oldC; this.lastR = oldR;
        } else this.stuckTicks += 2;
        if (this.stuckTicks >= 12) {
            this.stuckTicks = 0; this.dirX *= -1;
            if (this.r < world.surfaceRow) this._tryStepSurface(world, world.nestCol > this.c ? 1 : -1, null);
            else if (!this._wanderUnderground(world, true) && this.caste === "digger") world.digCell(this.c, Math.max(world.surfaceRow + 2, this.r - 1));
        }
    }

    _tryStepSurface(world, stepC, sp) {
        if (stepC === 0) return;
        const nc = this.c + stepC;
        if (nc < 2 || nc > world.cols - 3) { this.dirX *= -1; return; }
        const sr = world.getSurfaceYCol(nc);
        if (Math.abs(sr - this.r) <= ((sp && sp.heartGaster) ? 6 : 4)) { this.c = nc; this.r = sr; } else this.dirX *= -1;
    }

    _wanderUnderground(world, ignoreBacktrack = false) {
        const dirs = [[-1,0],[1,0],[0,1],[0,-1],[-1,1],[1,1],[-1,-1],[1,-1]];
        const valid = [];
        for (let i = 0; i < dirs.length; i++) {
            const nc = this.c + dirs[i][0], nr = this.r + dirs[i][1];
            if (world.isWalkable(nc, nr) && nr >= world.surfaceRow && (ignoreBacktrack || !(nc === this.lastC && nr === this.lastR))) valid.push([nc, nr]);
        }
        if (valid.length === 0) {
            for (let i = 0; i < dirs.length; i++) {
                const nc = this.c + dirs[i][0], nr = this.r + dirs[i][1];
                if (world.isWalkable(nc, nr) && nr >= world.surfaceRow) valid.push([nc, nr]);
            }
        }
        if (valid.length > 0) { const p = valid[Math.floor(Math.random() * valid.length)]; this.c = p[0]; this.r = p[1]; return true; }
        return false;
    }

    _moveAlongField(world, field) {
        const currVal = field[world.idx(this.c, this.r)];
        if (currVal === 65535) {
            if (this.r < world.surfaceRow) this._tryStepSurface(world, Math.sign(world.nestCol - this.c), null);
            else this._wanderUnderground(world);
            return;
        }
        let bestC = this.c, bestR = this.r, bestVal = currVal;
        const dirs = [-1,0, 1,0, 0,-1, 0,1, -1,-1, 1,-1, -1,1, 1,1];
        const ties = [];
        for (let d = 0; d < 16; d += 2) {
            const nc = this.c + dirs[d], nr = this.r + dirs[d + 1];
            if (!world.inBounds(nc, nr)) continue;
            const val = field[world.idx(nc, nr)];
            if (val < bestVal) { bestVal = val; ties.length = 0; ties.push([nc, nr]); }
            else if (val === bestVal && val < currVal) ties.push([nc, nr]);
        }
        if (ties.length > 0) {
            const nonBack = ties.filter((p) => !(p[0] === this.lastC && p[1] === this.lastR));
            const pick = (nonBack.length > 0 ? nonBack : ties)[Math.floor(Math.random() * (nonBack.length > 0 ? nonBack.length : ties.length))];
            bestC = pick[0]; bestR = pick[1];
        }
        this.c = bestC; this.r = bestR;
    }
}
