// File: /ant_colony_web/renderer.js | Version: 3.0.1
// Species-accurate ant anatomy renderer:
//  - Alternating tripod gait with 3-segment jointed legs (femur, tibia, lighter tarsus foot)
//  - Real 1-node (Formicinae) vs 2-node (Myrmicinae) petiole/postpetiole waist
//  - Crematogaster dorsal heart-shaped gaster + raised chemical-defense flagging + droplet
//  - Atta cephalotes 3-pair thoracic spines, matte velvet chitin, colossal bilobed Major head & hitchhiking Minims
//  - Pogonomyrmex sculpted rugae striae, curved golden psammophore chin beard & striated seed cargo
//  - Camponotus satin jet-black chitin, convex thorax, silvery-golden gaster hair bands, formic acid spray & frass
//  - Myrmecocystus spindly desert legs, huge night eyes & hanging glowing golden Repletes w/ tergite plates
//  - Solenopsis smooth spineless body, copper-red/dark gaster w/ amber basal spot & sharp stinger tip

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

const AntRenderer = {
    /**
     * Draws a biologically accurate ant specimen with contact shadow, alternating tripod gait,
     * segmented geniculate antennae, subfamily waist node count, and species diagnostic traits.
     */
    drawAnt(ctx, px, py, angle, legPhase, sp, caste, scaleFactor, opts = {}) {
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
        const isReplete = caste === "replete";
        const isRaider = caste === "raider";

        const m = sp.morph;
        const s = scaleFactor;

        // Distinct species colors (dark shaded tones + dorsal chitin highlights)
        const headCol   = isRaider ? "#8436e0" : (isQueen ? sp.queenColor : (isMajor ? sp.soldierColor : sp.headColor));
        const headShade = isRaider ? "#4f1a91" : sp.headShade;
        const thoraxCol = isRaider ? "#7229cc" : (isQueen ? sp.queenColor : (isMajor ? sp.soldierColor : sp.thoraxColor));
        const gasterCol = isRaider ? "#3b116e" : sp.gasterColor;
        const legCol    = isRaider ? "#2e1052" : sp.legColor;
        const tarsiCol  = isRaider ? "#6b3ba3" : sp.tarsiColor;
        const gloss     = isRaider ? 0.45 : sp.gloss;

        ctx.save();
        ctx.translate(px, py);

        // 0. Soft grounded contact shadow so ants feel seated inside soil galleries
        if (!isReplete) {
            ctx.save();
            ctx.translate(0.4, 1.3 * s);
            ctx.rotate(angle);
            ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
            ctx.beginPath();
            ctx.ellipse(-0.3 * s, 0, (m.thoraxRx + m.gasterRx + m.headRx) * 0.72 * s, 1.75 * s, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        ctx.rotate(angle);

        // 1. Real Alternating Tripod Gait — 3-segment legs (femur -> tibia -> lighter tarsus foot pad)
        const legReach = m.legSpan;
        const amp = (isReplete || !isMoving) ? 0 : 1.35 * s;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Pair configs: [coxaX, baseOutDir, tripodGroup (1 or -1)]
        const legAnchors = [
            { x: 0.95 * s,  angF: 0.65,  tripod:  1 }, // Front pair
            { x: 0.08 * s,  angF: 0.02,  tripod: -1 }, // Mid pair
            { x: -0.78 * s, angF: -0.72, tripod:  1 }  // Rear pair
        ];

        for (let i = 0; i < 3; i++) {
            const la = legAnchors[i];
            const baseSwing = Math.sin(legPhase) * amp * la.tripod;
            // Left side (negative Y) moves opposite right side (positive Y) in tripod gait
            for (const side of [-1, 1]) {
                const sw = side === -1 ? baseSwing : -baseSwing;
                const femurX = la.x + (la.angF * 0.9 + sw * 0.25) * s;
                const femurY = side * (legReach * 0.50) * s;
                const tibiaX = la.x + (la.angF * 2.1 + sw * 0.75) * s;
                const tibiaY = side * (legReach * 0.86) * s;
                const footX  = tibiaX + (la.angF * 0.65 + sw * 0.30) * s;
                const footY  = side * (legReach * 1.02) * s;

                // Femur + Tibia
                ctx.strokeStyle = legCol;
                ctx.lineWidth = Math.max(0.60, m.legWidth * s);
                ctx.beginPath();
                ctx.moveTo(la.x, side * 0.35 * s);
                ctx.lineTo(femurX, femurY);
                ctx.lineTo(tibiaX, tibiaY);
                ctx.stroke();

                // Lighter Tarsal foot segment (distinctive on Crematogaster, Myrmecocystus & Solenopsis)
                ctx.strokeStyle = tarsiCol;
                ctx.lineWidth = Math.max(0.45, m.legWidth * 0.62 * s);
                ctx.beginPath();
                ctx.moveTo(tibiaX, tibiaY);
                ctx.lineTo(footX, footY);
                ctx.stroke();
            }
        }

        // 2. Translucent Veined Wings (Alates & pre-shed Founding Queen)
        if (hasWings) {
            const wFlap = Math.sin(legPhase * 2.2) * 0.35;
            for (const side of [-1, 1]) {
                ctx.save();
                ctx.translate(-0.7 * s, side * 0.6 * s);
                ctx.rotate(side * (0.30 + wFlap * 0.22));
                ctx.fillStyle = "rgba(232, 244, 255, 0.44)";
                ctx.strokeStyle = "rgba(175, 200, 228, 0.78)";
                ctx.lineWidth = 0.5;
                ctx.beginPath();
                ctx.ellipse(-2.8 * s, side * 1.15 * s, 4.5 * s, 1.35 * s, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                // Subtle wing costal vein
                ctx.strokeStyle = "rgba(145, 168, 195, 0.65)";
                ctx.beginPath();
                ctx.moveTo(0.8 * s, side * 0.25 * s);
                ctx.lineTo(-5.0 * s, side * 1.0 * s);
                ctx.stroke();
                ctx.restore();
            }
        }

        // 3. Real Waist Nodes: 1-node scale (Formicinae) vs 2-node petiole+postpetiole (Myrmicinae)
        ctx.fillStyle = thoraxCol;
        if (sp.waistNodes === 2 || isRaider) {
            ctx.beginPath();
            ctx.ellipse(-1.15 * s, 0, 0.45 * s, 0.36 * s, 0, 0, Math.PI * 2); // Petiole
            ctx.ellipse(-1.72 * s, 0, 0.44 * s, 0.40 * s, 0, 0, Math.PI * 2); // Postpetiole
            ctx.fill();
        } else {
            // Single distinct upright flattened petiole scale (Camponotus / Myrmecocystus)
            ctx.beginPath();
            ctx.ellipse(-1.26 * s, 0, 0.42 * s, 0.56 * s, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // 4. Thorax / Mesosoma (with species silhouette & dorsal spines!)
        const tx = 0.18 * s;
        const tRx = (isQueen ? m.thoraxRx * 1.18 : m.thoraxRx) * s;
        const tRy = (isQueen ? m.thoraxRy * 1.24 : m.thoraxRy) * s;
        const thGrad = ctx.createRadialGradient(tx + 0.3 * s, -0.32 * tRy, 0.15 * s, tx, 0, tRx * 1.08);
        thGrad.addColorStop(0, gloss > 0.5 ? "#ffffff2e" : "#ffffff12");
        thGrad.addColorStop(0.35, thoraxCol);
        thGrad.addColorStop(1, headShade);
        ctx.fillStyle = thGrad;
        ctx.beginPath();
        ctx.ellipse(tx, 0, tRx, tRy, 0, 0, Math.PI * 2);
        ctx.fill();

        // Queen wing-muscle thorax suture lines (distinctive enlarged flight-muscle box)
        if (isQueen) {
            ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
            ctx.lineWidth = 0.55;
            ctx.beginPath();
            ctx.moveTo(tx - tRx * 0.15, -tRy * 0.78);
            ctx.lineTo(tx - tRx * 0.15, tRy * 0.78);
            ctx.stroke();
        }

        // Atta cephalotes: 3 sharp dorsal thoracic spine pairs (pronotal, mesonotal, propodeal)!
        if (!isRaider && sp.attaSpines && !isMinim) {
            ctx.strokeStyle = headShade;
            ctx.lineWidth = Math.max(0.65, 0.78 * s);
            for (const sx of [0.85, 0.10, -0.62]) {
                ctx.beginPath();
                ctx.moveTo(sx * s, -0.45 * tRy);
                ctx.lineTo((sx - 0.38) * s, -1.65 * s);
                ctx.moveTo(sx * s, 0.45 * tRy);
                ctx.lineTo((sx - 0.38) * s, 1.65 * s);
                ctx.stroke();
            }
        } else if (!isRaider && sp.propodealSpines) {
            // Pair of rear propodeal spines (Crematogaster & Pogonomyrmex)
            ctx.strokeStyle = headShade;
            ctx.lineWidth = Math.max(0.55, 0.65 * s);
            ctx.beginPath();
            ctx.moveTo(-0.55 * s, -0.35 * tRy);
            ctx.lineTo(-1.12 * s, -1.25 * s);
            ctx.moveTo(-0.55 * s, 0.35 * tRy);
            ctx.lineTo(-1.12 * s, 1.25 * s);
            ctx.stroke();
        }

        // Pogonomyrmex carved longitudinal striae/rugae ridges on thorax
        if (!isRaider && sp.hasRugae) {
            ctx.strokeStyle = "rgba(45, 14, 4, 0.36)";
            ctx.lineWidth = 0.42;
            for (const ry of [-0.45, 0, 0.45]) {
                ctx.beginPath();
                ctx.moveTo(tx - tRx * 0.72, ry * tRy);
                ctx.lineTo(tx + tRx * 0.72, ry * tRy);
                ctx.stroke();
            }
        }

        // 5. Gaster / Abdomen (Dramatically Species-Distinct!)
        if (isReplete) {
            // MYRMECOCYSTUS REPLETE: Translucent swollen golden honey orb with stretched dark tergite plates!
            const sway = Math.sin(simTime * 0.08 + seedPhase) * 0.25;
            ctx.save();
            ctx.translate(-2.55 * s, sway);
            const orbR = (2.65 + cropLevel * 2.55) * s;
            const gGrad = ctx.createRadialGradient(-orbR * 0.32, -orbR * 0.30, orbR * 0.12, 0, 0, orbR);
            gGrad.addColorStop(0, "#fff8be");
            gGrad.addColorStop(0.38, "#f7c239");
            gGrad.addColorStop(0.76, "#d47f15");
            gGrad.addColorStop(1, "#7d3e08");
            ctx.fillStyle = gGrad;
            ctx.beginPath();
            ctx.arc(0, 0, orbR, 0, Math.PI * 2);
            ctx.fill();

            // Stretched dark amber chitinous tergite plate islands sitting across the swollen liquid membrane
            ctx.fillStyle = "rgba(88, 46, 12, 0.62)";
            for (const angOff of [-0.85, -0.25, 0.35, 0.90]) {
                ctx.beginPath();
                ctx.ellipse(Math.cos(angOff) * orbR * 0.46, Math.sin(angOff) * orbR * 0.56, orbR * 0.22, orbR * 0.11, angOff, 0, Math.PI * 2);
                ctx.fill();
            }
            // Bright glossy glass-like meniscus highlight
            ctx.fillStyle = "rgba(255, 255, 245, 0.72)";
            ctx.beginPath();
            ctx.ellipse(-orbR * 0.36, -orbR * 0.34, orbR * 0.26, orbR * 0.14, -0.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        } else if (!isRaider && sp.heartGaster) {
            // CREMATOGASTER: Glossy jet-black heart/spade-shaped gaster attached dorsally, flexing forward!
            ctx.save();
            const wag = isMoving ? Math.sin(simTime * 0.25 + seedPhase) * 0.14 : 0;
            if (gasterRaised) {
                ctx.translate(0.65 * s, -1.55 * s);
                ctx.rotate(-0.46 + wag);
            } else {
                ctx.translate(-2.75 * s, 0);
                ctx.rotate(wag * 0.5);
            }
            const tipX = gasterRaised ? 2.6 * s : -2.5 * s;
            const baseX = gasterRaised ? -1.05 * s : 1.15 * s;
            ctx.fillStyle = gasterCol;
            ctx.beginPath();
            ctx.moveTo(tipX, 0);
            ctx.quadraticCurveTo(baseX + (gasterRaised ? -0.3 * s : 0.3 * s), -2.28 * s, baseX, 0);
            ctx.quadraticCurveTo(baseX + (gasterRaised ? -0.3 * s : 0.3 * s), 2.28 * s, tipX, 0);
            ctx.fill();

            // Subtle tergite contour line + strong obsidian sheen
            ctx.strokeStyle = "rgba(255, 240, 215, 0.18)";
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.arc(baseX + (tipX - baseX) * 0.42, 0, 1.05 * s, -0.9, 0.9);
            ctx.stroke();

            ctx.fillStyle = sp.gasterSheen;
            ctx.beginPath();
            ctx.ellipse(gasterRaised ? 0.15 * s : -0.35 * s, -0.52 * s, 0.85 * s, 0.36 * s, -0.15, 0, Math.PI * 2);
            ctx.fill();

            // Repellent alkaloid chemical droplet gleaming on pointed tip when gaster-flagging!
            if (gasterRaised) {
                ctx.fillStyle = "#f7f388";
                ctx.beginPath();
                ctx.arc(tipX, 0, 0.98 * s, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#ffffff";
                ctx.beginPath();
                ctx.arc(tipX - 0.25 * s, -0.25 * s, 0.34 * s, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        } else {
            const gx = (isQueen ? -3.45 : -2.88) * s;
            const grx = (isQueen ? m.gasterRx * 1.38 : m.gasterRx) * s;
            const gry = (isQueen ? m.gasterRy * 1.34 : m.gasterRy) * s;

            ctx.fillStyle = gasterCol;
            ctx.beginPath();
            ctx.ellipse(gx, 0, grx, gry, 0, 0, Math.PI * 2);
            ctx.fill();

            // Solenopsis invicta diagnostic warm copper-amber basal spot on anterior gaster!
            if (!isRaider && sp.gasterSpotColor) {
                ctx.fillStyle = sp.gasterSpotColor;
                ctx.beginPath();
                ctx.ellipse(gx + grx * 0.42, 0, grx * 0.42, gry * 0.62, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            // Gaster tergite segmentation arcs
            ctx.strokeStyle = "rgba(0, 0, 0, 0.34)";
            ctx.lineWidth = 0.5 * s;
            for (const f of [-0.32, 0.08, 0.46]) {
                const segX = gx + grx * f;
                const segH = Math.sqrt(Math.max(0.05, 1 - f * f)) * gry * 0.92;
                ctx.beginPath();
                ctx.moveTo(segX, -segH);
                ctx.lineTo(segX, segH);
                ctx.stroke();
            }

            // Camponotus pennsylvanicus signature silvery-golden pubescence hair bands!
            if (!isRaider && sp.goldenSetae) {
                ctx.strokeStyle = "rgba(225, 208, 152, 0.58)";
                ctx.lineWidth = 0.72 * s;
                for (const f of [-0.38, 0.0, 0.38]) {
                    const segX = gx + grx * f;
                    const segH = Math.sqrt(Math.max(0.05, 1 - f * f)) * gry * 0.84;
                    ctx.beginPath();
                    ctx.moveTo(segX, -segH);
                    ctx.lineTo(segX, segH);
                    ctx.stroke();
                }
            }

            // Specular chitin highlight (strong on glossy Fire/Carpenter, soft matte on Leafcutter)
            ctx.fillStyle = sp.gasterSheen;
            ctx.beginPath();
            ctx.ellipse(gx + 0.15 * s, -gry * 0.38, grx * 0.46, gry * 0.22, -0.1, 0, Math.PI * 2);
            ctx.fill();

            // Sharp defensive stinger tip (Solenopsis & Pogonomyrmex) flashed in combat/alarm!
            if (!isRaider && sp.hasStinger && (gasterRaised || opts.alert)) {
                ctx.strokeStyle = "#f2e5b8";
                ctx.lineWidth = 0.7 * s;
                ctx.beginPath();
                ctx.moveTo(gx - grx * 0.92, 0);
                ctx.lineTo(gx - grx - 1.3 * s, 0);
                ctx.stroke();
            }
        }

        // 6. Head Capsule (Bilobed heart-head on Atta & Camponotus Majors, boxy on Harvester!)
        const hx = 2.15 * s;
        let headRx = m.headRx * s;
        let headRy = m.headRy * s;
        if (isMajor) {
            headRx *= 1.34;
            headRy *= 1.46;
        } else if (isMedia) {
            headRx *= 1.08;
            headRy *= 1.12;
        } else if (isMinim) {
            headRx *= 0.88;
            headRy *= 0.88;
        }

        const hdGrad = ctx.createRadialGradient(hx + 0.25 * headRx, -0.3 * headRy, 0.1 * s, hx, 0, headRx * 1.15);
        hdGrad.addColorStop(0, gloss > 0.4 ? "#ffffff22" : headCol);
        hdGrad.addColorStop(0.4, headCol);
        hdGrad.addColorStop(1, headShade);
        ctx.fillStyle = hdGrad;

        if (isMajor && !isRaider && m.bilobedMajorHead) {
            // Iconic colossal heart-shaped / bilobed soldier head (Atta cephalotes & Camponotus Major!)
            ctx.beginPath();
            ctx.ellipse(hx - 0.15 * headRx, -0.44 * headRy, headRx * 0.95, headRy * 0.62, -0.12, 0, Math.PI * 2);
            ctx.ellipse(hx - 0.15 * headRx,  0.44 * headRy, headRx * 0.95, headRy * 0.62,  0.12, 0, Math.PI * 2);
            ctx.fill();
            // Occipital corner spines on Atta Major Soldiers
            if (sp.attaSpines) {
                ctx.strokeStyle = headShade;
                ctx.lineWidth = 0.7 * s;
                ctx.beginPath();
                ctx.moveTo(hx - headRx * 0.85, -headRy * 0.72); ctx.lineTo(hx - headRx * 1.3, -headRy * 1.05);
                ctx.moveTo(hx - headRx * 0.85,  headRy * 0.72); ctx.lineTo(hx - headRx * 1.3,  headRy * 1.05);
                ctx.stroke();
            }
        } else {
            ctx.beginPath();
            ctx.ellipse(hx, 0, headRx, headRy, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // Pogonomyrmex golden psammophore (sand-carrying chin beard)
        if (!isRaider && sp.hasBeard) {
            ctx.strokeStyle = "rgba(242, 204, 138, 0.85)";
            ctx.lineWidth = 0.62 * s;
            for (const bx of [-0.25, 0.08, 0.42]) {
                ctx.beginPath();
                ctx.moveTo(hx + bx * headRx, 0.72 * headRy);
                ctx.quadraticCurveTo(hx + (bx + 0.3) * headRx, 1.48 * headRy, hx + (bx + 0.55) * headRx, 1.62 * headRy);
                ctx.stroke();
            }
        }

        // Compound Eyes (oversized glossy black eyes on nocturnal Myrmecocystus!)
        const eyeR = (isQueen ? m.eyeSize * 1.2 : m.eyeSize) * s;
        ctx.fillStyle = "#080707";
        ctx.beginPath();
        ctx.arc(hx + 0.24 * headRx, -0.58 * headRy, eyeR, 0, Math.PI * 2);
        ctx.arc(hx + 0.24 * headRx,  0.58 * headRy, eyeR, 0, Math.PI * 2);
        ctx.fill();
        if (sp.bigNightEyes || isQueen) {
            ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
            ctx.beginPath();
            ctx.arc(hx + 0.24 * headRx + eyeR * 0.25, -0.58 * headRy - eyeR * 0.25, eyeR * 0.28, 0, Math.PI * 2);
            ctx.arc(hx + 0.24 * headRx + eyeR * 0.25,  0.58 * headRy - eyeR * 0.25, eyeR * 0.28, 0, Math.PI * 2);
            ctx.fill();
        }

        // Heavy Curved Mandibles (giant shearing pincers on Majors & Atta!)
        const mandLen = (isMajor ? 1.85 : (sp.attaSpines ? 1.45 : 0.96)) * s;
        ctx.strokeStyle = isMajor ? "#170b07" : "#21130c";
        ctx.lineWidth = Math.max(0.50, (isMajor ? 1.05 : 0.62) * s);
        ctx.beginPath();
        ctx.moveTo(hx + headRx * 0.72, -0.42 * headRy);
        ctx.quadraticCurveTo(hx + headRx + mandLen * 0.65, -0.78 * headRy, hx + headRx + mandLen, -0.10 * headRy);
        ctx.moveTo(hx + headRx * 0.72,  0.42 * headRy);
        ctx.quadraticCurveTo(hx + headRx + mandLen * 0.65,  0.78 * headRy, hx + headRx + mandLen,  0.10 * headRy);
        ctx.stroke();

        // Realistic Geniculate (Elbowed) Antennae: close frontal insertion, hair-thin scape + finer curved funiculus
        // Majors & Queens keep proportionally shorter antennae relative to their enlarged heads
        const antScale = isMajor ? s * 0.76 : (isQueen ? s * 0.80 : s);
        const aL = m.antLen * antScale;
        const twitch = isMoving ? Math.sin(simTime * 0.26 + seedPhase) * 0.14 : Math.sin(simTime * 0.08 + seedPhase) * 0.05;
        const baseX = hx + headRx * 0.42;

        ctx.save();
        ctx.globalAlpha = 0.88;
        for (const side of [-1, 1]) {
            const baseY = side * headRy * 0.18;
            // Scape (first rigid segment angled gently forward-outward)
            const elbowX = baseX + (0.62 * aL) + headRx * 0.18;
            const elbowY = baseY + side * (0.44 * aL + headRy * 0.14);
            // Funiculus (finer segmented feeler curving forward & subtly tapering)
            const midX = elbowX + (0.40 * aL);
            const midY = elbowY + side * (0.14 + twitch * 0.4) * aL;
            const tipX = elbowX + (0.76 + twitch * side * 0.35) * aL;
            const tipY = elbowY + side * (0.18 - twitch * 0.25) * aL;

            // Hair-thin scape
            ctx.strokeStyle = legCol;
            ctx.lineWidth = Math.max(0.28, 0.34 * antScale);
            ctx.beginPath();
            ctx.moveTo(baseX, baseY);
            ctx.lineTo(elbowX, elbowY);
            ctx.stroke();

            // Even finer curved funiculus (slightly lighter sensory tip)
            ctx.strokeStyle = tarsiCol;
            ctx.lineWidth = Math.max(0.22, 0.25 * antScale);
            ctx.beginPath();
            ctx.moveTo(elbowX, elbowY);
            ctx.quadraticCurveTo(midX, midY, tipX, tipY);
            ctx.stroke();
        }
        ctx.restore();

        // 7. Species-Authentic Cargo Sprites (Leaves + Hitchhiking Minim, Striated Seeds, Honeydew/Nectar Droplet, Silky Cocoon!)
        if (carrying === "food") {
            const cx = hx + headRx + 1.0 * s;
            if (sp.usesFungus) {
                // Scalloped bright-green rainforest leaf crescent held high like a sail w/ center vein!
                ctx.save();
                ctx.translate(cx - 0.6 * s, -3.5 * s);
                ctx.rotate(-0.28);
                ctx.fillStyle = "#52d94e";
                ctx.beginPath();
                ctx.ellipse(0, 0, 4.3 * s, 2.5 * s, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = "#2b7a29";
                ctx.lineWidth = 0.65;
                ctx.beginPath();
                ctx.moveTo(-3.6 * s, 0); ctx.lineTo(3.6 * s, 0);
                ctx.stroke();
                // Real Atta cephalotes behavior: tiny Minim hitchhiker perched atop the leaf to guard against phorid flies!
                if (hitchhiker) {
                    ctx.fillStyle = sp.headColor;
                    ctx.beginPath();
                    ctx.arc(-0.9 * s, -1.5 * s, 0.75 * s, 0, Math.PI * 2);
                    ctx.arc( 0.2 * s, -1.7 * s, 0.62 * s, 0, Math.PI * 2);
                    ctx.arc( 1.1 * s, -1.6 * s, 0.68 * s, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            } else if (sp.hasBeard) {
                // Harvester oval golden striated grass seed tucked in mandibles/psammophore
                ctx.fillStyle = "#e8cb68";
                ctx.beginPath();
                ctx.ellipse(cx, 0, 2.3 * s, 1.35 * s, 0.15, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = "#947126";
                ctx.lineWidth = 0.45;
                ctx.beginPath();
                ctx.moveTo(cx - 1.4 * s, 0); ctx.lineTo(cx + 1.4 * s, 0);
                ctx.stroke();
            } else {
                // Translucent glistening honeydew / nectar droplet held forward between mandibles
                ctx.fillStyle = sp.foodColor;
                ctx.beginPath();
                ctx.arc(cx, 0, 1.65 * s, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "rgba(255,255,255,0.72)";
                ctx.beginPath();
                ctx.arc(cx - 0.45 * s, -0.45 * s, 0.5 * s, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (carrying === "dirt") {
            // Faceted soil clod or pale wood-shaving frass pellet for Carpenter
            ctx.fillStyle = sp.nestType === "wood_log" ? "#dec08e" : "#a87e55";
            ctx.beginPath();
            ctx.moveTo(hx + headRx + 0.3 * s, -0.9 * s);
            ctx.lineTo(hx + headRx + 2.1 * s, -0.4 * s);
            ctx.lineTo(hx + headRx + 1.7 * s, 1.0 * s);
            ctx.lineTo(hx + headRx + 0.1 * s, 0.7 * s);
            ctx.closePath();
            ctx.fill();
        } else if (carrying === "waste") {
            ctx.fillStyle = "#7a746c";
            ctx.beginPath();
            ctx.arc(hx + headRx + 0.9 * s, 0, 1.3 * s, 0, Math.PI * 2);
            ctx.fill();
        } else if (carrying === "pupa") {
            const pxC = hx + headRx + 1.6 * s;
            if (sp.spinsCocoons) {
                // Silky woven tan cocoon with dark meconium spot at pole
                ctx.fillStyle = "#cfb07e";
                ctx.beginPath();
                ctx.ellipse(pxC, 0, 2.5 * s, 1.45 * s, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "rgba(85, 58, 30, 0.55)";
                ctx.beginPath();
                ctx.arc(pxC - 1.5 * s, 0, 0.48 * s, 0, Math.PI * 2);
                ctx.fill();
            } else {
                // Naked folded cream pupa
                ctx.fillStyle = "#efe0bc";
                ctx.beginPath();
                ctx.ellipse(pxC, 0, 2.2 * s, 1.25 * s, 0.1, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#1c1814";
                ctx.beginPath();
                ctx.arc(pxC + 1.0 * s, -0.35 * s, 0.28 * s, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.restore();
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
            // Tiny green aphid bodies + shimmering honeydew pearls!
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
};
