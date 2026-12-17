// File: /ant_colony_web/renderer.js | Version: 3.6.0
// Dual-Perspective Macro Ant & Ecology Renderer:
//  - True Side-Profile (Lateral) renderer for horizontal walking on surface & tunnel floors:
//    6 articulated floor-planting legs (far/near depth shading, elevated bent knees, alternating tripod lift),
//    species thorax profiles (Formicinae convex arch, Myrmicinae stepped + propodeal spines, Atta 3 dorsal spines),
//    upright 1-node scale vs. 2-node petiole/postpetiole (dorsal attachment on Crematogaster),
//    ceiling-hanging gravity-weighted Honeypot Repletes, Pogonomyrmex hanging psammophore chin beard,
//    Queen/Male 3 ocelli, and Solenopsis 2-segment antennal club!
//  - Macro Dorsal Top-Down renderer for vertical shaft climbing, branch climbing & flying alates.
//  - Authentic brood (pearlescent eggs, segmented C-shaped larvae w/ gut shadow, cocoons/naked pupae),
//    Food/Protein prey/Water drop sprites, and necrophoresis corpses.

const SHRUB_BRANCHES = [
    [{ x: 0, y: 0 }, { x: 0, y: -13 }, { x: -12, y: -22 }],
    [{ x: 0, y: 0 }, { x: 0, y: -16 }, { x: 12, y: -25 }],
    [{ x: 0, y: 0 }, { x: 0, y: -18 }, { x: 0, y: -32 }]
];

function evalBranchPos(baseX, baseY, branchIdx, t) {
    const pts = SHRUB_BRANCHES[branchIdx % SHRUB_BRANCHES.length];
    const clamped = Math.max(0, Math.min(1, t));
    let p0, p1, localT;
    if (clamped < 0.5) {
        p0 = pts[0]; p1 = pts[1]; localT = clamped * 2;
    } else {
        p0 = pts[1]; p1 = pts[2]; localT = (clamped - 0.5) * 2;
    }
    return {
        x: baseX + p0.x + (p1.x - p0.x) * localT,
        y: baseY + p0.y + (p1.y - p0.y) * localT,
        angle: Math.atan2(p1.y - p0.y, p1.x - p0.x)
    };
}

function drawTaperedSegment(ctx, x1, y1, x2, y2, wStart, wMid, wEnd, fillCol, hiCol) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) return;
    const nx = -dy / len, ny = dx / len;
    const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;

    ctx.fillStyle = fillCol;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * wStart, y1 + ny * wStart);
    ctx.quadraticCurveTo(mx + nx * wMid, my + ny * wMid, x2 + nx * wEnd, y2 + ny * wEnd);
    ctx.lineTo(x2 - nx * wEnd, y2 - ny * wEnd);
    ctx.quadraticCurveTo(mx - nx * wMid, my - ny * wMid, x1 - nx * wStart, y1 - ny * wStart);
    ctx.closePath();
    ctx.fill();

    if (hiCol) {
        ctx.strokeStyle = hiCol;
        ctx.lineWidth = Math.max(0.18, wMid * 0.42);
        ctx.beginPath();
        ctx.moveTo(x1 + (x2 - x1) * 0.18, y1 + (y2 - y1) * 0.18);
        ctx.lineTo(x1 + (x2 - x1) * 0.82, y1 + (y2 - y1) * 0.82);
        ctx.stroke();
    }
}

const AntRenderer = {
    drawAnt(ctx, px, py, angle, legPhase, sp, caste, scaleFactor, opts = {}) {
        if (caste === "replete") {
            this.drawHangingReplete(ctx, px, py, sp, scaleFactor, opts);
            return;
        }
        // Automatically use true Side-Profile (lateral) view when walking horizontally on surface or tunnel floors,
        // and Dorsal Top-Down view when climbing vertically up/down shafts, shrub branches, or flying aloft!
        const useSide = !opts.forceDorsal && !opts.hasWings && Math.abs(Math.sin(angle)) < 0.48;
        if (useSide) {
            this.drawAntSide(ctx, px, py, angle, legPhase, sp, caste, scaleFactor, opts);
        } else {
            this.drawAntDorsal(ctx, px, py, angle, legPhase, sp, caste, scaleFactor, opts);
        }
    },

    /**
     * Draws a realistic ceiling-hanging Honeypot Replete (Myrmecocystus) clinging to the chamber roof
     * with front/mid legs while its translucent golden honey sphere hangs downward under gravity.
     */
    drawHangingReplete(ctx, px, py, sp, s, opts = {}) {
        const cropLevel = typeof opts.cropLevel === "number" ? opts.cropLevel : 0.75;
        const simTime = opts.simTime || 0;
        const seedPhase = opts.seedPhase || 0;
        const sway = Math.sin(simTime * 0.065 + seedPhase) * 0.055;

        ctx.save();
        ctx.translate(px, py - 2.2 * s);
        ctx.rotate(sway);
        ctx.lineCap = "round";

        // 4 legs gripping upward onto the clay dome ceiling
        const gripLegs = [
            [-0.4, 0.2, -1.5, -1.1, -2.2, -2.0],
            [ 0.4, 0.2,  1.5, -1.1,  2.2, -2.0],
            [-0.3, 0.8, -1.7,  0.1, -2.5, -1.2],
            [ 0.3, 0.8,  1.7,  0.1,  2.5, -1.2]
        ];
        for (const lg of gripLegs) {
            drawTaperedSegment(ctx, lg[0]*s, lg[1]*s, lg[2]*s, lg[3]*s, 0.22*s, 0.28*s, 0.16*s, sp.legColor, null);
            ctx.strokeStyle = sp.tarsiColor;
            ctx.lineWidth = Math.max(0.24, 0.22 * s);
            ctx.beginPath();
            ctx.moveTo(lg[2]*s, lg[3]*s);
            ctx.lineTo(lg[4]*s, lg[5]*s);
            ctx.stroke();
        }

        // Small hanging head + thorax + 1-node petiole at top
        ctx.fillStyle = sp.headColor;
        ctx.beginPath();
        ctx.ellipse(0, -0.55 * s, 0.72 * s, 0.82 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#080606";
        ctx.beginPath();
        ctx.arc(-0.46 * s, -0.65 * s, 0.24 * s, 0, Math.PI * 2);
        ctx.arc( 0.46 * s, -0.65 * s, 0.24 * s, 0, Math.PI * 2);
        ctx.fill();
        // Delicate downward-angled antennae on hanging Replete
        ctx.strokeStyle = sp.legColor; ctx.lineWidth = Math.max(0.20, 0.22 * s);
        for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(side * 0.22 * s, -1.15 * s);
            ctx.lineTo(side * 0.78 * s, -1.68 * s);
            ctx.quadraticCurveTo(side * 1.12 * s, -1.55 * s, side * 1.32 * s, -1.12 * s);
            ctx.stroke();
        }

        ctx.fillStyle = sp.thoraxColor;
        ctx.beginPath();
        ctx.ellipse(0, 0.65 * s, 0.56 * s, 0.92 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, 1.72 * s, 0.32 * s, 0.26 * s, 0, 0, Math.PI * 2);
        ctx.fill();

        // Translucent swollen golden honey orb hanging beneath the petiole
        const orbR = (2.45 + cropLevel * 2.45) * s;
        const orbY = 1.95 * s + orbR * 0.92;
        const gGrad = ctx.createRadialGradient(-orbR * 0.32, orbY - orbR * 0.32, orbR * 0.12, 0, orbY, orbR);
        gGrad.addColorStop(0, "#fffbd4");
        gGrad.addColorStop(0.32, "#facc43");
        gGrad.addColorStop(0.75, "#d47f15");
        gGrad.addColorStop(1, "#783b07");
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.arc(0, orbY, orbR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(110, 56, 10, 0.55)";
        ctx.lineWidth = Math.max(0.28, 0.32 * s);
        ctx.stroke();

        // 4 horizontal stretched dark-amber chitin tergite plates spaced down the distended membrane
        ctx.fillStyle = "rgba(92, 46, 10, 0.62)";
        const bands = [
            { y: -0.56, rx: 0.44, ry: 0.11 },
            { y: -0.16, rx: 0.62, ry: 0.13 },
            { y:  0.26, rx: 0.54, ry: 0.12 },
            { y:  0.64, rx: 0.32, ry: 0.09 }
        ];
        for (const b of bands) {
            ctx.beginPath();
            ctx.ellipse(0, orbY + b.y * orbR, b.rx * orbR, b.ry * orbR, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        // Wet glass specular highlight
        ctx.fillStyle = "rgba(255, 255, 248, 0.76)";
        ctx.beginPath();
        ctx.ellipse(-orbR * 0.34, orbY - orbR * 0.34, orbR * 0.24, orbR * 0.13, -0.58, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    },

    /**
     * TRUE SIDE-PROFILE (LATERAL) ANT RENDERER:
     * Ants walk upright on their 6 bent-knee legs along surface grass, logs, and horizontal tunnel floors!
     */
    drawAntSide(ctx, px, py, angle, legPhase, sp, caste, scaleFactor, opts = {}) {
        const gasterRaised = !!opts.gasterRaised;
        const cropLevel = typeof opts.cropLevel === "number" ? opts.cropLevel : 0.5;
        const simTime = opts.simTime || 0;
        const isMoving = opts.isMoving !== false;
        const seedPhase = opts.seedPhase || 0;
        const carrying = opts.carrying || null;
        const hitchhiker = !!opts.hitchhiker;

        const isMajor = caste === "major";
        const isMedia = caste === "media";
        const isMinim = caste === "minim";
        const isQueen = caste === "queen";
        const isRaider = caste === "raider";

        const m = sp.morph;
        const s = scaleFactor;
        const facing = Math.cos(angle) < 0 ? -1 : 1;
        const slopeTilt = Math.asin(Math.max(-0.48, Math.min(0.48, Math.sin(angle)))) * facing * 0.65;

        const headCol   = isRaider ? "#7a2ed6" : (isQueen ? sp.queenColor : (isMajor ? sp.soldierColor : sp.headColor));
        const headShade = isRaider ? "#42147d" : sp.headShade;
        const thoraxCol = isRaider ? "#6824bd" : (isQueen ? sp.queenColor : (isMajor ? sp.soldierColor : sp.thoraxColor));
        const gasterCol = isRaider ? "#320c61" : sp.gasterColor;
        const legCol    = isRaider ? "#3b146b" : sp.legColor;
        const tarsiCol  = isRaider ? "#7747b0" : sp.tarsiColor;
        const gloss     = isRaider ? 0.45 : sp.gloss;
        const rimCol    = "rgba(8, 4, 2, 0.56)";
        const legHiCol  = gloss > 0.45 ? "rgba(255, 238, 215, 0.22)" : "rgba(255, 225, 195, 0.12)";

        const thLen = (m.thoraxLen || 1.40) * (isQueen ? 1.24 : 1.0) * s;
        const thH   = (m.thoraxW   || 0.86) * (isQueen ? 1.38 : 1.02) * s;
        const gLen  = (m.gasterLen || 2.30) * (isQueen ? 1.38 : 1.0) * s;
        const gH    = (m.gasterW   || 1.36) * (isQueen ? 1.30 : 0.96) * s;
        const lf    = (m.legFront  || 1.0) * s;
        const lm    = (m.legMid    || 1.1) * s;
        const lr    = (m.legRear   || 1.4) * s;
        const lw    = (m.legWidth  || 0.56) * s;
        const legHeight = (sp.usesRepletes ? 2.45 : (sp.attaSpines ? 2.18 : 1.88)) * s;
        const floorY = legHeight;
        const bob = isMoving ? Math.abs(Math.sin(legPhase)) * -0.14 * s : 0;

        ctx.save();
        ctx.translate(px, py - 0.55 * s);
        ctx.scale(facing, 1);
        ctx.rotate(slopeTilt);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // 0. Grounded contact shadow along the floor directly beneath feet & body
        ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
        ctx.beginPath();
        ctx.ellipse(-0.3 * s, floorY + 0.18 * s, (thLen + gLen * 0.65 + m.headRx * s) * 0.92, 0.46 * s, 0, 0, Math.PI * 2);
        ctx.fill();

        // Helper to draw 3 articulated side-profile legs (far side shaded darker behind body, near side in front)
        const drawSideLegSet = (isNear) => {
            const col = isNear ? legCol : headShade;
            const tarCol = isNear ? tarsiCol : legCol;
            const hi = isNear ? legHiCol : null;
            const yShift = isNear ? 0.08 * s : -0.18 * s;
            const legSpecs = [
                // Front leg: coxa under front thorax -> knee forward-up -> ankle forward-down -> foot forward
                { tripod: 1,  cx:  0.65 * thLen, cy: 0.34 * thH, kx:  1.42 * lf, ky: -0.22 * s, ax:  2.28 * lf, ay: floorY - 0.28 * s, fx:  2.88 * lf, stride: 0.62 * lf, w: lw * 0.46 },
                // Mid leg: coxa under mid thorax -> high knee slightly back -> ankle down -> foot planted
                { tripod: -1, cx:  0.02 * thLen, cy: 0.40 * thH, kx: -0.24 * lm, ky: -0.45 * s, ax:  0.34 * lm, ay: floorY - 0.26 * s, fx:  0.86 * lm, stride: 0.66 * lm, w: lw * 0.48 },
                // Rear leg (longest!): coxa under rear thorax -> high rear knee beside waist -> long tibia down-back -> trailing foot
                { tripod: 1,  cx: -0.62 * thLen, cy: 0.34 * thH, kx: -1.68 * lr, ky: -0.62 * s, ax: -2.62 * lr, ay: floorY - 0.24 * s, fx: -3.28 * lr, stride: 0.72 * lr, w: lw * 0.52 }
            ];

            ctx.save();
            if (!isNear) ctx.globalAlpha = 0.72;
            for (let i = 0; i < 3; i++) {
                const L = legSpecs[i];
                const ph = legPhase + (isNear ? 0 : Math.PI);
                const swing = isMoving ? Math.sin(ph) * L.tripod : 0;
                const lift  = isMoving ? Math.max(0, Math.cos(ph) * L.tripod) * 0.48 * s : 0;

                const cx = L.cx;
                const cy = L.cy + bob + yShift;
                const kx = L.kx + swing * L.stride * 0.36;
                const ky = L.ky + bob - lift * 0.45 + yShift;
                const ax = L.ax + swing * L.stride * 0.85;
                const ay = Math.min(floorY - 0.12 * s, L.ay - lift) + yShift * 0.3;
                const fx = L.fx + swing * L.stride;
                const fy = floorY - lift * 0.85 + yShift * 0.2;

                // Coxa nub
                ctx.fillStyle = headShade;
                ctx.beginPath();
                ctx.arc(cx, cy, Math.max(0.24, L.w * 0.75), 0, Math.PI * 2);
                ctx.fill();

                // Tapered muscular femur rising to knee
                drawTaperedSegment(ctx, cx, cy, kx, ky, L.w * 0.55, L.w * 0.98, L.w * 0.45, col, hi);

                // Dark knee joint
                ctx.fillStyle = headShade;
                ctx.beginPath();
                ctx.arc(kx, ky, Math.max(0.20, L.w * 0.44), 0, Math.PI * 2);
                ctx.fill();

                // Slender tibia descending to floor
                drawTaperedSegment(ctx, kx, ky, ax, ay, L.w * 0.56, L.w * 0.46, L.w * 0.34, col, null);

                // Curved tarsus planted along the ground line
                ctx.strokeStyle = tarCol;
                ctx.lineWidth = Math.max(0.22, L.w * 0.42);
                ctx.beginPath();
                ctx.moveTo(ax, ay);
                ctx.quadraticCurveTo((ax + fx) * 0.5, fy + 0.06 * s, fx, fy);
                ctx.stroke();
            }
            ctx.restore();
        };

        // 1. Draw FAR-side 3 legs behind body
        drawSideLegSet(false);

        ctx.save();
        ctx.translate(0, bob);

        // 2. SIDE-PROFILE WAIST PEDUNCLE & UPRIGHT NODES
        const waistStartX = -thLen * 0.92;
        const gasterAttachX = (sp.waistNodes === 2 || isRaider) ? (waistStartX - 1.18 * s) : (waistStartX - 0.74 * s);
        const waistY = 0.08 * thH;

        ctx.strokeStyle = headShade;
        ctx.lineWidth = Math.max(0.32, 0.34 * s);
        ctx.beginPath();
        ctx.moveTo(waistStartX + 0.16 * s, waistY);
        ctx.lineTo(gasterAttachX - 0.10 * s, waistY);
        ctx.stroke();

        ctx.fillStyle = thoraxCol;
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = Math.max(0.22, 0.24 * s);
        if (sp.waistNodes === 2 || isRaider) {
            // Upright triangular petiole node + rounded postpetiole node
            const p1x = waistStartX - 0.36 * s;
            ctx.beginPath();
            ctx.moveTo(p1x - 0.30 * s, waistY + 0.14 * s);
            ctx.quadraticCurveTo(p1x + 0.02 * s, waistY - 0.68 * s, p1x + 0.30 * s, waistY + 0.14 * s);
            ctx.closePath();
            ctx.fill(); ctx.stroke();

            const p2x = waistStartX - 0.88 * s;
            const p2y = sp.dorsalGasterAttach ? (waistY - 0.24 * s) : (waistY - 0.10 * s);
            ctx.beginPath();
            ctx.ellipse(p2x, p2y, 0.34 * s, 0.30 * s, -0.15, 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();
        } else {
            // Formicinae single upright leaning flattened petiolar scale!
            const p1x = waistStartX - 0.36 * s;
            ctx.beginPath();
            ctx.ellipse(p1x, waistY - 0.28 * s, 0.22 * s, 0.54 * s, 0.22, 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();
        }

        // 3. SIDE-PROFILE MESOSOMA (THORAX): Arched vs. Stepped vs. Spiny vs. Queen Dome
        const thGrad = ctx.createLinearGradient(0, -thH * 1.1, 0, thH * 0.7);
        thGrad.addColorStop(0, gloss > 0.45 ? "#ffffff2e" : "#ffffff12");
        thGrad.addColorStop(0.32, thoraxCol);
        thGrad.addColorStop(1, headShade);
        ctx.fillStyle = thGrad;
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = Math.max(0.24, 0.26 * s);

        ctx.beginPath();
        if (isQueen) {
            // High vaulted Queen flight-muscle scutum dome!
            ctx.moveTo(thLen * 0.96, 0.16 * thH);
            ctx.bezierCurveTo(thLen * 0.92, -thH * 0.96, thLen * 0.24, -thH * 1.24, -thLen * 0.26, -thH * 0.92);
            ctx.bezierCurveTo(-thLen * 0.72, -thH * 0.64, -thLen * 0.96, -thH * 0.24, -thLen * 0.96, 0.12 * thH);
            ctx.bezierCurveTo(-thLen * 0.56, 0.56 * thH, thLen * 0.52, 0.56 * thH, thLen * 0.96, 0.16 * thH);
        } else if (sp.thoraxProfile === "arched") {
            // Smooth continuous Formicinae dorsal arch (Camponotus & Myrmecocystus)
            ctx.moveTo(thLen * 0.96, 0.12 * thH);
            ctx.bezierCurveTo(thLen * 0.86, -thH * 0.86, thLen * 0.14, -thH * 1.04, -thLen * 0.42, -thH * 0.64);
            ctx.bezierCurveTo(-thLen * 0.78, -thH * 0.38, -thLen * 0.96, -thH * 0.12, -thLen * 0.96, 0.16 * thH);
            ctx.bezierCurveTo(-thLen * 0.48, 0.50 * thH, thLen * 0.48, 0.50 * thH, thLen * 0.96, 0.12 * thH);
        } else {
            // Stepped Myrmicinae profile (rounded pronotal shoulder -> metanotal groove dip -> propodeal slope)
            ctx.moveTo(thLen * 0.96, 0.12 * thH);
            ctx.bezierCurveTo(thLen * 0.86, -thH * 0.92, thLen * 0.34, -thH * 0.96, thLen * 0.04, -thH * 0.46);
            ctx.bezierCurveTo(-thLen * 0.14, -thH * 0.28, -thLen * 0.30, -thH * 0.68, -thLen * 0.62, -thH * 0.58);
            ctx.bezierCurveTo(-thLen * 0.84, -thH * 0.48, -thLen * 0.96, -thH * 0.12, -thLen * 0.96, 0.16 * thH);
            ctx.bezierCurveTo(-thLen * 0.48, 0.50 * thH, thLen * 0.48, 0.50 * thH, thLen * 0.96, 0.12 * thH);
        }
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // Lateral pleuron suture + dorsal highlight
        ctx.strokeStyle = "rgba(0, 0, 0, 0.34)";
        ctx.lineWidth = Math.max(0.22, 0.24 * s);
        ctx.beginPath();
        ctx.moveTo(thLen * 0.22, -thH * 0.68);
        ctx.quadraticCurveTo(thLen * 0.12, 0, thLen * 0.26, thH * 0.42);
        ctx.stroke();

        if (gloss > 0.30) {
            ctx.fillStyle = sp.gasterSheen;
            ctx.beginPath();
            ctx.ellipse(thLen * 0.36, -thH * 0.52, thLen * 0.30, thH * 0.16, -0.14, 0, Math.PI * 2);
            ctx.fill();
        }

        // Species-accurate side-profile dorsal spines!
        if (!isRaider && sp.attaSpines && !isMinim) {
            ctx.fillStyle = headShade;
            const profSpines = [
                { x:  thLen * 0.50, y: -thH * 0.72, tx:  thLen * 0.28, ty: -thH * 1.62 },
                { x:  thLen * 0.02, y: -thH * 0.52, tx: -thLen * 0.18, ty: -thH * 1.24 },
                { x: -thLen * 0.56, y: -thH * 0.52, tx: -thLen * 0.96, ty: -thH * 1.28 }
            ];
            for (const spn of profSpines) {
                ctx.beginPath();
                ctx.moveTo(spn.x + 0.18 * s, spn.y + 0.08 * s);
                ctx.lineTo(spn.tx, spn.ty);
                ctx.lineTo(spn.x - 0.20 * s, spn.y + 0.12 * s);
                ctx.closePath();
                ctx.fill();
            }
        } else if (!isRaider && sp.propodealSpines && !isQueen) {
            ctx.fillStyle = headShade;
            ctx.beginPath();
            ctx.moveTo(-thLen * 0.56, -thH * 0.46);
            ctx.lineTo(-thLen * 1.12, -thH * 0.96);
            ctx.lineTo(-thLen * 0.78, -thH * 0.22);
            ctx.closePath();
            ctx.fill();
        }

        // 4. SIDE-PROFILE GASTER (Arched back, sloped belly, pointed tip, overlapping tergites!)
        if (!isRaider && sp.heartGaster) {
            // Crematogaster: flat-topped obsidian shield gaster, attaches dorsally & flexes straight overhead when alarmed!
            ctx.save();
            const wag = isMoving ? Math.sin(simTime * 0.24 + seedPhase) * 0.08 : 0;
            ctx.translate(gasterAttachX + (gasterRaised ? 0.14 * s : 0), waistY - 0.18 * s);
            ctx.rotate(gasterRaised ? (1.36 + wag) : (-0.08 + wag * 0.4));
            const len = gLen * 1.44;
            const gh = gH * 0.96;
            const gGrad = ctx.createLinearGradient(0, -gh, 0, gh);
            gGrad.addColorStop(0, "#3b2f2c");
            gGrad.addColorStop(0.30, gasterCol);
            gGrad.addColorStop(1, "#050404");
            ctx.fillStyle = gGrad;
            ctx.strokeStyle = "rgba(0,0,0,0.65)";
            ctx.lineWidth = Math.max(0.24, 0.26 * s);
            // Flat dorsal deck + deep rounded ventral belly tapering to sharp rear tip
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(-len * 0.48, -gh * 0.22, -len, -gh * 0.05);
            ctx.bezierCurveTo(-len * 0.78, gh * 1.04, -len * 0.18, gh * 1.10, 0, 0);
            ctx.closePath();
            ctx.fill(); ctx.stroke();

            ctx.strokeStyle = "rgba(255, 232, 200, 0.18)";
            ctx.lineWidth = Math.max(0.22, 0.26 * s);
            for (const f of [0.36, 0.60, 0.80]) {
                ctx.beginPath();
                ctx.moveTo(-len * f, -gh * 0.14);
                ctx.quadraticCurveTo(-len * (f - 0.06), gh * 0.36, -len * (f + 0.02), gh * (0.82 - f * 0.55));
                ctx.stroke();
            }
            ctx.fillStyle = sp.gasterSheen;
            ctx.beginPath();
            ctx.ellipse(-len * 0.36, gh * 0.16, len * 0.24, gh * 0.14, 0.04, 0, Math.PI * 2);
            ctx.fill();

            if (gasterRaised) {
                ctx.fillStyle = "rgba(247, 238, 125, 0.90)";
                ctx.beginPath();
                ctx.arc(-len - 0.12 * s, -gh * 0.05, 0.46 * s, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
                ctx.beginPath();
                ctx.arc(-len - 0.24 * s, -gh * 0.16, 0.15 * s, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        } else {
            ctx.save();
            ctx.translate(gasterAttachX, waistY);
            ctx.rotate(isQueen ? 0.04 : 0.14); // natural subtle downward tilt of gaster
            const len = gLen * 1.46;
            const gGrad = ctx.createLinearGradient(0, -gH, 0, gH);
            if (!isRaider && sp.usesRepletes) {
                gGrad.addColorStop(0, cropLevel > 0.65 ? "#ffe37a" : "#e3ab4f");
                gGrad.addColorStop(0.45, gasterCol);
                gGrad.addColorStop(1, headShade);
            } else {
                gGrad.addColorStop(0, gloss > 0.45 ? "#ffffff2a" : "#ffffff12");
                gGrad.addColorStop(0.32, gasterCol);
                gGrad.addColorStop(1, "#090605");
            }
            ctx.fillStyle = gGrad;
            ctx.strokeStyle = rimCol;
            ctx.lineWidth = Math.max(0.24, 0.26 * s);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(-len * 0.12, -gH * 1.06, -len * 0.64, -gH * 1.04, -len, 0.06 * gH);
            ctx.bezierCurveTo(-len * 0.68, gH * 0.94, -len * 0.14, gH * 0.92, 0, 0);
            ctx.closePath();
            ctx.fill(); ctx.stroke();

            // Solenopsis invicta copper-amber anterior tergite T1 patch
            if (!isRaider && sp.gasterSpotColor) {
                ctx.save();
                ctx.clip();
                ctx.fillStyle = sp.gasterSpotColor;
                ctx.beginPath();
                ctx.ellipse(-len * 0.26, -gH * 0.08, len * 0.30, gH * 0.88, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // Curved overlapping vertical tergite segments + Camponotus golden hair bands
            for (const f of [0.34, 0.54, 0.72, 0.86]) {
                const sx = -len * f;
                const segTop = -gH * Math.sin(Math.pow(f, 0.72) * Math.PI) * 0.90;
                const segBot =  gH * Math.sin(Math.pow(f, 0.76) * Math.PI) * 0.82;
                ctx.strokeStyle = "rgba(0, 0, 0, 0.42)";
                ctx.lineWidth = Math.max(0.26, 0.32 * s);
                ctx.beginPath();
                ctx.moveTo(sx, segTop);
                ctx.quadraticCurveTo(sx + len * 0.07, 0, sx, segBot);
                ctx.stroke();
                if (!isRaider && sp.goldenSetae) {
                    ctx.strokeStyle = "rgba(232, 215, 158, 0.68)";
                    ctx.lineWidth = Math.max(0.30, 0.44 * s);
                    ctx.beginPath();
                    ctx.moveTo(sx - 0.13 * s, segTop * 0.88);
                    ctx.quadraticCurveTo(sx + len * 0.06 - 0.13 * s, 0, sx - 0.13 * s, segBot * 0.84);
                    ctx.stroke();
                }
            }

            // Dorsal chitin specular reflection
            ctx.fillStyle = sp.gasterSheen;
            ctx.beginPath();
            ctx.ellipse(-len * 0.38, -gH * 0.46, len * 0.24, gH * 0.15, -0.06, 0, Math.PI * 2);
            ctx.fill();

            // Sleek tapered chitinous stinger tip on Fire Ant & Harvester in combat/alarm
            if (!isRaider && sp.hasStinger && (gasterRaised || opts.alert)) {
                ctx.fillStyle = "#e8d49c";
                ctx.beginPath();
                ctx.moveTo(-len + 0.16 * s, 0.06 * gH - 0.16 * s);
                ctx.lineTo(-len - 0.72 * s, 0.11 * gH);
                ctx.lineTo(-len + 0.16 * s, 0.06 * gH + 0.16 * s);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }

        // 5. SIDE-PROFILE HYPOGNATHOUS HEAD (angled ~22° downward like real ants!)
        const headRx = (m.headRx || 1.30) * (isMajor ? 1.32 : (isMedia ? 1.08 : (isMinim ? 0.86 : (isQueen ? 1.06 : 1.0)))) * s;
        const headRy = (m.headRy || 1.15) * (isMajor ? 1.38 : (isMedia ? 1.08 : (isMinim ? 0.86 : (isQueen ? 1.05 : 1.0)))) * 0.88 * s;
        const hx = thLen * 0.96 + headRx * 0.88;
        const hy = 0.06 * thH;

        // Narrow neck stem
        ctx.strokeStyle = headShade;
        ctx.lineWidth = Math.max(0.36, 0.40 * s);
        ctx.beginPath();
        ctx.moveTo(thLen * 0.86, 0.10 * thH);
        ctx.lineTo(hx - headRx * 0.45, hy);
        ctx.stroke();

        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(0.36); // Natural hypognathous downward head angle

        const hdGrad = ctx.createRadialGradient(0.10 * headRx, -0.35 * headRy, 0.10 * s, 0, 0, headRx * 1.15);
        hdGrad.addColorStop(0, gloss > 0.42 ? "#ffffff24" : "#ffffff10");
        hdGrad.addColorStop(0.38, headCol);
        hdGrad.addColorStop(1, headShade);
        ctx.fillStyle = hdGrad;
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = Math.max(0.24, 0.26 * s);

        ctx.beginPath();
        ctx.ellipse(0, 0, headRx, headRy, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();

        // Pogonomyrmex curved amber psammophore basket (fine forward-swept setae beneath chin)
        if (!isRaider && sp.hasBeard) {
            ctx.strokeStyle = "rgba(196, 140, 74, 0.76)";
            ctx.lineWidth = Math.max(0.16, 0.19 * s);
            for (const bx of [-0.30, -0.10, 0.10, 0.28, 0.44]) {
                ctx.beginPath();
                ctx.moveTo(bx * headRx, headRy * 0.80);
                ctx.quadraticCurveTo((bx + 0.18) * headRx, headRy * 1.32, (bx + 0.44) * headRx, headRy * 1.12);
                ctx.stroke();
            }
        }

        // Atta occipital corner spine on Major head
        if (!isRaider && sp.attaSpines && isMajor) {
            ctx.fillStyle = headShade;
            ctx.beginPath();
            ctx.moveTo(-headRx * 0.58, -headRy * 0.72);
            ctx.lineTo(-headRx * 1.05, -headRy * 1.18);
            ctx.lineTo(-headRx * 0.30, -headRy * 0.88);
            ctx.closePath();
            ctx.fill();
        }

        // Queen 3 Ocelli (tiny glossy dark-amber simple light-sensing beads on vertex)
        if (isQueen && !isRaider) {
            for (const ox of [-0.36, -0.22, -0.08]) {
                ctx.fillStyle = "rgba(148, 108, 52, 0.86)";
                ctx.beginPath();
                ctx.arc(ox * headRx, -headRy * 0.76, Math.max(0.10, 0.11 * s), 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "rgba(255, 245, 220, 0.65)";
                ctx.beginPath();
                ctx.arc(ox * headRx + 0.03 * s, -headRy * 0.79, Math.max(0.04, 0.04 * s), 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Side-profile oval compound eye with specular corneal gleam
        const eyeRx = (m.eyeRx || 0.36) * (isQueen ? 1.24 : 1.05) * s;
        const eyeRy = (m.eyeRy || 0.22) * (isQueen ? 1.24 : 1.12) * s;
        ctx.fillStyle = "#080606";
        ctx.beginPath();
        ctx.ellipse(0.14 * headRx, -0.18 * headRy, eyeRx, eyeRy, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = sp.bigNightEyes || isQueen ? "rgba(255, 255, 255, 0.64)" : "rgba(255, 255, 255, 0.36)";
        ctx.beginPath();
        ctx.ellipse(0.22 * headRx, -0.26 * headRy, eyeRx * 0.32, eyeRy * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();

        // Solid downward-curved mandible jaw
        const mandLen = (isMajor ? 1.25 : (sp.attaSpines ? 1.10 : 0.78)) * s;
        ctx.fillStyle = isMajor ? "#1a0b06" : "#26120a";
        ctx.strokeStyle = "rgba(0,0,0,0.55)";
        ctx.lineWidth = Math.max(0.18, 0.20 * s);
        ctx.beginPath();
        ctx.moveTo(headRx * 0.72, headRy * 0.10);
        ctx.quadraticCurveTo(headRx + mandLen * 0.68, headRy * 0.22, headRx + mandLen * 0.85, headRy * 0.68);
        ctx.lineTo(headRx * 0.56, headRy * 0.62);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // Dainty geniculate (elbowed) antennae in side profile (near + far pair)
        const antScale = isMajor ? s * 0.72 : (isQueen ? s * 0.78 : s);
        const aL = (m.antLen || 0.85) * antScale;
        const twitch = isMoving ? Math.sin(simTime * 0.26 + seedPhase) * 0.16 : Math.sin(simTime * 0.08 + seedPhase) * 0.04;
        for (const isNearAnt of [false, true]) {
            const yOff = isNearAnt ? 0.06 * headRy : -0.20 * headRy;
            const elbowX = headRx * 0.72 + 0.68 * aL;
            const elbowY = yOff - (isNearAnt ? 0.52 : 0.68) * aL;
            const tipX = elbowX + (0.86 + twitch * (isNearAnt ? 0.35 : -0.25)) * aL;
            const tipY = elbowY + (0.48 + twitch * (isNearAnt ? 0.22 : -0.18)) * aL;
            ctx.strokeStyle = isNearAnt ? legCol : headShade;
            ctx.lineWidth = Math.max(0.22, 0.28 * antScale);
            ctx.beginPath();
            ctx.moveTo(headRx * 0.58, yOff);
            ctx.lineTo(elbowX, elbowY);
            ctx.stroke();

            ctx.strokeStyle = isNearAnt ? tarsiCol : legCol;
            ctx.lineWidth = Math.max(0.18, 0.21 * antScale);
            ctx.beginPath();
            ctx.moveTo(elbowX, elbowY);
            ctx.quadraticCurveTo(elbowX + 0.45 * aL, elbowY + 0.12 * aL, tipX, tipY);
            ctx.stroke();

            // Solenopsis invicta diagnostic 2-segment thickened antennal club at tip!
            if (!isRaider && sp.antClub) {
                ctx.fillStyle = isNearAnt ? tarsiCol : legCol;
                ctx.beginPath();
                ctx.ellipse(tipX, tipY, 0.24 * antScale, 0.13 * antScale, 0.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // 6. Side-Profile Cargo gripped cleanly in mandibles!
        if (carrying) {
            const cx = headRx + mandLen * 0.85;
            const cy = headRy * 0.32;
            this._drawCargoSprite(ctx, cx, cy, s, sp, carrying, hitchhiker, true);
        }

        ctx.restore(); // end head

        ctx.restore(); // end bob

        // 7. Draw NEAR-side 3 legs in front of body!
        drawSideLegSet(true);

        ctx.restore();
    },

    /**
     * MACRO DORSAL TOP-DOWN ANT RENDERER (for vertical shaft climbing, branch climbing & flying alates)
     */
    drawAntDorsal(ctx, px, py, angle, legPhase, sp, caste, scaleFactor, opts = {}) {
        const gasterRaised = !!opts.gasterRaised;
        const hasWings = !!opts.hasWings;
        const cropLevel = typeof opts.cropLevel === "number" ? opts.cropLevel : 0.5;
        const simTime = opts.simTime || 0;
        const isMoving = opts.isMoving !== false;
        const seedPhase = opts.seedPhase || 0;
        const carrying = opts.carrying || null;
        const hitchhiker = !!opts.hitchhiker;

        const isMajor = caste === "major";
        const isMedia = caste === "media";
        const isMinim = caste === "minim";
        const isQueen = caste === "queen";
        const isRaider = caste === "raider";

        const m = sp.morph;
        const s = scaleFactor;

        const headCol   = isRaider ? "#7a2ed6" : (isQueen ? sp.queenColor : (isMajor ? sp.soldierColor : sp.headColor));
        const headShade = isRaider ? "#42147d" : sp.headShade;
        const thoraxCol = isRaider ? "#6824bd" : (isQueen ? sp.queenColor : (isMajor ? sp.soldierColor : sp.thoraxColor));
        const gasterCol = isRaider ? "#320c61" : sp.gasterColor;
        const legCol    = isRaider ? "#3b146b" : sp.legColor;
        const tarsiCol  = isRaider ? "#7747b0" : sp.tarsiColor;
        const gloss     = isRaider ? 0.45 : sp.gloss;
        const rimCol    = "rgba(8, 4, 2, 0.52)";
        const legHiCol  = gloss > 0.45 ? "rgba(255, 238, 215, 0.22)" : "rgba(255, 225, 195, 0.12)";

        const thLen = (m.thoraxLen || 1.40) * (isQueen ? 1.24 : 1.0) * s;
        const thW   = (m.thoraxW   || 0.86) * (isQueen ? 1.32 : 1.0) * s;
        const gLen  = (m.gasterLen || 2.30) * (isQueen ? 1.38 : 1.0) * s;
        const gW    = (m.gasterW   || 1.36) * (isQueen ? 1.34 : 1.0) * s;

        ctx.save();
        ctx.translate(px, py);

        // Ground shadow
        ctx.save();
        ctx.translate(0.35 * s, 1.15 * s);
        ctx.rotate(angle);
        ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
        ctx.beginPath();
        ctx.ellipse(-0.6 * s, 0, (thLen + gLen * 0.72 + m.headRx) * 0.95, gW * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.rotate(angle);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // 1. Articulated 3-pair bent-knee legs
        const lf = (m.legFront  || 1.0) * s;
        const lm = (m.legMid    || 1.1) * s;
        const lr = (m.legRear   || 1.4) * s;
        const ls = (m.legSpread || 1.05) * s;
        const lw = (m.legWidth  || 0.56) * s;
        const stride = isMoving ? 1.0 : 0;

        const legDefs = [
            { tripod: 1,  coxaX:  0.66 * thLen, coxaY: 0.24 * thW, kneeX:  1.42 * lf, kneeY: 1.56 * ls, ankX:  2.88 * lf, ankY: 1.66 * ls, footX:  3.68 * lf, footY: 2.12 * ls, strideKnee: 0.24 * lf, strideFoot: 0.62 * lf, femW: lw * 0.50, tibW: lw * 0.28, tarW: lw * 0.16 },
            { tripod: -1, coxaX:  0.02 * thLen, coxaY: 0.28 * thW, kneeX: -0.18 * lm, kneeY: 1.88 * ls, ankX: -1.46 * lm, ankY: 2.42 * ls, footX: -2.28 * lm, footY: 2.86 * ls, strideKnee: 0.26 * lm, strideFoot: 0.66 * lm, femW: lw * 0.52, tibW: lw * 0.29, tarW: lw * 0.16 },
            { tripod: 1,  coxaX: -0.64 * thLen, coxaY: 0.24 * thW, kneeX: -1.52 * lr, kneeY: 1.86 * ls, ankX: -3.36 * lr, ankY: 2.02 * ls, footX: -4.48 * lr, footY: 2.52 * ls, strideKnee: 0.28 * lr, strideFoot: 0.70 * lr, femW: lw * 0.56, tibW: lw * 0.30, tarW: lw * 0.17 }
        ];

        for (let i = 0; i < 3; i++) {
            const L = legDefs[i];
            const phaseSin = Math.sin(legPhase) * stride * L.tripod;
            const phaseLift = Math.cos(legPhase) * stride * L.tripod;
            for (const side of [-1, 1]) {
                const sw = side === -1 ? phaseSin : -phaseSin;
                const fl = side === -1 ? phaseLift : -phaseLift;
                const cx = L.coxaX, cy = side * L.coxaY;
                const kx = L.kneeX + sw * L.strideKnee, ky = side * (L.kneeY + fl * 0.08 * ls);
                const ax = L.ankX + sw * L.strideFoot * 0.78, ay = side * (L.ankY + fl * 0.10 * ls);
                const fx = L.footX + sw * L.strideFoot, fy = side * (L.footY + fl * 0.06 * ls);

                ctx.fillStyle = headShade;
                ctx.beginPath(); ctx.arc(cx, cy, Math.max(0.28, L.femW * 0.78), 0, Math.PI * 2); ctx.fill();
                drawTaperedSegment(ctx, cx, cy, kx, ky, L.femW * 0.55, L.femW * 1.05, L.femW * 0.48, legCol, legHiCol);
                ctx.fillStyle = headShade;
                ctx.beginPath(); ctx.arc(kx, ky, Math.max(0.22, L.femW * 0.48), 0, Math.PI * 2); ctx.fill();
                drawTaperedSegment(ctx, kx, ky, ax, ay, L.tibW * 0.95, L.tibW * 0.78, L.tibW * 0.55, legCol, null);

                const midTx = (ax + fx) * 0.5 + (i === 0 ? 0.14 * s : -0.10 * s);
                const midTy = (ay + fy) * 0.5 + side * 0.12 * s;
                ctx.strokeStyle = tarsiCol;
                ctx.lineWidth = Math.max(0.26, L.tarW * 1.35);
                ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(midTx, midTy, fx, fy); ctx.stroke();
            }
        }

        // 2. Translucent veined wings (Alates)
        if (hasWings) {
            const wFlap = Math.sin(legPhase * 2.2) * 0.28;
            for (const side of [-1, 1]) {
                ctx.save();
                ctx.translate(0.15 * thLen, side * 0.48 * thW);
                ctx.rotate(side * (0.26 + wFlap * 0.18));
                ctx.fillStyle = "rgba(232, 244, 255, 0.42)";
                ctx.strokeStyle = "rgba(168, 195, 224, 0.78)";
                ctx.lineWidth = 0.42;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.bezierCurveTo(-1.2 * s, side * 1.65 * s, -4.4 * s, side * 1.75 * s, -6.2 * s, side * 0.65 * s);
                ctx.bezierCurveTo(-4.8 * s, side * -0.35 * s, -1.5 * s, side * -0.25 * s, 0, 0);
                ctx.fill(); ctx.stroke();
                ctx.strokeStyle = "rgba(135, 160, 190, 0.62)";
                ctx.lineWidth = 0.32;
                ctx.beginPath();
                ctx.moveTo(-0.2 * s, side * 0.15 * s);
                ctx.quadraticCurveTo(-2.8 * s, side * 1.05 * s, -5.6 * s, side * 0.65 * s);
                ctx.stroke();
                ctx.restore();
            }
        }

        // 3. Waist peduncle & 1-node vs. 2-node waist
        const waistStartX = -thLen * 0.92;
        const gasterAttachX = (sp.waistNodes === 2 || isRaider) ? (waistStartX - 1.24 * s) : (waistStartX - 0.78 * s);
        ctx.strokeStyle = headShade; ctx.lineWidth = Math.max(0.34, 0.36 * s);
        ctx.beginPath(); ctx.moveTo(waistStartX + 0.15 * s, 0); ctx.lineTo(gasterAttachX - 0.10 * s, 0); ctx.stroke();

        ctx.fillStyle = thoraxCol; ctx.strokeStyle = rimCol; ctx.lineWidth = Math.max(0.24, 0.24 * s);
        if (sp.waistNodes === 2 || isRaider) {
            ctx.beginPath(); ctx.ellipse(waistStartX - 0.36 * s, 0, 0.34 * s, 0.30 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.ellipse(waistStartX - 0.92 * s, 0, 0.35 * s, (sp.heartGaster ? 0.42 : 0.37) * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else {
            ctx.beginPath(); ctx.ellipse(waistStartX - 0.38 * s, 0, 0.28 * s, 0.46 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }

        // 4. Hourglass Mesosoma
        const thGrad = ctx.createRadialGradient(0.30 * thLen, -0.35 * thW, 0.12 * s, 0, 0, thLen * 1.15);
        thGrad.addColorStop(0, gloss > 0.45 ? "#ffffff33" : "#ffffff16");
        thGrad.addColorStop(0.32, thoraxCol);
        thGrad.addColorStop(1, headShade);
        ctx.fillStyle = thGrad; ctx.strokeStyle = rimCol; ctx.lineWidth = Math.max(0.26, 0.28 * s);

        if (isQueen) {
            ctx.beginPath();
            ctx.moveTo(thLen * 0.98, 0);
            ctx.bezierCurveTo(thLen * 0.92, -thW * 0.92, thLen * 0.35, -thW * 1.04, -thLen * 0.10, -thW * 0.90);
            ctx.bezierCurveTo(-thLen * 0.55, -thW * 0.78, -thLen * 0.88, -thW * 0.48, -thLen * 0.98, 0);
            ctx.bezierCurveTo(-thLen * 0.88,  thW * 0.48, -thLen * 0.55,  thW * 0.78, -thLen * 0.10,  thW * 0.90);
            ctx.bezierCurveTo(thLen * 0.35,  thW * 1.04, thLen * 0.92,  thW * 0.92,  thLen * 0.98, 0);
            ctx.closePath(); ctx.fill(); ctx.stroke();
        } else {
            const proW = thW * 1.04, mesoW = thW * 0.58, propW = thW * 0.74;
            ctx.beginPath();
            ctx.moveTo(thLen * 0.98, 0);
            ctx.bezierCurveTo(thLen * 0.94, -proW * 0.86, thLen * 0.62, -proW, thLen * 0.32, -proW * 0.82);
            ctx.bezierCurveTo(thLen * 0.14, -mesoW * 1.02, -thLen * 0.05, -mesoW, -thLen * 0.26, -propW * 0.96);
            ctx.bezierCurveTo(-thLen * 0.58, -propW, -thLen * 0.88, -propW * 0.58, -thLen * 0.98, 0);
            ctx.bezierCurveTo(-thLen * 0.88,  propW * 0.58, -thLen * 0.58,  propW, -thLen * 0.26,  propW * 0.96);
            ctx.bezierCurveTo(-thLen * 0.05,  mesoW, thLen * 0.14,  mesoW * 1.02, thLen * 0.32,  proW * 0.82);
            ctx.bezierCurveTo(thLen * 0.62,  proW, thLen * 0.94,  proW * 0.86,  thLen * 0.98, 0);
            ctx.closePath(); ctx.fill(); ctx.stroke();

            ctx.strokeStyle = "rgba(0, 0, 0, 0.36)"; ctx.lineWidth = Math.max(0.24, 0.26 * s);
            ctx.beginPath();
            ctx.moveTo(thLen * 0.26, -proW * 0.72); ctx.quadraticCurveTo(thLen * 0.42, 0, thLen * 0.26, proW * 0.72);
            ctx.moveTo(-thLen * 0.24, -mesoW * 0.92); ctx.quadraticCurveTo(-thLen * 0.14, 0, -thLen * 0.24, mesoW * 0.92);
            ctx.stroke();
        }

        if (!isRaider && sp.attaSpines && !isMinim) {
            ctx.fillStyle = headShade;
            for (const spn of [{ x: thLen*0.55, yBase: thW*0.58, len: 0.95*s, back: 0.42*s }, { x: thLen*0.02, yBase: thW*0.44, len: 0.78*s, back: 0.38*s }, { x: -thLen*0.56, yBase: thW*0.48, len: 0.88*s, back: 0.52*s }]) {
                for (const side of [-1, 1]) {
                    ctx.beginPath(); ctx.moveTo(spn.x + 0.18*s, side*spn.yBase*0.72); ctx.lineTo(spn.x - spn.back, side*(spn.yBase + spn.len)); ctx.lineTo(spn.x - 0.26*s, side*spn.yBase*0.72); ctx.closePath(); ctx.fill();
                }
            }
        } else if (!isRaider && sp.propodealSpines && !isQueen) {
            ctx.fillStyle = headShade;
            for (const side of [-1, 1]) {
                ctx.beginPath(); ctx.moveTo(-thLen*0.58, side*thW*0.38); ctx.lineTo(-thLen*1.06, side*thW*0.96); ctx.lineTo(-thLen*0.82, side*thW*0.22); ctx.closePath(); ctx.fill();
            }
        }

        // 5. Gaster
        if (!isRaider && sp.heartGaster) {
            ctx.save();
            const wag = isMoving ? Math.sin(simTime * 0.24 + seedPhase) * 0.12 : 0;
            if (gasterRaised) { ctx.translate(0.15 * thLen, -1.45 * s); ctx.rotate(-0.42 + wag); }
            else { ctx.translate(gasterAttachX, 0); ctx.rotate(wag * 0.4); }
            const dir = gasterRaised ? 1 : -1, len = gLen * 1.48, wid = gW * 1.06;
            ctx.fillStyle = gasterCol; ctx.strokeStyle = "rgba(0,0,0,0.6)"; ctx.lineWidth = Math.max(0.24, 0.26 * s);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(dir*len*0.02, -wid*1.06, dir*len*0.36, -wid*1.12, dir*len*0.68, -wid*0.46);
            ctx.quadraticCurveTo(dir*len*0.88, -wid*0.14, dir*len, 0);
            ctx.quadraticCurveTo(dir*len*0.88,  wid*0.14, dir*len*0.68,  wid*0.46);
            ctx.bezierCurveTo(dir*len*0.36,  wid*1.12, dir*len*0.02,  wid*1.06, 0, 0);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = sp.gasterSheen;
            ctx.beginPath(); ctx.ellipse(dir*len*0.34, -wid*0.34, len*0.22, wid*0.16, dir*-0.18, 0, Math.PI*2); ctx.fill();
            if (gasterRaised) { ctx.fillStyle = "#f7f388"; ctx.beginPath(); ctx.arc(dir*len, 0, 0.86*s, 0, Math.PI*2); ctx.fill(); }
            ctx.restore();
        } else {
            const gStart = gasterAttachX, gTip = gStart - gLen * 1.48, gMid = gStart - gLen * 0.56;
            const gGrad = ctx.createRadialGradient(gMid + gLen*0.16, -gW*0.36, 0.15*s, gMid, 0, gLen*0.98);
            gGrad.addColorStop(0, (!isRaider && sp.usesRepletes) ? "#ffe37a" : (gloss > 0.45 ? "#ffffff2c" : "#ffffff12"));
            gGrad.addColorStop(0.35, gasterCol);
            gGrad.addColorStop(1, "#090605");
            ctx.fillStyle = gGrad; ctx.strokeStyle = rimCol; ctx.lineWidth = Math.max(0.26, 0.28 * s);
            ctx.beginPath();
            ctx.moveTo(gStart, 0);
            ctx.bezierCurveTo(gStart-gLen*0.10, -gW*0.96, gStart-gLen*0.58, -gW*1.08, gStart-gLen*1.06, -gW*0.64);
            ctx.quadraticCurveTo(gStart-gLen*1.32, -gW*0.32, gTip, 0);
            ctx.quadraticCurveTo(gStart-gLen*1.32,  gW*0.32, gStart-gLen*1.06,  gW*0.64);
            ctx.bezierCurveTo(gStart-gLen*0.58,  gW*1.08, gStart-gLen*0.10,  gW*0.96, gStart, 0);
            ctx.closePath(); ctx.fill(); ctx.stroke();

            if (!isRaider && sp.gasterSpotColor) {
                ctx.save(); ctx.clip(); ctx.fillStyle = sp.gasterSpotColor;
                ctx.beginPath(); ctx.ellipse(gStart - gLen*0.38, 0, gLen*0.42, gW*0.86, 0, 0, Math.PI*2); ctx.fill(); ctx.restore();
            }
            for (const f of [0.46, 0.72, 0.96, 1.18]) {
                const sx = gStart - gLen * f, segH = gW * Math.sin(Math.pow(f / 1.48, 0.72) * Math.PI) * 0.96;
                if (segH < 0.25 * s) continue;
                ctx.strokeStyle = "rgba(0, 0, 0, 0.42)"; ctx.lineWidth = Math.max(0.28, 0.34 * s);
                ctx.beginPath(); ctx.moveTo(sx, -segH); ctx.quadraticCurveTo(sx + gLen*0.10, 0, sx, segH); ctx.stroke();
                if (!isRaider && sp.goldenSetae) {
                    ctx.strokeStyle = "rgba(232, 215, 158, 0.64)"; ctx.lineWidth = Math.max(0.32, 0.48 * s);
                    ctx.beginPath(); ctx.moveTo(sx - 0.14*s, -segH*0.90); ctx.quadraticCurveTo(sx + gLen*0.08 - 0.14*s, 0, sx - 0.14*s, segH*0.90); ctx.stroke();
                }
            }
            ctx.fillStyle = sp.gasterSheen;
            ctx.beginPath(); ctx.ellipse(gStart - gLen*0.48, -gW*0.42, gLen*0.32, gW*0.16, 0.06, 0, Math.PI*2); ctx.fill();
            if (!isRaider && sp.hasStinger && (gasterRaised || opts.alert)) {
                ctx.strokeStyle = "#f5e8be"; ctx.lineWidth = Math.max(0.32, 0.45 * s);
                ctx.beginPath(); ctx.moveTo(gTip + 0.12*s, 0); ctx.lineTo(gTip - 1.15*s, 0); ctx.stroke();
            }
        }

        // 6. Neck + Head
        const neckX = thLen * 1.00;
        ctx.strokeStyle = headShade; ctx.lineWidth = Math.max(0.38, 0.42 * s);
        ctx.beginPath(); ctx.moveTo(thLen * 0.88, 0); ctx.lineTo(neckX + 0.45 * s, 0); ctx.stroke();

        let headRx = (m.headRx || 1.30) * s, headRy = (m.headRy || 1.20) * s;
        if (isMajor) { headRx *= 1.34; headRy *= 1.48; }
        else if (isMedia) { headRx *= 1.08; headRy *= 1.12; }
        else if (isMinim) { headRx *= 0.86; headRy *= 0.86; }
        else if (isQueen) { headRx *= 1.06; headRy *= 1.08; }

        const hx = neckX + headRx * 0.92, backX = hx - headRx, frontX = hx + headRx;
        const hdGrad = ctx.createRadialGradient(hx + 0.15*headRx, -0.34*headRy, 0.12*s, hx, 0, headRx*1.22);
        hdGrad.addColorStop(0, gloss > 0.42 ? "#ffffff26" : "#ffffff10");
        hdGrad.addColorStop(0.36, headCol); hdGrad.addColorStop(1, headShade);
        ctx.fillStyle = hdGrad; ctx.strokeStyle = rimCol; ctx.lineWidth = Math.max(0.26, 0.28 * s);

        const shape = (isMajor && !isRaider && m.bilobedMajorHead) ? "bilobed_major" : (m.headShape || "cordate");
        ctx.beginPath();
        if (shape === "bilobed_major" || (shape === "bilobed" && !isMinim)) {
            const notch = shape === "bilobed_major" ? 0.36*headRx : 0.22*headRx;
            ctx.moveTo(backX+notch, 0);
            ctx.bezierCurveTo(backX-0.10*headRx, -headRy*0.52, backX+0.08*headRx, -headRy*1.06, hx+0.06*headRx, -headRy*0.94);
            ctx.bezierCurveTo(hx+0.62*headRx, -headRy*0.82, frontX, -headRy*0.56, frontX, -headRy*0.28);
            ctx.quadraticCurveTo(frontX+0.10*headRx, 0, frontX, headRy*0.28);
            ctx.bezierCurveTo(frontX, headRy*0.56, hx+0.62*headRx, headRy*0.82, hx+0.06*headRx, headRy*0.94);
            ctx.bezierCurveTo(backX+0.08*headRx, headRy*1.06, backX-0.10*headRx, headRy*0.52, backX+notch, 0);
        } else if (shape === "boxy") {
            ctx.moveTo(backX+0.08*headRx, 0);
            ctx.bezierCurveTo(backX, -headRy*0.86, backX+0.14*headRx, -headRy*1.02, hx+0.28*headRx, -headRy*0.96);
            ctx.bezierCurveTo(frontX-0.10*headRx, -headRy*0.90, frontX, -headRy*0.62, frontX, -headRy*0.30);
            ctx.quadraticCurveTo(frontX+0.08*headRx, 0, frontX, headRy*0.30);
            ctx.bezierCurveTo(frontX, headRy*0.62, frontX-0.10*headRx, headRy*0.90, hx+0.28*headRx, headRy*0.96);
            ctx.bezierCurveTo(backX+0.14*headRx, headRy*1.02, backX, headRy*0.86, backX+0.08*headRx, 0);
        } else if (shape === "slender") {
            ctx.moveTo(backX, 0);
            ctx.bezierCurveTo(backX+0.04*headRx, -headRy*0.92, hx+0.15*headRx, -headRy*1.02, frontX, -headRy*0.44);
            ctx.quadraticCurveTo(frontX+0.12*headRx, 0, frontX, headRy*0.44);
            ctx.bezierCurveTo(hx+0.15*headRx, headRy*1.02, backX+0.04*headRx, headRy*0.92, backX, 0);
        } else {
            ctx.moveTo(backX+0.10*headRx, 0);
            ctx.bezierCurveTo(backX, -headRy*0.72, backX+0.16*headRx, -headRy*1.04, hx+0.18*headRx, -headRy*0.92);
            ctx.bezierCurveTo(hx+0.68*headRx, -headRy*0.78, frontX, -headRy*0.54, frontX, -headRy*0.28);
            ctx.quadraticCurveTo(frontX+0.10*headRx, 0, frontX, headRy*0.28);
            ctx.bezierCurveTo(frontX, headRy*0.54, hx+0.68*headRx, headRy*0.78, hx+0.18*headRx, headRy*0.92);
            ctx.bezierCurveTo(backX+0.16*headRx, headRy*1.04, backX, headRy*0.72, backX+0.10*headRx, 0);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();

        // Queen/Alate 3 triangular glossy dark-amber Ocelli on dorsal vertex
        if ((isQueen || hasWings) && !isRaider) {
            ctx.fillStyle = "rgba(155, 114, 58, 0.86)";
            ctx.beginPath();
            ctx.arc(hx - 0.14*headRx, -0.20*headRy, 0.11*s, 0, Math.PI*2);
            ctx.arc(hx - 0.14*headRx,  0.20*headRy, 0.11*s, 0, Math.PI*2);
            ctx.arc(hx + 0.06*headRx,  0,           0.11*s, 0, Math.PI*2);
            ctx.fill();
        }

        if (!isRaider && sp.hasBeard) {
            ctx.strokeStyle = "rgba(240, 202, 134, 0.60)"; ctx.lineWidth = Math.max(0.18, 0.22*s);
            for (const side of [-1, 1]) {
                for (const bx of [-0.08, 0.20, 0.46]) {
                    ctx.beginPath(); ctx.moveTo(hx+bx*headRx, side*0.88*headRy);
                    ctx.quadraticCurveTo(hx+(bx+0.16)*headRx, side*1.12*headRy, hx+(bx+0.32)*headRx, side*1.10*headRy); ctx.stroke();
                }
            }
        }

        const eyeRx = (m.eyeRx || 0.34) * (isQueen ? 1.22 : 1.0) * s;
        const eyeRy = (m.eyeRy || 0.20) * (isQueen ? 1.20 : 1.0) * s;
        for (const side of [-1, 1]) {
            ctx.fillStyle = "#080606";
            ctx.beginPath(); ctx.ellipse(hx + 0.06*headRx, side*headRy*0.82, eyeRx, eyeRy, side*0.14, 0, Math.PI*2); ctx.fill();
            ctx.fillStyle = sp.bigNightEyes || isQueen ? "rgba(255,255,255,0.62)" : "rgba(255,255,255,0.32)";
            ctx.beginPath(); ctx.ellipse(hx + 0.06*headRx + eyeRx*0.2, side*(headRy*0.82 + eyeRy*0.12), eyeRx*0.3, eyeRy*0.26, 0, 0, Math.PI*2); ctx.fill();
        }

        // Solid triangular mandibles
        const mandOpen = (carrying || opts.alert) ? 0.26 : 0.04;
        const mandLen = (isMajor ? 1.38 : (sp.attaSpines ? 1.18 : 0.82)) * s;
        const mandBaseX = frontX - 0.10 * headRx;
        ctx.fillStyle = isMajor ? "#1a0b06" : "#26120a"; ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.lineWidth = Math.max(0.20, 0.22 * s);
        for (const side of [-1, 1]) {
            const bOY = side * headRy * 0.44, bIY = side * headRy * 0.16;
            ctx.beginPath();
            ctx.moveTo(mandBaseX, bOY);
            ctx.quadraticCurveTo(mandBaseX + mandLen*0.72, bOY*1.12, mandBaseX + mandLen, side*(mandOpen*headRy - 0.05*s));
            ctx.lineTo(mandBaseX + mandLen*0.34, bIY + side*mandOpen*headRy*0.6);
            ctx.lineTo(mandBaseX, bIY);
            ctx.closePath(); ctx.fill(); ctx.stroke();
        }

        // Dainty geniculate antennae + Solenopsis clubbed tip
        const antScale = isMajor ? s * 0.72 : (isQueen ? s * 0.78 : s);
        const aL = (m.antLen || 0.85) * antScale;
        const twitch = isMoving ? Math.sin(simTime * 0.26 + seedPhase) * 0.14 : Math.sin(simTime * 0.08 + seedPhase) * 0.04;
        const sockX = frontX - 0.26 * headRx;
        ctx.save(); ctx.globalAlpha = 0.90;
        for (const side of [-1, 1]) {
            const sockY = side * headRy * 0.15;
            const elbowX = sockX + 0.54*aL + 0.14*headRx, elbowY = sockY + side*(0.58*aL + 0.14*headRy);
            const midX = elbowX + 0.46*aL, midY = elbowY + side*(0.04 + twitch*0.30)*aL;
            const tipX = elbowX + (0.90 + twitch*side*0.28)*aL, tipY = elbowY + side*(-0.06 - twitch*0.20)*aL;
            ctx.strokeStyle = legCol; ctx.lineWidth = Math.max(0.24, 0.30*antScale);
            ctx.beginPath(); ctx.moveTo(sockX, sockY); ctx.lineTo(elbowX, elbowY); ctx.stroke();
            ctx.strokeStyle = tarsiCol; ctx.lineWidth = Math.max(0.18, 0.22*antScale);
            ctx.beginPath(); ctx.moveTo(elbowX, elbowY); ctx.quadraticCurveTo(midX, midY, tipX, tipY); ctx.stroke();
            if (!isRaider && sp.antClub) {
                ctx.fillStyle = tarsiCol;
                ctx.beginPath(); ctx.ellipse(tipX, tipY, 0.24*antScale, 0.13*antScale, 0, 0, Math.PI*2); ctx.fill();
            }
        }
        ctx.restore();

        if (carrying) {
            this._drawCargoSprite(ctx, frontX + mandLen * 0.75, 0, s, sp, carrying, hitchhiker, false);
        }
        ctx.restore();
    },

    _drawCargoSprite(ctx, cx, cy, s, sp, carrying, hitchhiker, isSide) {
        if (carrying === "food" || carrying === "sugar") {
            if (sp.usesFungus) {
                ctx.save();
                ctx.translate(cx - 0.3 * s, cy - (isSide ? 2.6 : 3.2) * s);
                ctx.rotate(-0.24);
                ctx.fillStyle = "#52d94e"; ctx.strokeStyle = "#266e24"; ctx.lineWidth = 0.55;
                ctx.beginPath(); ctx.ellipse(0, 0, 4.1*s, 2.3*s, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(-3.3*s, 0); ctx.lineTo(3.3*s, 0); ctx.stroke();
                if (hitchhiker) {
                    ctx.fillStyle = sp.headColor;
                    ctx.beginPath(); ctx.arc(-0.9*s, -1.4*s, 0.65*s, 0, Math.PI*2); ctx.arc(0.1*s, -1.5*s, 0.54*s, 0, Math.PI*2); ctx.arc(1.0*s, -1.4*s, 0.60*s, 0, Math.PI*2); ctx.fill();
                }
                ctx.restore();
            } else if (sp.hasBeard) {
                ctx.fillStyle = "#e8cb68"; ctx.strokeStyle = "#8a6820"; ctx.lineWidth = 0.42;
                ctx.beginPath(); ctx.ellipse(cx, cy, 2.1*s, 1.25*s, 0.12, 0, Math.PI*2); ctx.fill(); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(cx - 1.2*s, cy); ctx.lineTo(cx + 1.2*s, cy); ctx.stroke();
            } else {
                ctx.fillStyle = sp.foodColor;
                ctx.beginPath(); ctx.arc(cx, cy, 1.45*s, 0, Math.PI*2); ctx.fill();
                ctx.fillStyle = "rgba(255,255,255,0.75)";
                ctx.beginPath(); ctx.arc(cx - 0.38*s, cy - 0.38*s, 0.42*s, 0, Math.PI*2); ctx.fill();
            }
        } else if (carrying === "protein") {
            // Segmented insect prey chunk (rich protein for Queen & larvae!)
            ctx.fillStyle = "#c9623b"; ctx.strokeStyle = "#5c2510"; ctx.lineWidth = 0.40;
            ctx.beginPath(); ctx.ellipse(cx, cy, 1.9*s, 1.25*s, 0.2, 0, Math.PI*2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = "#f2a679";
            ctx.beginPath(); ctx.arc(cx + 0.4*s, cy - 0.2*s, 0.45*s, 0, Math.PI*2); ctx.fill();
        } else if (carrying === "water") {
            ctx.fillStyle = "#62bfff";
            ctx.beginPath(); ctx.arc(cx, cy, 1.40*s, 0, Math.PI*2); ctx.fill();
            ctx.fillStyle = "rgba(255,255,255,0.82)";
            ctx.beginPath(); ctx.arc(cx - 0.38*s, cy - 0.38*s, 0.42*s, 0, Math.PI*2); ctx.fill();
        } else if (carrying === "dirt") {
            ctx.fillStyle = sp.nestType === "wood_log" ? "#dec08e" : "#a87e55";
            ctx.beginPath();
            ctx.moveTo(cx - 0.6*s, cy - 0.7*s); ctx.lineTo(cx + 1.1*s, cy - 0.3*s);
            ctx.lineTo(cx + 0.8*s, cy + 0.8*s); ctx.lineTo(cx - 0.7*s, cy + 0.5*s);
            ctx.closePath(); ctx.fill();
        } else if (carrying === "corpse") {
            // Curled deceased nestmate carried out to the graveyard (necrophoresis!)
            ctx.fillStyle = sp.headShade;
            ctx.beginPath();
            ctx.ellipse(cx + 0.3*s, cy, 1.7*s, 1.0*s, 0.4, 0, Math.PI*2);
            ctx.fill();
            ctx.strokeStyle = sp.legColor; ctx.lineWidth = 0.4*s;
            ctx.beginPath();
            ctx.moveTo(cx - 0.4*s, cy + 0.4*s); ctx.lineTo(cx - 0.9*s, cy + 1.1*s);
            ctx.moveTo(cx + 0.4*s, cy + 0.4*s); ctx.lineTo(cx + 0.9*s, cy + 1.1*s);
            ctx.stroke();
        } else if (carrying === "waste") {
            ctx.fillStyle = "#7a746c";
            ctx.beginPath(); ctx.arc(cx, cy, 1.15*s, 0, Math.PI*2); ctx.fill();
        } else if (carrying === "pupa") {
            if (sp.spinsCocoons) {
                ctx.fillStyle = "#cfb07e";
                ctx.beginPath(); ctx.ellipse(cx + 0.4*s, cy, 2.3*s, 1.35*s, 0, 0, Math.PI*2); ctx.fill();
                ctx.fillStyle = "rgba(85, 58, 30, 0.55)";
                ctx.beginPath(); ctx.arc(cx - 1.0*s, cy, 0.42*s, 0, Math.PI*2); ctx.fill();
            } else {
                ctx.fillStyle = "#efe0bc";
                ctx.beginPath(); ctx.ellipse(cx + 0.4*s, cy, 2.0*s, 1.18*s, 0.08, 0, Math.PI*2); ctx.fill();
                ctx.fillStyle = "#1c1814";
                ctx.beginPath(); ctx.arc(cx + 1.2*s, cy - 0.28*s, 0.24*s, 0, Math.PI*2); ctx.fill();
            }
        }
    },

    /**
     * Draws realistic ant brood: pearlescent eggs, segmented C-shaped larvae w/ gut shadow, or cocoons/naked pupae.
     */
    drawBroodItem(ctx, bx, by, stage, sp) {
        if (stage === "egg") {
            ctx.fillStyle = "#fffdf5";
            ctx.beginPath(); ctx.ellipse(bx, by, 1.25, 0.85, 0.2, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "rgba(255,255,255,0.85)";
            ctx.beginPath(); ctx.arc(bx - 0.35, by - 0.25, 0.28, 0, Math.PI * 2); ctx.fill();
        } else if (stage === "larva") {
            // Authentic curved C-shaped segmented translucent-cream larva w/ tiny dark internal gut!
            ctx.save();
            ctx.translate(bx, by);
            ctx.strokeStyle = "#f4edd0";
            ctx.lineWidth = 1.85;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.arc(0, 0.4, 1.55, Math.PI * 1.12, Math.PI * 1.92);
            ctx.stroke();
            // Subtle dark gut spot inside curved center
            ctx.fillStyle = "rgba(128, 96, 60, 0.55)";
            ctx.beginPath(); ctx.arc(0.05, -0.9, 0.52, 0, Math.PI * 2); ctx.fill();
            // Fine segmentation creases
            ctx.strokeStyle = "rgba(165, 145, 105, 0.45)";
            ctx.lineWidth = 0.35;
            for (const a of [1.30, 1.52, 1.74]) {
                const rad = a * Math.PI;
                ctx.beginPath();
                ctx.moveTo(Math.cos(rad) * 1.0, 0.4 + Math.sin(rad) * 1.0);
                ctx.lineTo(Math.cos(rad) * 2.1, 0.4 + Math.sin(rad) * 2.1);
                ctx.stroke();
            }
            ctx.restore();
        } else {
            ctx.fillStyle = sp.spinsCocoons ? "#cfb07e" : "#efe0bc";
            ctx.beginPath(); ctx.ellipse(bx, by, 2.35, 1.38, 0, 0, Math.PI * 2); ctx.fill();
            if (sp.spinsCocoons) {
                ctx.fillStyle = "rgba(85, 58, 30, 0.55)";
                ctx.beginPath(); ctx.arc(bx - 1.35, by, 0.45, 0, Math.PI * 2); ctx.fill();
            } else {
                // Naked pupa eye dot + folded legs seam
                ctx.fillStyle = "#1c1814";
                ctx.beginPath(); ctx.arc(bx + 1.05, by - 0.32, 0.30, 0, Math.PI * 2); ctx.fill();
            }
        }
    },

    drawCorpse(ctx, x, y, sp) {
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = sp.headShade;
        ctx.beginPath();
        ctx.ellipse(-1.4, 0, 1.4, 0.9, -0.2, 0, Math.PI * 2);
        ctx.ellipse( 0.2, -0.2, 1.0, 0.65, 0.1, 0, Math.PI * 2);
        ctx.ellipse( 1.4, 0.2, 0.9, 0.75, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = sp.legColor; ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.moveTo(-0.4, -0.5); ctx.lineTo(-0.8, -1.6);
        ctx.moveTo( 0.4, -0.5); ctx.lineTo( 0.9, -1.5);
        ctx.stroke();
        ctx.restore();
    },

    drawFoodPile(ctx, x, y, food, sp) {
        const rad = Math.max(3.0, Math.min(8.5, food.units * 0.42));
        if (food.type === "protein") {
            // Realistic miniature cricket/fly insect prey carcass!
            ctx.save();
            ctx.translate(x, y);
            ctx.fillStyle = "#7a3b1e";
            ctx.strokeStyle = "#361608";
            ctx.lineWidth = 0.65;
            ctx.beginPath();
            ctx.ellipse(-rad * 0.35, 0, rad * 0.75, rad * 0.44, -0.08, 0, Math.PI * 2); // abdomen
            ctx.ellipse( rad * 0.40, -0.3, rad * 0.42, rad * 0.36, 0.1, 0, Math.PI * 2); // thorax/head
            ctx.fill(); ctx.stroke();
            // Folded cricket hind leg & translucent wing sliver
            ctx.strokeStyle = "#4d220e"; ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(0, -rad * 0.2); ctx.lineTo(-rad * 0.35, -rad * 0.95); ctx.lineTo(-rad * 0.95, 0.4);
            ctx.stroke();
            ctx.fillStyle = "rgba(235, 225, 205, 0.38)";
            ctx.beginPath(); ctx.ellipse(-rad * 0.15, -rad * 0.32, rad * 0.55, rad * 0.18, -0.2, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        } else if (food.type === "water") {
            // Shimmering translucent blue water droplet dome
            const wGrad = ctx.createRadialGradient(x - rad * 0.3, y - rad * 0.3, rad * 0.1, x, y, rad);
            wGrad.addColorStop(0, "#d4f2ff");
            wGrad.addColorStop(0.45, "#59baff");
            wGrad.addColorStop(1, "#1e66a8");
            ctx.fillStyle = wGrad;
            ctx.beginPath(); ctx.arc(x, y, rad * 0.88, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "rgba(255,255,255,0.80)";
            ctx.beginPath(); ctx.ellipse(x - rad * 0.28, y - rad * 0.28, rad * 0.26, rad * 0.14, -0.6, 0, Math.PI * 2); ctx.fill();
        } else if (sp.hasBeard) {
            // Harvester seed pile
            ctx.fillStyle = "#d9b957"; ctx.strokeStyle = "#8a6820"; ctx.lineWidth = 0.5;
            ctx.beginPath(); ctx.ellipse(x, y, rad * 1.15, rad * 0.72, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else if (sp.usesFungus) {
            // Leafcutter fresh leaf cluster
            ctx.fillStyle = "#52d94e"; ctx.strokeStyle = "#266e24"; ctx.lineWidth = 0.6;
            ctx.beginPath(); ctx.ellipse(x, y, rad * 1.2, rad * 0.68, -0.18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else {
            // Translucent nectar/sugar droplet cluster
            ctx.fillStyle = sp.foodColor;
            ctx.beginPath(); ctx.arc(x, y, rad * 0.88, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "rgba(255,255,255,0.68)";
            ctx.beginPath(); ctx.arc(x - rad * 0.26, y - rad * 0.26, rad * 0.26, 0, Math.PI * 2); ctx.fill();
        }
    },

    drawSurfaceBiomeProps(ctx, game, w, cs, skyH) {
        const nt = game.species.nestType, nestX = (w.nestCol + 1) * cs;
        if (nt === "carton_stump") {
            ctx.fillStyle = "#5c3f24";
            ctx.beginPath();
            ctx.moveTo(nestX - 42, skyH + 2); ctx.lineTo(nestX - 30, skyH - 22);
            ctx.lineTo(nestX + 26, skyH - 18); ctx.lineTo(nestX + 38, skyH + 2);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = "#967855";
            ctx.beginPath(); ctx.ellipse(nestX - 10, skyH - 11, 16, 8, -0.1, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = "#6e5235"; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(nestX - 10, skyH - 11, 11, 0.2, Math.PI - 0.2); ctx.arc(nestX - 10, skyH - 11, 6, 0.2, Math.PI - 0.2); ctx.stroke();
        } else if (nt === "desert_replete") {
            ctx.fillStyle = "#b08b5c";
            ctx.beginPath();
            ctx.moveTo(nestX - 16, skyH + 1); ctx.lineTo(nestX - 8, skyH - 10);
            ctx.lineTo(nestX + 8, skyH - 10); ctx.lineTo(nestX + 16, skyH + 1);
            ctx.closePath(); ctx.fill();
            const cx = Math.min(game.canvas.width - 28, nestX + 78);
            ctx.fillStyle = "#4d7845";
            ctx.fillRect(cx - 3, skyH - 28, 6, 28); ctx.fillRect(cx - 10, skyH - 20, 7, 4);
            ctx.fillRect(cx - 10, skyH - 26, 4, 8); ctx.fillRect(cx + 3, skyH - 16, 7, 4); ctx.fillRect(cx + 6, skyH - 23, 4, 9);
        } else if (nt === "arid_crater") {
            ctx.fillStyle = "#9c7b52";
            ctx.beginPath(); ctx.ellipse(nestX, skyH - 1, 20, 4.5, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = "#7a6f3a"; ctx.lineWidth = 1.6;
            const sx = Math.max(24, nestX - 72);
            ctx.beginPath(); ctx.moveTo(sx, skyH); ctx.lineTo(sx - 8, skyH - 13); ctx.moveTo(sx, skyH); ctx.lineTo(sx + 1, skyH - 16); ctx.moveTo(sx, skyH); ctx.lineTo(sx + 9, skyH - 12); ctx.stroke();
        } else if (nt === "fungus_vents") {
            ctx.fillStyle = "#3a7d34";
            for (const fx of [26, game.canvas.width - 30]) {
                ctx.beginPath();
                ctx.ellipse(fx - 7, skyH - 8, 9, 3, -0.5, 0, Math.PI * 2);
                ctx.ellipse(fx + 7, skyH - 9, 9, 3, 0.5, 0, Math.PI * 2);
                ctx.ellipse(fx, skyH - 13, 8, 3, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            if (w.pupaeCarved) {
                const vx = w.ventCol * cs + 3;
                ctx.fillStyle = "#6e4e31"; ctx.fillRect(vx - 5, skyH - 8, 10, 9);
                ctx.fillStyle = "#17110d"; ctx.fillRect(vx - 2.5, skyH - 8, 5, 4);
            }
        } else if (nt === "wood_log") {
            ctx.fillStyle = "#5c3f24"; ctx.fillRect(0, skyH - 5, game.canvas.width, 5);
            ctx.fillStyle = "#3e2915"; ctx.fillRect(0, skyH - 5, game.canvas.width, 1.8);
            ctx.fillStyle = "#d9c5a0"; ctx.beginPath(); ctx.ellipse(nestX + 68, skyH - 5, 9, 3, 0, Math.PI, Math.PI * 2); ctx.fill();
        }
    },

    drawFungusGarden(ctx, cx, cy, size) {
        const r = 4 + size * 0.28;
        ctx.fillStyle = "#e6e2cf";
        ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.25, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(85, 72, 54, 0.52)";
        const holes = Math.min(12, Math.floor(size * 0.35) + 3);
        for (let i = 0; i < holes; i++) {
            const ang = i * 2.399, dist = Math.sqrt(i / holes) * r * 0.72;
            ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * dist * 1.15, cy + Math.sin(ang) * dist * 0.75, 1.35, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = "rgba(130, 235, 145, 0.35)"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.28, r * 0.88, 0, 0, Math.PI * 2); ctx.stroke();
    },

    drawAphidShrub(ctx, game, w) {
        const base = w.getShrubBasePos(), px = base.x, py = base.y, season = game.currentSeason;
        ctx.strokeStyle = "#543b24"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.beginPath();
        for (let b = 0; b < SHRUB_BRANCHES.length; b++) {
            const pts = SHRUB_BRANCHES[b];
            ctx.moveTo(px + pts[0].x, py + pts[0].y); ctx.lineTo(px + pts[1].x, py + pts[1].y); ctx.lineTo(px + pts[2].x, py + pts[2].y);
        }
        ctx.stroke();
        if (season.key !== "winter" && !game.isSnowingNow()) {
            ctx.fillStyle = season.leafColor;
            for (let b = 0; b < SHRUB_BRANCHES.length; b++) {
                const tip = SHRUB_BRANCHES[b][2];
                ctx.beginPath(); ctx.ellipse(px + tip.x, py + tip.y - 1, 7.2, 3.8, b === 0 ? -0.45 : (b === 1 ? 0.45 : 0), 0, Math.PI * 2); ctx.fill();
            }
            for (let i = 0; i < Math.min(game.aphidHoneydew, 9); i++) {
                const tip = SHRUB_BRANCHES[i % 3][2];
                const ax = px + tip.x + ((Math.floor(i / 3) - 1) * 3.0);
                const ay = py + tip.y + (-1.5 + (i % 2) * 1.5);
                ctx.fillStyle = "#5ea844";
                ctx.beginPath(); ctx.ellipse(ax, ay, 1.5, 1.0, 0.2, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#e0ff85";
                ctx.beginPath(); ctx.arc(ax + 1.0, ay - 0.6, 0.85, 0, Math.PI * 2); ctx.fill();
            }
        }
    },

    drawLadybug(ctx, bug, simTime) {
        ctx.save(); ctx.translate(bug.x, bug.y);
        if (bug.state !== "feeding") {
            const flap = Math.sin(simTime * 0.9) * 3;
            ctx.fillStyle = "rgba(235, 242, 255, 0.55)";
            ctx.beginPath(); ctx.ellipse(-2, -3 - flap * 0.4, 4.5, 2.2, -0.5, 0, Math.PI * 2); ctx.ellipse(2, -3 + flap * 0.4, 4.5, 2.2, 0.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "#171414"; ctx.beginPath(); ctx.arc(3.2, 0, 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#e02b2b"; ctx.beginPath(); ctx.ellipse(0, 0, 3.6, 2.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#171414";
        ctx.fillRect(-1.5, -1.2, 1.2, 1.2); ctx.fillRect(0.6, 0.3, 1.2, 1.2); ctx.fillRect(-1.8, 0.5, 1.1, 1.1);
        ctx.restore();
    }
,

    /**
     * Draws a Powder Blue Isopod (Porcellionides pruinosus) — bioactive clean-up crew!
     * Features powdery slate-blue segmented dome (7 pereon plates), tiny pleon, 2 antennae & fluttering legs.
     */
    drawIsopod(ctx, iso, simTime) {
        const s = iso.scale || 1.0;
        const facing = iso.dir >= 0 ? 1 : -1;
        ctx.save();
        ctx.translate(iso.x, iso.y);
        ctx.scale(facing, 1);

        // Soft contact shadow
        ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
        ctx.beginPath();
        ctx.ellipse(0, 1.35 * s, 3.6 * s, 0.55 * s, 0, 0, Math.PI * 2);
        ctx.fill();

        // 7 tiny fluttering pale-blue legs beneath carapace
        ctx.strokeStyle = "#b9c8db";
        ctx.lineWidth = Math.max(0.28, 0.34 * s);
        ctx.lineCap = "round";
        for (let i = 0; i < 7; i++) {
            const lx = (-2.1 + i * 0.72) * s;
            const wag = Math.sin(iso.legPhase + i * 0.9) * 0.42 * s;
            ctx.beginPath();
            ctx.moveTo(lx, 0.35 * s);
            ctx.lineTo(lx + wag, 1.25 * s);
            ctx.stroke();
        }

        // Powdery slate-lavender oval armored dome (Porcellionides pruinosus bloom!)
        const grad = ctx.createLinearGradient(0, -1.8 * s, 0, 0.9 * s);
        grad.addColorStop(0, "#a9bbd4");
        grad.addColorStop(0.42, "#768ba8");
        grad.addColorStop(1, "#45546b");
        ctx.fillStyle = grad;
        ctx.strokeStyle = "rgba(25, 32, 44, 0.65)";
        ctx.lineWidth = Math.max(0.26, 0.30 * s);
        ctx.beginPath();
        ctx.moveTo(-3.3 * s, 0.48 * s);
        ctx.bezierCurveTo(-3.2 * s, -1.35 * s, -1.4 * s, -1.85 * s, 0.4 * s, -1.78 * s);
        ctx.bezierCurveTo(2.2 * s, -1.70 * s, 3.3 * s, -0.75 * s, 3.35 * s, 0.48 * s);
        ctx.quadraticCurveTo(0, 0.72 * s, -3.3 * s, 0.48 * s);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 7 curved pereon segmentation creases
        ctx.strokeStyle = "rgba(32, 42, 58, 0.45)";
        ctx.lineWidth = Math.max(0.22, 0.25 * s);
        for (const px of [-2.2, -1.5, -0.8, -0.1, 0.6, 1.3, 2.0]) {
            const hTop = -Math.sqrt(Math.max(0.05, 1 - (px / 3.4) * (px / 3.4))) * 1.68 * s;
            ctx.beginPath();
            ctx.moveTo(px * s, hTop);
            ctx.quadraticCurveTo((px - 0.18) * s, -0.25 * s, (px - 0.08) * s, 0.50 * s);
            ctx.stroke();
        }

        // Tiny dark eye + twin delicate forward-swept antennae + rear uropods
        ctx.fillStyle = "#141821";
        ctx.beginPath(); ctx.arc(2.65 * s, -0.18 * s, 0.24 * s, 0, Math.PI * 2); ctx.fill();

        const antWag = Math.sin(simTime * 0.22 + iso.seed) * 0.28 * s;
        ctx.strokeStyle = "#95a9c4";
        ctx.lineWidth = Math.max(0.22, 0.25 * s);
        ctx.beginPath();
        ctx.moveTo(3.15 * s, 0.05 * s);
        ctx.quadraticCurveTo(4.05 * s, -0.55 * s + antWag, 4.75 * s, -0.05 * s + antWag);
        ctx.moveTo(-3.25 * s, 0.35 * s);
        ctx.lineTo(-3.95 * s, 0.52 * s); // twin tail uropods
        ctx.stroke();

        ctx.restore();
    },

    /**
     * Draws a tiny pearlescent-white Springtail (Collembola) with animated furcula spring-hop!
     */
    drawSpringtail(ctx, st, simTime) {
        const facing = st.dir >= 0 ? 1 : -1;
        const hopY = st.hopT > 0 ? Math.sin(st.hopT * Math.PI) * st.hopHeight : 0;
        ctx.save();
        ctx.translate(st.x, st.y - hopY);
        ctx.scale(facing, 1);

        if (hopY > 0.3) {
            ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
            ctx.beginPath(); ctx.ellipse(0, hopY + 0.9, 1.3, 0.35, 0, 0, Math.PI * 2); ctx.fill();
        }

        // Tiny furcula springing backward mid-hop
        if (st.hopT > 0.05 && st.hopT < 0.7) {
            ctx.strokeStyle = "rgba(230, 240, 248, 0.82)";
            ctx.lineWidth = 0.32;
            ctx.beginPath();
            ctx.moveTo(-1.1, 0.3);
            ctx.lineTo(-2.1, 1.15);
            ctx.stroke();
        }

        // Glistening white rounded segmented body + head
        ctx.fillStyle = "#f2f6fa";
        ctx.strokeStyle = "rgba(155, 170, 185, 0.55)";
        ctx.lineWidth = 0.24;
        ctx.beginPath();
        ctx.ellipse(-0.35, 0, 1.25, 0.62, -0.08, 0, Math.PI * 2);
        ctx.ellipse( 1.05, -0.08, 0.52, 0.42, 0.1, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();

        // Tiny antennae & legs
        ctx.strokeStyle = "#dce6f0"; ctx.lineWidth = 0.24;
        ctx.beginPath();
        ctx.moveTo(1.45, -0.2); ctx.lineTo(2.15, -0.55);
        ctx.moveTo(0.4, 0.4); ctx.lineTo(0.6, 0.95);
        ctx.moveTo(-0.3, 0.45); ctx.lineTo(-0.2, 0.98);
        ctx.moveTo(-0.95, 0.4); ctx.lineTo(-1.1, 0.95);
        ctx.stroke();

        ctx.restore();
    },

    /**
     * Draws Live Wandering Surface Prey & Subdued Heavy Carcasses (Field Cricket or Darkling Beetle)
     * plus cooperative hauling progress badge when ants team up to drag it home!
     */
    drawWildPrey(ctx, prey, simTime) {
        const s = prey.scale || 1.15;
        const facing = prey.dir >= 0 ? 1 : -1;
        const hopY = (prey.alive && prey.hopT > 0) ? Math.sin(prey.hopT * Math.PI) * 7.5 : 0;
        const wiggle = (!prey.alive && prey.carriers.length === 1) ? Math.sin(simTime * 0.55) * 0.55 : 0;

        ctx.save();
        ctx.translate(prey.x + wiggle, prey.y - hopY - 1.6 * s);

        // Ground shadow
        ctx.fillStyle = "rgba(0, 0, 0, 0.30)";
        ctx.beginPath();
        ctx.ellipse(0, hopY + 2.4 * s, 5.4 * s, 0.95 * s, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.scale(facing, 1);
        if (!prey.alive) {
            ctx.translate(0, 0.8 * s);
            ctx.scale(1, -0.92); // Subdued carcass flipped slightly on its back for hauling!
        }

        if (prey.kind === "beetle") {
            // Darkling Beetle (Tenebrio): domed striated mahogany-black armored elytra
            ctx.strokeStyle = "#26160e"; ctx.lineWidth = Math.max(0.45, 0.55 * s); ctx.lineCap = "round";
            for (let i = 0; i < 3; i++) {
                const lx = (-2.2 + i * 2.1) * s;
                const sw = prey.alive ? Math.sin(prey.legPhase + i * 1.7) * 0.65 * s : 0;
                ctx.beginPath();
                ctx.moveTo(lx, 0.6 * s);
                ctx.lineTo(lx + sw, 2.2 * s);
                ctx.stroke();
            }
            const bGrad = ctx.createLinearGradient(0, -2.5 * s, 0, 1.2 * s);
            bGrad.addColorStop(0, "#4f3224");
            bGrad.addColorStop(0.35, "#261712");
            bGrad.addColorStop(1, "#0d0806");
            ctx.fillStyle = bGrad;
            ctx.strokeStyle = "#080504";
            ctx.lineWidth = 0.55;
            // Domed elytra + pronotum + head
            ctx.beginPath();
            ctx.ellipse(-1.2 * s, -0.35 * s, 3.6 * s, 1.85 * s, -0.05, 0, Math.PI * 2);
            ctx.ellipse( 2.4 * s, -0.10 * s, 1.55 * s, 1.35 * s, 0.08, 0, Math.PI * 2);
            ctx.ellipse( 3.7 * s,  0.25 * s, 0.95 * s, 0.85 * s, 0.20, 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();
            // Specular beetle shell glint + short beaded antennae
            ctx.fillStyle = "rgba(255, 225, 195, 0.28)";
            ctx.beginPath(); ctx.ellipse(-1.0 * s, -1.25 * s, 1.8 * s, 0.35 * s, -0.08, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = "#4d2f22"; ctx.lineWidth = 0.45;
            ctx.beginPath(); ctx.moveTo(4.3 * s, 0.1 * s); ctx.quadraticCurveTo(5.2 * s, -0.7 * s, 5.7 * s, -0.1 * s); ctx.stroke();
        } else {
            // Field Cricket (Gryllus): glossy dark brown body, bent jumping femur, sweeping long antennae & twin cerci
            const stride = prey.alive ? Math.sin(prey.legPhase) * 0.6 * s : 0;
            // Front & mid legs
            ctx.strokeStyle = "#3d1f0e"; ctx.lineWidth = Math.max(0.42, 0.48 * s); ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(1.8 * s, 0.5 * s); ctx.lineTo(2.8 * s + stride, 2.2 * s);
            ctx.moveTo(0.2 * s, 0.5 * s); ctx.lineTo(0.4 * s - stride, 2.2 * s);
            ctx.stroke();

            // Abdomen, wing cover, thorax & rounded cricket head
            const cGrad = ctx.createLinearGradient(0, -2.0 * s, 0, 1.2 * s);
            cGrad.addColorStop(0, "#754325");
            cGrad.addColorStop(0.45, "#4a2713");
            cGrad.addColorStop(1, "#211007");
            ctx.fillStyle = cGrad; ctx.strokeStyle = "#170b04"; ctx.lineWidth = 0.52;
            ctx.beginPath();
            ctx.ellipse(-1.4 * s, -0.15 * s, 3.2 * s, 1.35 * s, -0.06, 0, Math.PI * 2);
            ctx.ellipse( 1.8 * s, -0.20 * s, 1.45 * s, 1.20 * s, 0.04, 0, Math.PI * 2);
            ctx.ellipse( 3.2 * s,  0.05 * s, 1.05 * s, 1.05 * s, 0.15, 0, Math.PI * 2);
            ctx.fill(); ctx.stroke();

            // Folded textured wing cover highlight
            ctx.fillStyle = "rgba(186, 132, 82, 0.34)";
            ctx.beginPath(); ctx.ellipse(-0.9 * s, -0.75 * s, 2.2 * s, 0.52 * s, -0.08, 0, Math.PI * 2); ctx.fill();

            // Signature large muscular cricket jumping hind leg (thick femur -> knee high -> spiky tibia down!)
            ctx.strokeStyle = "#5c3018"; ctx.lineWidth = Math.max(0.95, 1.05 * s);
            ctx.beginPath();
            ctx.moveTo(-0.3 * s, 0.25 * s);
            ctx.lineTo(-2.1 * s, -2.25 * s);
            ctx.stroke();
            ctx.strokeStyle = "#361a0a"; ctx.lineWidth = Math.max(0.45, 0.52 * s);
            ctx.beginPath();
            ctx.moveTo(-2.1 * s, -2.25 * s);
            ctx.lineTo(-4.1 * s + stride * 0.5, 2.2 * s);
            ctx.stroke();

            // Twin rear cerci + long sweeping threadlike cricket antennae!
            const wag = prey.alive ? Math.sin(simTime * 0.28 + prey.seed) * 0.45 * s : 0;
            ctx.strokeStyle = "#6e3e22"; ctx.lineWidth = 0.36;
            ctx.beginPath();
            ctx.moveTo(-4.4 * s, -0.2 * s); ctx.lineTo(-5.8 * s, -0.95 * s);
            ctx.moveTo(-4.4 * s,  0.1 * s); ctx.lineTo(-5.6 * s,  0.55 * s);
            ctx.moveTo( 3.9 * s, -0.35 * s);
            ctx.quadraticCurveTo(5.6 * s, -2.4 * s + wag, 7.6 * s, -1.6 * s + wag);
            ctx.stroke();
        }
        ctx.restore();

        // Cooperative Hauling indicator pill when carcass is subdued and ants are recruiting/hauling!
        if (!prey.alive) {
            const cnt = prey.carriers.length;
            const ready = cnt >= prey.minCarriers;
            ctx.fillStyle = ready ? "rgba(42, 110, 48, 0.88)" : "rgba(92, 62, 22, 0.86)";
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(-9.5, -9.8, 19, 6.8, 3) : ctx.rect(-9.5, -9.8, 19, 6.8);
            ctx.fill();
            ctx.fillStyle = ready ? "#d8ffd1" : "#ffe8b3";
            ctx.font = "700 4.8px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(`${cnt}/${prey.maxCarriers}`, 0, -4.8);
        } else if (prey.hp < prey.maxHp) {
            // Subtle combat HP bar only when engaged by ants
            const pct = Math.max(0, prey.hp / prey.maxHp);
            ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
            ctx.fillRect(-7, -7.2, 14, 2.2);
            ctx.fillStyle = "#ff7852";
            ctx.fillRect(-7, -7.2, 14 * pct, 2.2);
        }

        ctx.restore();
    }
};
