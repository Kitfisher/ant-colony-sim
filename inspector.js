// File: /ant_colony_web/inspector.js | Version: 3.0.0
// Interactive Colony Cross-Section Inspector displaying subfamily, waist node count, mm body size,
// caste morphology, crop/reserves, task, soil-insulated chamber climate, and habitat weather.

class ColonyInspector {
    constructor(game) {
        this.game = game;
        this.selectedTarget = null;
    }

    inspectAt(worldX, worldY, col, row) {
        const g = this.game, w = g.world;
        const hitRadius = Math.max(11, 14 / g.cam.scale);

        if (g.queen) {
            const qp = g.queen.getRenderPos(w);
            if (Math.hypot(worldX - qp.x, worldY - qp.y) <= hitRadius + 3) {
                this.selectedTarget = { kind: "queen", ref: g.queen };
                this.renderCard(); g.sound.playClick(540); return;
            }
        }

        let bestAnt = null, bestD = hitRadius;
        for (let i = 0; i < g.ants.length; i++) {
            const p = g.ants[i].getRenderPos(w);
            const d = Math.hypot(worldX - p.x, worldY - p.y);
            if (d < bestD) { bestD = d; bestAnt = g.ants[i]; }
        }
        if (bestAnt) {
            this.selectedTarget = { kind: "ant", ref: bestAnt };
            this.renderCard(); g.sound.playClick(500); return;
        }

        for (let i = 0; i < g.alates.length; i++) {
            const al = g.alates[i];
            if (Math.hypot(worldX - al.x, worldY - al.y) <= hitRadius + 2) {
                this.selectedTarget = { kind: "alate", ref: al };
                this.renderCard(); g.sound.playClick(560); return;
            }
        }

        for (let i = 0; i < g.ladybugs.length; i++) {
            if (Math.hypot(worldX - g.ladybugs[i].x, worldY - g.ladybugs[i].y) <= hitRadius) {
                this.selectedTarget = { kind: "ladybug", ref: g.ladybugs[i] };
                this.renderCard(); g.sound.playClick(420); return;
            }
        }

        for (let i = 0; i < g.raiders.length; i++) {
            const r = g.raiders[i];
            if (Math.hypot(worldX - (r.c * w.cellSize + 3), worldY - (r.r * w.cellSize + 3)) <= hitRadius) {
                this.selectedTarget = { kind: "raider", ref: r };
                this.renderCard(); g.sound.playClick(300); return;
            }
        }

        const ch = w.getChamberAt(col, row);
        if (ch) {
            this.selectedTarget = { kind: "chamber", key: ch.key, ref: ch };
            this.renderCard(); g.sound.playClick(440); return;
        }

        if (row <= w.surfaceRow + 1) {
            this.selectedTarget = { kind: "weather" };
            this.renderCard(); g.sound.playClick(460); return;
        }

        this.clear();
    }

    selectWeather() {
        this.selectedTarget = { kind: "weather" };
        this.renderCard();
    }

    clear() {
        this.selectedTarget = null;
        document.getElementById("inspector-card").classList.remove("show");
    }

    _getAntSizeMm(sp, ant) {
        const s = sp.sizeMm || {};
        if (ant.isNanitic) return s.nanitic || s.worker || s.minor || "—";
        if (ant.caste === "replete") return s.replete || s.worker || "—";
        if (ant.caste === "major") return s.major || s.worker || "—";
        if (ant.morphClass === "minim") return s.minim || s.worker || "—";
        if (ant.morphClass === "media") return s.media || s.worker || "—";
        if (ant.morphClass === "minor") return s.minor || s.worker || "—";
        return s.worker || s.media || s.minor || "—";
    }

    renderCard() {
        const card = document.getElementById("inspector-card");
        const sel = this.selectedTarget;
        if (!sel) { card.classList.remove("show"); return; }

        const g = this.game, sp = g.species;
        const titleEl = document.getElementById("insp-title");
        const subEl = document.getElementById("insp-sub");
        const gridEl = document.getElementById("insp-grid");
        const barWrap = document.getElementById("insp-bar-wrap");
        const barEl = document.getElementById("insp-bar");
        const anatEl = document.getElementById("insp-anat");
        const noteEl = document.getElementById("insp-note");

        if (sel.kind === "queen") {
            const q = sel.ref;
            titleEl.textContent = `${sp.name} Queen (${sp.sizeMm.queen})`;
            subEl.textContent = `${sp.scientific} • ${sp.subfamily}`;
            gridEl.innerHTML =
                `<div class="insp-cell"><div class="v">${Math.round(q.reserves)}%</div><div class="l">Fat Reserves</div></div>` +
                `<div class="insp-cell"><div class="v">${sp.waistNodes}-node</div><div class="l">${q.hasWings ? "Winged" : "Dealate"} Waist</div></div>` +
                `<div class="insp-cell"><div class="v">${g.broodItems.length}</div><div class="l">Active Brood</div></div>`;
            barWrap.style.display = "block";
            barEl.style.width = `${Math.max(0, Math.min(100, q.reserves))}%`;
            anatEl.innerHTML = `<b>Anatomy:</b> ${sp.anatomySummary}`;
            noteEl.innerHTML = `<b>Status:</b> ${q.getPhaseLabel(g.isInDiapause())} &bull; Founding: <b>${sp.foundingMode}</b>`;
        } else if (sel.kind === "ant") {
            const a = sel.ref;
            if (!g.ants.includes(a)) { this.clear(); return; }
            const roleLabel = a.caste.charAt(0).toUpperCase() + a.caste.slice(1);
            const morphTag = a.morphClass ? ` (${a.morphClass.charAt(0).toUpperCase() + a.morphClass.slice(1)})` : "";
            const ageDays = (a.age / 4166).toFixed(2);
            titleEl.textContent = `${a.isNanitic ? "Nanitic " : ""}${roleLabel}${morphTag}`;
            subEl.textContent = `${sp.subfamily} • ${this._getAntSizeMm(sp, a)}`;
            gridEl.innerHTML =
                `<div class="insp-cell"><div class="v">${Math.round(a.crop * 100)}%</div><div class="l">Crop (Social)</div></div>` +
                `<div class="insp-cell"><div class="v">${sp.waistNodes}-node</div><div class="l">Age ~${ageDays}d</div></div>` +
                `<div class="insp-cell"><div class="v">${a.carrying || "None"}</div><div class="l">Carrying</div></div>`;
            barWrap.style.display = "block";
            barEl.style.width = `${Math.max(4, Math.min(100, a.crop * 100))}%`;
            anatEl.innerHTML = `<b>Defense:</b> ${sp.defenseType}`;
            noteEl.innerHTML = `<b>Task:</b> ${a.getTaskLabel(g)} &bull; Nest temp: <b>${g.world.getChamberClimate(a.r > g.world.surfaceRow + 10 ? "queen" : "upper", g.currentWx).tempF}°F</b>`;
        } else if (sel.kind === "chamber") {
            const ch = sel.ref;
            const clim = g.world.getChamberClimate(ch.key, g.currentWx);
            const occ = g.ants.filter((a) => Math.hypot(a.c - ch.col, a.r - ch.row) <= ch.rx + 1).length + (ch.key === "queen" ? 1 : 0);
            let contents = "";
            if (ch.key === "queen") {
                const e = g.broodItems.filter((b) => b.stage === "egg").length;
                const l = g.broodItems.filter((b) => b.stage === "larva").length;
                const p = g.broodItems.filter((b) => b.stage === "pupa" && b.zone !== "dry").length;
                contents = `${e}E / ${l}L / ${p}P`;
            } else if (ch.key === "upper") {
                contents = `${g.broodItems.filter((b) => b.zone === "dry").length} ${sp.spinsCocoons ? "Cocoons" : "Pupae"}`;
            } else if (ch.key === "side") {
                if (sp.usesRepletes) contents = `${g.ants.filter((a) => a.caste === "replete").length} Repletes`;
                else if (sp.usesFungus) contents = `Fungus ${Math.round(g.fungusSize)}`;
                else contents = `${g.foodStored} ${sp.foodLabel}`;
            } else contents = sp.usesRepletes ? "Water Pool" : (g.isInDiapause() ? "Diapause" : "Shelter");
            titleEl.textContent = sp.chamberNames[ch.key];
            subEl.textContent = sp.habitat.city;
            gridEl.innerHTML =
                `<div class="insp-cell"><div class="v">${clim.tempF}°F</div><div class="l">Soil Temp</div></div>` +
                `<div class="insp-cell"><div class="v">${clim.humidity}%</div><div class="l">Humidity</div></div>` +
                `<div class="insp-cell"><div class="v">${contents}</div><div class="l">${occ} Ants Inside</div></div>`;
            barWrap.style.display = "none";
            anatEl.innerHTML = `<b>Architecture:</b> ${sp.nestType.replace("_", " ")} (${sp.subfamily})`;
            noteEl.textContent = sp.chamberNotes[ch.key];
        } else if (sel.kind === "alate") {
            const al = sel.ref;
            if (!g.alates.includes(al)) { this.clear(); return; }
            titleEl.textContent = al.isPrincess ? "Winged Princess (Gyne)" : `Winged Male Drone (${sp.sizeMm.male || "—"})`;
            subEl.textContent = `${sp.scientific} • Nuptial Flight`;
            gridEl.innerHTML =
                `<div class="insp-cell"><div class="v">${al.phase}</div><div class="l">Flight Phase</div></div>` +
                `<div class="insp-cell"><div class="v">${g.currentWx.tempF}°F</div><div class="l">Air Temp</div></div>` +
                `<div class="insp-cell"><div class="v">${g.currentWx.windMph} mph</div><div class="l">Wind</div></div>`;
            barWrap.style.display = "none";
            anatEl.innerHTML = `<b>Wings:</b> Translucent veined fore &amp; hind wings`;
            noteEl.textContent = "Dispersing aloft during warm calm humidity to mate and found a new colony.";
        } else if (sel.kind === "ladybug") {
            const b = sel.ref;
            if (!g.ladybugs.includes(b)) { this.clear(); return; }
            titleEl.textContent = "Spotted Ladybug"; subEl.textContent = "Aphid Predator";
            gridEl.innerHTML = `<div class="insp-cell"><div class="v">${Math.max(0, Math.round(b.hp))}</div><div class="l">HP</div></div><div class="insp-cell"><div class="v">${b.state}</div><div class="l">Behavior</div></div><div class="insp-cell"><div class="v">Limb ${b.branch + 1}</div><div class="l">Target</div></div>`;
            barWrap.style.display = "none"; anatEl.textContent = "";
            noteEl.textContent = "Acrobat ants climb the shrub and spray alkaloid mist to drive it off.";
        } else if (sel.kind === "raider") {
            const r = sel.ref;
            if (!g.raiders.includes(r)) { this.clear(); return; }
            titleEl.textContent = "Rival Raider Ant"; subEl.textContent = "Intruder";
            gridEl.innerHTML = `<div class="insp-cell"><div class="v">${Math.max(0, Math.round(r.hp))}</div><div class="l">HP</div></div><div class="insp-cell"><div class="v">${r.slowTimer > 0 ? "Slowed" : "Normal"}</div><div class="l">Status</div></div><div class="insp-cell"><div class="v">Col ${r.c}</div><div class="l">Position</div></div>`;
            barWrap.style.display = "none"; anatEl.textContent = "";
            noteEl.textContent = "Defeated raiders drop bonus protein for the colony.";
        } else if (sel.kind === "weather") {
            const wx = g.currentWx, ok = g.wxService.isFlightReady(sp, wx);
            titleEl.textContent = wx.city;
            subEl.textContent = `${wx.region} (${wx.source})`;
            gridEl.innerHTML =
                `<div class="insp-cell"><div class="v">${wx.tempF}°F</div><div class="l">${wx.condition}</div></div>` +
                `<div class="insp-cell"><div class="v">${wx.humidity}%</div><div class="l">Humidity</div></div>` +
                `<div class="insp-cell"><div class="v">${wx.windMph} mph</div><div class="l">Wind</div></div>`;
            barWrap.style.display = "none";
            anatEl.innerHTML = `<b>Season:</b> ${g.currentSeason.name} &bull; <b>Diapause:</b> ${g.isInDiapause() ? "Active" : "No"}`;
            noteEl.innerHTML = `<b>Flight Window:</b> ${ok ? "IDEAL NOW!" : `Needs ${sp.habitat.flightMinTempF}°F+, ${sp.habitat.flightMinRH}%+ RH, ≤${sp.habitat.flightMaxWindMph} mph wind`}`;
        }
        card.classList.add("show");
    }

    drawHighlight(ctx, w, cs) {
        const sel = this.selectedTarget;
        if (!sel || sel.kind === "weather") return;
        const g = this.game, pulse = 1 + Math.sin(g.simTime * 0.22) * 0.14;
        ctx.save(); ctx.strokeStyle = "#f5cc47"; ctx.lineWidth = Math.max(1.1, 1.8 / g.cam.scale);
        if (sel.kind === "chamber") {
            const ch = sel.ref; ctx.beginPath(); ctx.ellipse(ch.col * cs, ch.row * cs, ch.rx * cs * pulse, ch.ry * cs * pulse, 0, 0, Math.PI * 2); ctx.stroke();
        } else if (sel.kind === "queen" && g.queen) {
            const p = g.queen.getRenderPos(w); ctx.beginPath(); ctx.arc(p.x, p.y, 12 * pulse, 0, Math.PI * 2); ctx.stroke();
        } else if (sel.kind === "ant" && g.ants.includes(sel.ref)) {
            const p = sel.ref.getRenderPos(w); ctx.beginPath(); ctx.arc(p.x, p.y, 9 * pulse, 0, Math.PI * 2); ctx.stroke();
        } else if (sel.kind === "alate" && g.alates.includes(sel.ref)) {
            ctx.beginPath(); ctx.arc(sel.ref.x, sel.ref.y, 9 * pulse, 0, Math.PI * 2); ctx.stroke();
        } else if (sel.kind === "ladybug" && g.ladybugs.includes(sel.ref)) {
            ctx.beginPath(); ctx.arc(sel.ref.x, sel.ref.y, 8 * pulse, 0, Math.PI * 2); ctx.stroke();
        } else if (sel.kind === "raider" && g.raiders.includes(sel.ref)) {
            ctx.beginPath(); ctx.arc(sel.ref.c * cs + 3, sel.ref.r * cs + 3, 8 * pulse, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
    }
}
