// ⚡ GOOGLE FIREBASE REAL-TIME CLOUD SDK
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyDOcKX5QCK0kleps-H2nLHjnYWERpF57Lk",
  authDomain: "cpleague-113ce.firebaseapp.com",
  projectId: "cpleague-113ce",
  storageBucket: "cpleague-113ce.firebasestorage.app",
  messagingSenderId: "960306743450",
  appId: "1:960306743450:web:2fd5863a69f54b9422b723"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const ADMIN_CREDENTIALS = { username: "ShauryaAdmin", password: "CPL_D405_Secure" };

const DEFAULT_AUDIO_PATHS = {
    ambient: "audio/ambient-casino.mp3",
    shuffle: "audio/sfx-shuffle.mp3",
    vsclash: "audio/sfx-cardslap.mp3",
    kot: "audio/sfx-kot.mp3",
    champion: "audio/sfx-champion.mp3",
    flip: "audio/sfx-flip.mp3",
    notif_default: "audio/notif-default.mp3",
    notif_winner: "audio/notif-winner.mp3"
};

let state = {
    activeTournament: { stage: "inactive", currentMatchIndex: 0, fixtures: [], table: {}, stats: {}, format: "pure_league" },
    config: {
        matchesPerH2H: 2,
        websiteLogo: "",
        audioPaths: { ...DEFAULT_AUDIO_PATHS }
    },
    franchises: {
        "T1": { name: "Prayagraj ke Badshah", logo: "👑", active: true, soundKey: "royal", customAudio: "" },
        "T2": { name: "Haryanvi", logo: "⚔", active: true, soundKey: "sword", customAudio: "" },
        "T3": { name: "Chaar Goli Gand Kholi", logo: "🔫", active: true, soundKey: "gunfire", customAudio: "" },
        "T4": { name: "Ghaziabaddy", logo: "🤖", active: true, soundKey: "kiss", customAudio: "" }
    },
    history: [],
    latestNotification: null
};

let soundEnabled = true;
let ambientEnabled = false;
let audioUnlocked = false;
let sfxChannelToggle = 1;
let isSubmittingScore = false;
let cocBannerTimeout = null;
let initialNotifSyncDone = false;

// Procedural Casino Lounge Ambience state (fallback when ambient-casino.mp3 is missing)
let ambientSynthNodes = null;
let ambientChimeTimer = null;

const SOUND_KEYS = [
    { key: "royal", name: "Royal Fanfare" }, { key: "sword", name: "Sword Clash" },
    { key: "gunfire", name: "Gunfire Burst" }, { key: "kiss", name: "Smooch/Pop" },
    { key: "drum", name: "War Drum" }, { key: "roar", name: "Beast Roar" },
    { key: "chime", name: "Magic Chime" }, { key: "thunder", name: "Thunder Crash" }
];

// Authentic Playing card ranking sequence
const rankCards = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];

let celebrationTimeout, fwCanvas, fwCtx, fwParticles = [], fwAnimationId, isConfettiMode = false, activeFwContainer = null;
let audioCtx = null;

// ==============================================================
// 🔔 CAPACITOR NATIVE ANDROID & CLASH-OF-CLANS NOTIFICATION ENGINE
// ==============================================================
async function initNativeNotificationChannels() {
    try {
        const LocalNotifications = window.Capacitor?.Plugins?.LocalNotifications;
        if (LocalNotifications) {
            await LocalNotifications.requestPermissions();

            // Channel 1: Default Match, Tournament Start, Next Match & Tie-Breaker Alerts
            await LocalNotifications.createChannel({
                id: 'cpl_default_channel',
                name: 'CPL Match & Battle Alerts',
                description: 'Live alerts for tournament starts, match scores, next fixtures, and tie-breakers',
                importance: 5,
                visibility: 1,
                sound: 'notif_default.mp3',
                vibration: true,
                lights: true,
                lightColor: '#D4AF37'
            });

            // Channel 2: Dedicated Winner / Champion Coronation Alert
            await LocalNotifications.createChannel({
                id: 'cpl_champion_channel',
                name: 'CPL Champion Coronation',
                description: 'Royal fanfare alerts when a Tournament Champion is crowned',
                importance: 5,
                visibility: 1,
                sound: 'notif_winner.mp3',
                vibration: true,
                lights: true,
                lightColor: '#FFE066'
            });
        } else if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission().catch(() => {});
        }
    } catch (e) {
        console.warn("Notification channel setup skipped:", e);
    }
}

function createNotificationPayload(type, title, body, icon = "⚔️", isWinner = false) {
    return {
        id: Date.now(),
        type: type,
        title: title,
        body: body,
        icon: icon,
        isWinner: isWinner,
        timestamp: Date.now()
    };
}

function showInAppCocBanner(notif) {
    const banner = document.getElementById("coc-alert-banner");
    if (!banner) return;
    document.getElementById("coc-banner-icon").innerText = notif.icon || (notif.isWinner ? "👑" : "⚔️");
    document.getElementById("coc-banner-title").innerText = notif.title;
    document.getElementById("coc-banner-body").innerText = notif.body;
    banner.classList.toggle("champ-alert", Boolean(notif.isWinner));
    banner.classList.remove("hidden-view");

    // Re-trigger drop animation
    banner.style.animation = 'none';
    void banner.offsetWidth;
    banner.style.animation = '';

    clearTimeout(cocBannerTimeout);
    cocBannerTimeout = setTimeout(() => {
        banner.classList.add("hidden-view");
    }, 7500);
}

window.dismissCocBanner = function() {
    const banner = document.getElementById("coc-alert-banner");
    if (banner) banner.classList.add("hidden-view");
};

async function triggerDeviceNotification(notif) {
    if (!notif || !notif.id) return;

    // 1. Show In-App Clash of Clans Banner & Play Dedicated Notification Sound
    showInAppCocBanner(notif);
    playLocalSound(notif.isWinner ? "notif_winner" : "notif_default");

    // 2. Fire Native Android Notification via Capacitor LocalNotifications
    try {
        const LocalNotifications = window.Capacitor?.Plugins?.LocalNotifications;
        if (LocalNotifications) {
            await LocalNotifications.schedule({
                notifications: [{
                    id: Math.floor((notif.id % 2147483000) + 1),
                    title: notif.title,
                    body: notif.body,
                    channelId: notif.isWinner ? 'cpl_champion_channel' : 'cpl_default_channel',
                    sound: notif.isWinner ? 'notif_winner.mp3' : 'notif_default.mp3',
                    smallIcon: 'ic_launcher',
                    largeBody: notif.body,
                    summaryText: notif.isWinner ? '🏆 CPL Hall of Fame' : '♠️ Cards Premier League'
                }]
            });
            return;
        }
    } catch (e) {
        console.warn("Capacitor notification fallback to Web API:", e);
    }

    // 3. Fallback to Web Notification API on browsers
    if ('Notification' in window && Notification.permission === 'granted') {
        try {
            new Notification(notif.title, {
                body: notif.body,
                icon: 'icon-192.png'
            });
        } catch (e) {}
    }
}

window.sendCustomBroadcastAlert = function() {
    const input = document.getElementById("custom-alert-msg");
    const msg = input ? input.value.trim() : "";
    if (!msg) {
        alert("Please enter a broadcast message first.");
        return;
    }
    state.latestNotification = createNotificationPayload(
        "custom_broadcast",
        "📣 DEALER DECREE — CPL ARENA!",
        msg,
        "📣",
        false
    );
    saveDataState();
    input.value = "";
    alert("✅ Clash-of-Clans Broadcast sent to all connected devices!");
};

// ==============================================================
// 🪙 3D MULTI-COLOR LUXURY CASINO POKER CHIPS & BOKEH ENGINE
// ==============================================================
let bgChipsCanvas = null;
let bgChipsCtx = null;
let bgChipsList = [];
let bgGoldDustList = [];
let bgBokehList = [];
let bgChipsAnimId = null;
let bgPointer = { x: -9999, y: -9999 };
const CHIP_EMBLEMS = ['♠', '♥', '♣', '♦', '👑'];

const CHIP_PALETTES = {
    gold: {
        rimFill: '#4A3709',
        rimStroke: '#D4AF37',
        gradStops: ['#FFF099', '#D4AF37', '#9A7617', '#3D2D05'],
        outerRing: '#FFE066',
        notchColor: '#0B0904',
        inlayFill: '#0B0905',
        innerDash: '#D4AF37',
        emblemColor: '#FFE066',
        glowColor: 'rgba(212, 175, 55, 0.35)'
    },
    crimsonRed: {
        rimFill: '#450A0A',
        rimStroke: '#D4AF37',
        gradStops: ['#FF6B6B', '#C81E1E', '#7F1D1D', '#2A0404'],
        outerRing: '#FFE066',
        notchColor: '#F5E6C8',
        inlayFill: '#140404',
        innerDash: '#D4AF37',
        emblemColor: '#FFE066',
        glowColor: 'rgba(217, 56, 58, 0.38)'
    },
    burgundyRed: {
        rimFill: '#3B0718',
        rimStroke: '#AA8A29',
        gradStops: ['#F43F5E', '#9F1239', '#500724', '#1F020D'],
        outerRing: '#D4AF37',
        notchColor: '#120307',
        inlayFill: '#0D0407',
        innerDash: '#FFE066',
        emblemColor: '#FFE066',
        glowColor: 'rgba(190, 18, 60, 0.35)'
    },
    sapphireBlue: {
        rimFill: '#081C3A',
        rimStroke: '#D4AF37',
        gradStops: ['#60A5FA', '#1D4ED8', '#1E3A8A', '#07112B'],
        outerRing: '#FFE066',
        notchColor: '#F5E6C8',
        inlayFill: '#050B1A',
        innerDash: '#D4AF37',
        emblemColor: '#FFE066',
        glowColor: 'rgba(59, 130, 246, 0.38)'
    },
    midnightBlue: {
        rimFill: '#061527',
        rimStroke: '#AA8A29',
        gradStops: ['#38BDF8', '#0369A1', '#0F2942', '#030914'],
        outerRing: '#D4AF37',
        notchColor: '#060D17',
        inlayFill: '#040912',
        innerDash: '#FFE066',
        emblemColor: '#FFE066',
        glowColor: 'rgba(14, 116, 144, 0.35)'
    }
};

function pickChipPaletteKey(index, total) {
    if (index === 0 || index === 1) return 'crimsonRed';
    if (index === 2 || index === 3) return 'burgundyRed';
    if (index === 4 || index === 5) return 'sapphireBlue';
    if (index === 6 || index === 7) return 'midnightBlue';
    const roll = Math.random();
    if (roll < 0.46) return 'gold';
    if (roll < 0.60) return 'crimsonRed';
    if (roll < 0.73) return 'burgundyRed';
    if (roll < 0.87) return 'sapphireBlue';
    return 'midnightBlue';
}

function createPokerChip(w, h, randomizeY = false, forcedPalette = null, forcedLayer = null) {
    const layerRoll = forcedLayer !== null ? forcedLayer : (Math.random() < 0.28 ? 2 : (Math.random() < 0.65 ? 1 : 0));
    let radius, vy, alpha;

    if (layerRoll === 2) {
        radius = Math.random() * 14 + 38;
        vy = Math.random() * 0.48 + 0.44;
        alpha = Math.random() * 0.16 + 0.42;
    } else if (layerRoll === 1) {
        radius = Math.random() * 12 + 25;
        vy = Math.random() * 0.36 + 0.28;
        alpha = Math.random() * 0.14 + 0.28;
    } else {
        radius = Math.random() * 8 + 16;
        vy = Math.random() * 0.24 + 0.16;
        alpha = Math.random() * 0.10 + 0.16;
    }

    const paletteKey = forcedPalette || pickChipPaletteKey(-1, 0);

    return {
        x: Math.random() * w,
        y: randomizeY ? (Math.random() * (h + 180) - 90) : (-radius * 2 - Math.random() * 140),
        radius: radius,
        vy: vy,
        vx: 0,
        swayAmp: Math.random() * 0.55 + 0.18,
        swaySpeed: Math.random() * 0.012 + 0.005,
        swayPhase: Math.random() * Math.PI * 2,
        rotZ: Math.random() * Math.PI * 2,
        rotZSpeed: (Math.random() - 0.5) * 0.014,
        tilt: Math.random() * Math.PI * 2,
        tiltSpeed: Math.random() * 0.018 + 0.007,
        alpha: alpha,
        emblem: CHIP_EMBLEMS[Math.floor(Math.random() * CHIP_EMBLEMS.length)],
        paletteKey: paletteKey,
        layer: layerRoll
    };
}

function createGoldDust(w, h, randomizeY = false) {
    const dustColors = ['#FFE066', '#D4AF37', '#FF6B6B', '#60A5FA'];
    const colorPick = Math.random() < 0.72 ? dustColors[Math.floor(Math.random() * 2)] : dustColors[Math.floor(Math.random() * 4)];
    return {
        x: Math.random() * w,
        y: randomizeY ? Math.random() * h : (h + 10),
        size: Math.random() * 2.1 + 0.7,
        vy: -(Math.random() * 0.30 + 0.10),
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: Math.random() * 0.02 + 0.008,
        alpha: Math.random() * 0.42 + 0.12,
        color: colorPick
    };
}

function createBokehOrb(w, h) {
    const orbTypes = [
        'rgba(212, 175, 55, 0.045)',
        'rgba(185, 28, 28, 0.04)',
        'rgba(29, 78, 216, 0.045)'
    ];
    return {
        x: Math.random() * w,
        y: Math.random() * h,
        radius: Math.random() * 140 + 110,
        vx: (Math.random() - 0.5) * 0.18,
        vy: (Math.random() - 0.5) * 0.18,
        color: orbTypes[Math.floor(Math.random() * orbTypes.length)]
    };
}

function drawSinglePokerChip(ctx, chip) {
    const pal = CHIP_PALETTES[chip.paletteKey] || CHIP_PALETTES.gold;

    ctx.save();
    ctx.translate(chip.x, chip.y);
    ctx.rotate(chip.rotZ);
    ctx.globalAlpha = chip.alpha;

    const r = chip.radius;
    const cosTilt = Math.cos(chip.tilt);
    const sinTilt = Math.sin(chip.tilt);
    const scaleY = Math.max(0.15, Math.abs(cosTilt));
    const rimThickness = Math.max(2.5, Math.abs(sinTilt) * (r * 0.28));

    if (chip.layer >= 1) {
        ctx.shadowColor = pal.glowColor;
        ctx.shadowBlur = chip.layer === 2 ? 16 : 8;
    }

    const rimDir = sinTilt >= 0 ? 1 : -1;
    ctx.fillStyle = pal.rimFill;
    ctx.beginPath();
    ctx.ellipse(0, rimDir * rimThickness, r, r * scaleY, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = pal.rimStroke;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.scale(1, scaleY);

    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, pal.gradStops[0]);
    grad.addColorStop(0.32, pal.gradStops[1]);
    grad.addColorStop(0.72, pal.gradStops[2]);
    grad.addColorStop(1, pal.gradStops[3]);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 1.6;
    ctx.strokeStyle = pal.outerRing;
    ctx.stroke();

    const notchCount = 8;
    ctx.lineWidth = r * 0.22;
    ctx.strokeStyle = pal.notchColor;
    for (let i = 0; i < notchCount; i++) {
        const startAngle = (i * Math.PI * 2) / notchCount - 0.13;
        const endAngle = startAngle + 0.26;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.87, startAngle, endAngle);
        ctx.stroke();

        if (r >= 24) {
            const midAngle = startAngle + (Math.PI / notchCount);
            const dotX = Math.cos(midAngle) * (r * 0.86);
            const dotY = Math.sin(midAngle) * (r * 0.86);
            ctx.fillStyle = pal.outerRing;
            ctx.beginPath();
            ctx.arc(dotX, dotY, r * 0.045, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    ctx.fillStyle = pal.inlayFill;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = pal.rimStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = pal.innerDash;
    ctx.lineWidth = 1.15;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = pal.emblemColor;
    ctx.font = `700 ${Math.round(r * 0.60)}px "Cinzel", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chip.emblem, 0, r * 0.04);

    const glintIntensity = Math.max(0, cosTilt);
    if (glintIntensity > 0.32) {
        const sheen = ctx.createLinearGradient(-r, -r, r * 0.5, r * 0.5);
        sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
        sheen.addColorStop(0.5, `rgba(255, 245, 200, ${(glintIntensity - 0.32) * 0.42})`);
        sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = sheen;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

function animateBackgroundPokerChips() {
    if (!bgChipsCtx || !bgChipsCanvas) return;

    if (!document.hidden) {
        const w = bgChipsCanvas.width;
        const h = bgChipsCanvas.height;
        bgChipsCtx.clearRect(0, 0, w, h);

        for (let i = 0; i < bgBokehList.length; i++) {
            let orb = bgBokehList[i];
            orb.x += orb.vx;
            orb.y += orb.vy;
            if (orb.x < -orb.radius) orb.x = w + orb.radius;
            if (orb.x > w + orb.radius) orb.x = -orb.radius;
            if (orb.y < -orb.radius) orb.y = h + orb.radius;
            if (orb.y > h + orb.radius) orb.y = -orb.radius;

            const rg = bgChipsCtx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.radius);
            rg.addColorStop(0, orb.color);
            rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            bgChipsCtx.fillStyle = rg;
            bgChipsCtx.beginPath();
            bgChipsCtx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
            bgChipsCtx.fill();
        }

        for (let i = 0; i < bgGoldDustList.length; i++) {
            let d = bgGoldDustList[i];
            d.swayPhase += d.swaySpeed;
            d.x += Math.sin(d.swayPhase) * 0.28;
            d.y += d.vy;

            if (d.y < -10) {
                Object.assign(d, createGoldDust(w, h, false));
            }

            bgChipsCtx.save();
            bgChipsCtx.globalAlpha = d.alpha * (0.6 + 0.4 * Math.sin(d.swayPhase * 2));
            bgChipsCtx.fillStyle = d.color;
            bgChipsCtx.shadowColor = d.color;
            bgChipsCtx.shadowBlur = 6;
            bgChipsCtx.beginPath();
            bgChipsCtx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
            bgChipsCtx.fill();
            bgChipsCtx.restore();
        }

        for (let i = 0; i < bgChipsList.length; i++) {
            let c = bgChipsList[i];
            c.swayPhase += c.swaySpeed;
            c.rotZ += c.rotZSpeed;
            c.tilt += c.tiltSpeed;

            const dx = c.x - bgPointer.x;
            const dy = c.y - bgPointer.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 22000 && distSq > 1) {
                const force = (1 - distSq / 22000) * 0.09;
                c.vx += (dx / Math.sqrt(distSq)) * force;
            }
            c.vx *= 0.96;

            c.x += Math.sin(c.swayPhase) * c.swayAmp + c.vx;
            c.y += c.vy;

            if (c.y > h + c.radius * 2 + 25) {
                const keepPalette = c.paletteKey;
                const keepLayer = c.layer;
                Object.assign(c, createPokerChip(w, h, false, keepPalette, keepLayer));
            }
            if (c.x < -c.radius * 2) c.x = w + c.radius;
            if (c.x > w + c.radius * 2) c.x = -c.radius;

            drawSinglePokerChip(bgChipsCtx, c);
        }
    }

    bgChipsAnimId = requestAnimationFrame(animateBackgroundPokerChips);
}

function initBackgroundPokerChips() {
    bgChipsCanvas = document.getElementById("bg-chips-canvas");
    if (!bgChipsCanvas) return;
    bgChipsCtx = bgChipsCanvas.getContext("2d");

    let prevW = window.innerWidth;
    let prevH = window.innerHeight;
    bgChipsCanvas.width = prevW;
    bgChipsCanvas.height = prevH;

    const resizeBgCanvas = () => {
        if (!bgChipsCanvas) return;
        const newW = window.innerWidth;
        const newH = window.innerHeight;
        if (prevW > 0 && prevH > 0) {
            const ratioX = newW / prevW;
            const ratioY = newH / prevH;
            bgChipsList.forEach(c => { c.x *= ratioX; c.y *= ratioY; });
            bgGoldDustList.forEach(d => { d.x *= ratioX; d.y *= ratioY; });
            bgBokehList.forEach(o => { o.x *= ratioX; o.y *= ratioY; });
        }
        bgChipsCanvas.width = newW;
        bgChipsCanvas.height = newH;
        prevW = newW;
        prevH = newH;
    };

    const isMobile = window.innerWidth < 768;
    const chipCount = isMobile ? 28 : 48;
    const dustCount = isMobile ? 30 : 52;
    const bokehCount = isMobile ? 5 : 8;

    bgChipsList = [];
    bgGoldDustList = [];
    bgBokehList = [];

    for (let i = 0; i < chipCount; i++) {
        const palKey = pickChipPaletteKey(i, chipCount);
        const forcedLayer = i < 8 ? (i % 2 === 0 ? 2 : 1) : null;
        bgChipsList.push(createPokerChip(bgChipsCanvas.width, bgChipsCanvas.height, true, palKey, forcedLayer));
    }
    bgChipsList.sort((a, b) => a.layer - b.layer);

    for (let i = 0; i < dustCount; i++) {
        bgGoldDustList.push(createGoldDust(bgChipsCanvas.width, bgChipsCanvas.height, true));
    }

    for (let i = 0; i < bokehCount; i++) {
        bgBokehList.push(createBokehOrb(bgChipsCanvas.width, bgChipsCanvas.height));
    }

    window.addEventListener("resize", resizeBgCanvas, { passive: true });
    window.addEventListener("mousemove", (e) => {
        bgPointer.x = e.clientX;
        bgPointer.y = e.clientY;
    }, { passive: true });
    window.addEventListener("touchmove", (e) => {
        if (e.touches && e.touches[0]) {
            bgPointer.x = e.touches[0].clientX;
            bgPointer.y = e.touches[0].clientY;
        }
    }, { passive: true });
    window.addEventListener("touchend", () => {
        bgPointer.x = -9999;
        bgPointer.y = -9999;
    }, { passive: true });

    if (bgChipsAnimId) cancelAnimationFrame(bgChipsAnimId);
    animateBackgroundPokerChips();
}

// Smart helper: resolves "pkb.mp3" -> "audio/pkb.mp3", keeps "audio/..." or "https://..." intact
function resolveAudioPath(customInput, fallbackPath) {
    if (!customInput || !String(customInput).trim()) return fallbackPath;
    let raw = String(customInput).trim();
    if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('/') || raw.startsWith('audio/')) {
        return raw;
    }
    return `audio/${raw}`;
}

window.getLogoHTML = function(logoData, sizeClass = 'logo-sm') {
    if (!logoData) return `<span class="team-logo-emoji ${sizeClass}">🛡️</span>`;
    
    let trimmed = String(logoData).trim();
    let isImage = trimmed.startsWith('http') || 
                  trimmed.startsWith('data:image') || 
                  trimmed.includes('/') ||
                  /\.(jpeg|jpg|gif|png|svg|webp)$/i.test(trimmed);

    if (isImage) {
        let cleanUrl = trimmed.replace(/"/g, '&quot;');
        return `<img src="${cleanUrl}" class="team-logo-img ${sizeClass}" alt="logo" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null; this.outerHTML='<span class=\\'team-logo-emoji ${sizeClass}\\'>🛡️</span>';" />`;
    }
    return `<span class="team-logo-emoji ${sizeClass}">${trimmed}</span>`;
};

window.getRankHTML = function(idx) {
    let val = rankCards[idx] || (idx + 1);
    let isRed = ['K', 'J', '9', '7', '5', '3'].includes(val);
    let suit = isRed ? '♥' : '♠';
    let colorClass = isRed ? 'red-suit' : 'black-suit';
    return `<div class="rank-card-mini ${colorClass}" data-suit="${suit}">${val}</div>`;
};

// ==============================================================
// 🔊 UPGRADED MULTI-CHANNEL, CUSTOM FILE & SYNTH AUDIO ENGINE
// ==============================================================
function getAudioContext() {
    if (!audioCtx) {
        try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } 
        catch(e) { return null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
    return audioCtx;
}

function unlockAudioEngine() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    getAudioContext();
    if (ambientEnabled && soundEnabled) {
        startAmbientAudio();
    }
}
['click', 'touchstart', 'keydown'].forEach(evt => {
    document.body.addEventListener(evt, unlockAudioEngine, { once: true, passive: true });
});

function startProceduralCasinoAmbience() {
    stopProceduralCasinoAmbience();
    const ctx = getAudioContext();
    if (!ctx || !ambientEnabled || !soundEnabled) return;

    try {
        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.01, ctx.currentTime);
        masterGain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 1.2);
        masterGain.connect(ctx.destination);

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const osc3 = ctx.createOscillator();
        osc1.type = 'sine';     osc1.frequency.value = 87.31;
        osc2.type = 'triangle'; osc2.frequency.value = 130.81;
        osc3.type = 'sine';     osc3.frequency.value = 220.00;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 320;

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 0.14;
        lfoGain.gain.value = 110;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);

        const padGain = ctx.createGain();
        padGain.gain.value = 0.25;

        osc1.connect(padGain);
        osc2.connect(padGain);
        osc3.connect(padGain);
        padGain.connect(filter);
        filter.connect(masterGain);

        osc1.start();
        osc2.start();
        osc3.start();
        lfo.start();

        ambientSynthNodes = { osc1, osc2, osc3, lfo, masterGain };

        const loungeScale = [523.25, 659.25, 783.99, 880.00, 1046.50];
        ambientChimeTimer = setInterval(() => {
            if (!ambientEnabled || !soundEnabled || !audioCtx) return;
            const now = audioCtx.currentTime;
            const note = loungeScale[Math.floor(Math.random() * loungeScale.length)];
            const cOsc = audioCtx.createOscillator();
            const cGain = audioCtx.createGain();
            cOsc.type = 'sine';
            cOsc.frequency.setValueAtTime(note, now);
            cGain.gain.setValueAtTime(0.001, now);
            cGain.gain.linearRampToValueAtTime(0.035, now + 0.08);
            cGain.gain.exponentialRampToValueAtTime(0.0008, now + 2.4);
            cOsc.connect(cGain);
            cGain.connect(audioCtx.destination);
            cOsc.start(now);
            cOsc.stop(now + 2.5);
        }, 3200);
    } catch (e) {
        console.warn("Procedural ambience fallback skipped:", e);
    }
}

function stopProceduralCasinoAmbience() {
    if (ambientChimeTimer) {
        clearInterval(ambientChimeTimer);
        ambientChimeTimer = null;
    }
    if (ambientSynthNodes) {
        try {
            ambientSynthNodes.osc1.stop();
            ambientSynthNodes.osc2.stop();
            ambientSynthNodes.osc3.stop();
            ambientSynthNodes.lfo.stop();
            ambientSynthNodes.masterGain.disconnect();
        } catch (e) {}
        ambientSynthNodes = null;
    }
}

function startAmbientAudio() {
    if (!ambientEnabled || !soundEnabled) return;
    unlockAudioEngine();
    stopProceduralCasinoAmbience();

    let p = document.getElementById("ambient-player");
    let ambientPath = resolveAudioPath(state.config?.audioPaths?.ambient, DEFAULT_AUDIO_PATHS.ambient);

    if (p) {
        p.pause();
        p.src = ambientPath;
        p.loop = true;
        p.volume = 0.35;
        let playPromise = p.play();
        if (playPromise !== undefined) {
            playPromise.catch(() => {
                startProceduralCasinoAmbience();
            });
        }
    } else {
        startProceduralCasinoAmbience();
    }
}

function stopAmbientAudio() {
    let p = document.getElementById("ambient-player");
    if (p) {
        try { p.pause(); p.currentTime = 0; } catch(e) {}
    }
    stopProceduralCasinoAmbience();
}

window.toggleGlobalSound = function() {
    soundEnabled = !soundEnabled;
    let btn = document.getElementById("sound-btn");
    if (btn) {
        btn.innerText = soundEnabled ? "🔊" : "🔇";
        btn.classList.toggle("sound-on", soundEnabled);
    }
    if (!soundEnabled) {
        stopAllAudio();
        stopAmbientAudio();
    } else {
        unlockAudioEngine();
        if (ambientEnabled) startAmbientAudio();
    }
};

window.toggleAmbientSound = function() {
    ambientEnabled = !ambientEnabled;
    let btn = document.getElementById("ambient-btn");
    if (btn) btn.classList.toggle("ambient-active", ambientEnabled);
    if (ambientEnabled && soundEnabled) {
        startAmbientAudio();
    } else {
        stopAmbientAudio();
    }
};

function stopAllAudio() {
    ['sfx-player-1', 'sfx-player-2', 'bgm-player'].forEach(id => {
        let p = document.getElementById(id);
        if (p) {
            try { p.pause(); p.currentTime = 0; } catch(e) {}
        }
    });
    clearTimeout(celebrationTimeout);
    window.stopFireworks();
}

function playLocalSound(type, keyOverride = null, isTheme = false, customPathOverride = null) {
    if (!soundEnabled) return;
    getAudioContext();

    let teamObj = state.franchises[type] || null;
    let key = keyOverride || (teamObj ? (teamObj.soundKey || "royal") : type);
    let fallbackKey = (["shuffle", "champion", "cardslap", "kot", "flip", "ambient", "notif_default", "notif_winner"].includes(type)) ? type : key;

    let elId = isTheme ? "bgm-player" : `sfx-player-${sfxChannelToggle}`;
    if (!isTheme) sfxChannelToggle = sfxChannelToggle === 1 ? 2 : 1;

    let el = document.getElementById(elId);
    let pathsCfg = state.config?.audioPaths || DEFAULT_AUDIO_PATHS;
    let path = "";

    if (customPathOverride) {
        path = resolveAudioPath(customPathOverride, `audio/sfx-${key}.mp3`);
    } else if (type === "notif_default") {
        path = resolveAudioPath(pathsCfg.notif_default, DEFAULT_AUDIO_PATHS.notif_default);
    } else if (type === "notif_winner") {
        path = resolveAudioPath(pathsCfg.notif_winner, DEFAULT_AUDIO_PATHS.notif_winner);
    } else if (type === "shuffle") {
        path = resolveAudioPath(pathsCfg.shuffle, DEFAULT_AUDIO_PATHS.shuffle);
    } else if (type === "cardslap" || type === "vsclash") {
        path = resolveAudioPath(pathsCfg.vsclash, DEFAULT_AUDIO_PATHS.vsclash);
        fallbackKey = "cardslap";
    } else if (type === "kot") {
        path = resolveAudioPath(pathsCfg.kot, DEFAULT_AUDIO_PATHS.kot);
    } else if (type === "champion") {
        path = resolveAudioPath(pathsCfg.champion, DEFAULT_AUDIO_PATHS.champion);
    } else if (type === "flip") {
        path = resolveAudioPath(pathsCfg.flip, DEFAULT_AUDIO_PATHS.flip);
    } else if (teamObj) {
        if (teamObj.customAudio && String(teamObj.customAudio).trim()) {
            path = resolveAudioPath(teamObj.customAudio, `audio/sfx-${key}.mp3`);
        } else {
            path = isTheme ? `audio/theme-${key}.mp3` : `audio/sfx-${key}.mp3`;
        }
    } else {
        path = isTheme ? `audio/theme-${key}.mp3` : `audio/sfx-${key}.mp3`;
    }

    if (el) {
        try { el.pause(); } catch(e) {}
        el.src = path;
        el.volume = isTheme ? 0.65 : 1.0;
        let playPromise = el.play();
        if (playPromise !== undefined) {
            playPromise.catch((err) => {
                if (err.name !== 'AbortError') {
                    triggerSynthFallback(fallbackKey);
                }
            });
        }
    } else {
        triggerSynthFallback(fallbackKey);
    }
}

window.previewTeamAudio = function(teamId) {
    unlockAudioEngine();
    let soundEl = document.getElementById(`sound-${teamId}`);
    let customEl = document.getElementById(`custom-audio-${teamId}`);
    let selectedKey = soundEl ? soundEl.value : (state.franchises[teamId]?.soundKey || "royal");
    let customVal = customEl ? customEl.value.trim() : (state.franchises[teamId]?.customAudio || "");
    playLocalSound(teamId, selectedKey, false, customVal || null);
};

window.previewTransitionAudio = function(transitionType) {
    unlockAudioEngine();
    const inputMap = {
        notif_default: "aud-notif-default",
        notif_winner: "aud-notif-winner",
        ambient: "aud-ambient",
        shuffle: "aud-shuffle",
        cardslap: "aud-vsclash",
        kot: "aud-kot",
        champion: "aud-champion",
        flip: "aud-flip"
    };
    let inputEl = document.getElementById(inputMap[transitionType]);
    let customVal = inputEl ? inputEl.value.trim() : "";

    if (transitionType === "ambient") {
        if (!ambientEnabled) {
            window.toggleAmbientSound();
        } else {
            if (state.config && state.config.audioPaths && customVal) {
                state.config.audioPaths.ambient = customVal;
            }
            startAmbientAudio();
        }
        return;
    }
    playLocalSound(transitionType, transitionType, false, customVal || null);
};

function createNoiseBuffer(ctx, duration = 0.5) {
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
    }
    return buffer;
}

function triggerSynthFallback(key) {
    const ctx = getAudioContext();
    if (!ctx) return; 
    const t = ctx.currentTime;

    if (key === "notif_winner" || key === "royal" || key === "champion") {
        const notes = (key === "champion" || key === "notif_winner")
            ? [523.25, 659.25, 783.99, 1046.50, 1318.51]
            : [349.23, 440.00, 523.25, 698.46];
        notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t + idx * 0.11);
            gain.gain.setValueAtTime(0.001, t + idx * 0.11);
            gain.gain.linearRampToValueAtTime(0.32, t + idx * 0.11 + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.11 + 0.85);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(t + idx * 0.11); osc.stop(t + idx * 0.11 + 0.9);
        });
    } else if (key === "notif_default") {
        // Clash-of-Clans style crisp war-horn double chime
        [587.33, 880.00].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t + i * 0.12);
            gain.gain.setValueAtTime(0.001, t + i * 0.12);
            gain.gain.linearRampToValueAtTime(0.35, t + i * 0.12 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.45);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(t + i * 0.12); osc.stop(t + i * 0.12 + 0.48);
        });
    } else if (key === "sword") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1800, t);
        osc.frequency.exponentialRampToValueAtTime(420, t + 0.35);
        gain.gain.setValueAtTime(0.4, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.42);
    } else if (key === "gunfire") {
        for (let i = 0; i < 3; i++) {
            const start = t + i * 0.11;
            const noise = ctx.createBufferSource();
            noise.buffer = createNoiseBuffer(ctx, 0.1);
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(900, start);
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.6, start);
            gain.gain.exponentialRampToValueAtTime(0.01, start + 0.09);
            noise.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
            noise.start(start); noise.stop(start + 0.1);
        }
    } else if (key === "kiss") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1400, t);
        osc.frequency.exponentialRampToValueAtTime(320, t + 0.22);
        gain.gain.setValueAtTime(0.01, t);
        gain.gain.linearRampToValueAtTime(0.45, t + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.26);
    } else if (key === "drum") {
        [0, 0.22].forEach((offset, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(idx === 0 ? 110 : 140, t + offset);
            osc.frequency.exponentialRampToValueAtTime(35, t + offset + 0.35);
            gain.gain.setValueAtTime(0.7, t + offset);
            gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.38);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(t + offset); osc.stop(t + offset + 0.4);
        });
    } else if (key === "roar") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(160, t);
        osc.frequency.linearRampToValueAtTime(220, t + 0.2);
        osc.frequency.exponentialRampToValueAtTime(65, t + 0.75);
        gain.gain.setValueAtTime(0.4, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.82);
    } else if (key === "chime") {
        [880, 1174.66, 1318.51, 1760].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t + i * 0.08);
            gain.gain.setValueAtTime(0.25, t + i * 0.08);
            gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.6);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(t + i * 0.08); osc.stop(t + i * 0.08 + 0.65);
        });
    } else if (key === "thunder") {
        const noise = ctx.createBufferSource();
        noise.buffer = createNoiseBuffer(ctx, 0.9);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(350, t);
        filter.frequency.exponentialRampToValueAtTime(60, t + 0.85);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.7, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.88);
        noise.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
        noise.start(t); noise.stop(t + 0.9);
    } else if (key === "kot") {
        for (let i = 0; i < 2; i++) {
            const start = t + i * 0.35;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(440, start);
            osc.frequency.linearRampToValueAtTime(880, start + 0.18);
            osc.frequency.linearRampToValueAtTime(440, start + 0.34);
            gain.gain.setValueAtTime(0.35, start);
            gain.gain.exponentialRampToValueAtTime(0.01, start + 0.34);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(start); osc.stop(start + 0.35);
        }
    } else if (key === "flip") {
        const noise = ctx.createBufferSource();
        noise.buffer = createNoiseBuffer(ctx, 0.14);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(600, t);
        filter.frequency.exponentialRampToValueAtTime(2200, t + 0.12);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.25, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.13);
        noise.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
        noise.start(t); noise.stop(t + 0.14);
    } else if (key === "cardslap") {
        const noise = ctx.createBufferSource();
        noise.buffer = createNoiseBuffer(ctx, 0.08);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.65, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.07);
        noise.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
        noise.start(t); noise.stop(t + 0.08);
    } else if (key === "shuffle") {
        for (let i = 0; i < 10; i++) {
            const start = t + i * 0.07;
            const noise = ctx.createBufferSource();
            noise.buffer = createNoiseBuffer(ctx, 0.045);
            const filter = ctx.createBiquadFilter();
            filter.type = 'highpass';
            filter.frequency.setValueAtTime(1200 + i * 80, start);
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.28, start);
            gain.gain.exponentialRampToValueAtTime(0.01, start + 0.04);
            noise.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
            noise.start(start); noise.stop(start + 0.045);
        }
    }
}

// ==============================================================
// 🎆 FIREWORKS & CONFETTI CANVAS ENGINE
// ==============================================================
function initFireworks(elId) {
    let container = document.getElementById(elId);
    if (!container) return;
    container.innerHTML = '';
    fwCanvas = document.createElement('canvas');
    fwCanvas.width = container.clientWidth || window.innerWidth;
    fwCanvas.height = container.clientHeight || window.innerHeight;
    fwCanvas.style.position = 'absolute';
    fwCanvas.style.top = '0';
    fwCanvas.style.left = '0';
    fwCanvas.style.pointerEvents = 'none';
    container.appendChild(fwCanvas);
    fwCtx = fwCanvas.getContext('2d');
}

function createExplosion(x, y, color) {
    let count = isConfettiMode ? 28 : 75;
    for (let i = 0; i < count; i++) {
        fwParticles.push({
            x: x, y: y, 
            vx: isConfettiMode ? (Math.random() - 0.5) * 9 : (Math.random() - 0.5) * 14, 
            vy: isConfettiMode ? (Math.random() * -5) - 2 : (Math.random() - 0.5) * 14,
            life: Math.random() * 45 + (isConfettiMode ? 110 : 45), 
            color: color, size: Math.random() * 6 + 2.5, 
            rot: Math.random() * 360, rotSpeed: (Math.random() - 0.5) * 12
        });
    }
}

function animateFireworks() {
    if (!fwCtx || !fwCanvas) return;
    fwCtx.clearRect(0, 0, fwCanvas.width, fwCanvas.height);
    let colors = ['#D4AF37', '#FFE066', '#D9383A', '#F5F5F5', '#FF9F1C'];
    
    if (isConfettiMode && Math.random() < 0.16) {
        createExplosion(Math.random() * fwCanvas.width, -10, colors[Math.floor(Math.random() * colors.length)]);
    } else if (!isConfettiMode && Math.random() < 0.09) {
        createExplosion(Math.random() * fwCanvas.width, Math.random() * (fwCanvas.height * 0.6), colors[Math.floor(Math.random() * colors.length)]);
    }

    for (let i = fwParticles.length - 1; i >= 0; i--) {
        let p = fwParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += (isConfettiMode ? 0.05 : 0.15);
        p.life--;
        fwCtx.globalAlpha = Math.max(0, p.life / (isConfettiMode ? 140 : 80));
        fwCtx.fillStyle = p.color; 
        if (isConfettiMode) {
            fwCtx.save();
            fwCtx.translate(p.x, p.y);
            p.rot += p.rotSpeed;
            fwCtx.rotate(p.rot * Math.PI / 180);
            fwCtx.fillRect(-p.size / 2, -p.size, p.size, p.size * 2);
            fwCtx.restore();
        } else {
            fwCtx.beginPath();
            fwCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            fwCtx.fill();
        }
        fwCtx.globalAlpha = 1;
        if (p.life <= 0 || p.y > fwCanvas.height) fwParticles.splice(i, 1);
    }
    fwAnimationId = requestAnimationFrame(animateFireworks);
}

window.startFireworks = function(confetti = false, containerId = null) {
    try {
        isConfettiMode = confetti;
        activeFwContainer = containerId || (isConfettiMode ? "gf-fireworks" : "archive-fireworks");
        let el = document.getElementById(activeFwContainer);
        if (el) el.classList.remove("hidden-view");
        initFireworks(activeFwContainer);
        fwParticles = [];
        if (fwAnimationId) cancelAnimationFrame(fwAnimationId);
        animateFireworks();
    } catch(e) { console.warn("Animation skipped safely:", e); }
};

window.stopFireworks = function() {
    ['archive-fireworks', 'gf-fireworks', 'taunt-confetti'].forEach(id => {
        let el = document.getElementById(id);
        if (el) el.classList.add("hidden-view");
    });
    if (fwAnimationId) cancelAnimationFrame(fwAnimationId);
    if (fwCtx && fwCanvas) fwCtx.clearRect(0, 0, fwCanvas.width, fwCanvas.height);
};

// ==============================================================
// 🔄 REAL-TIME FIREBASE SYNC & ANDROID BACK BUTTON SUPPORT
// ==============================================================
window.addEventListener('popstate', () => {
    const adminModal = document.getElementById("admin-modal");
    const ruleModal = document.getElementById("rulebook-modal");
    const flipCard = document.getElementById("archive-flip-card");
    if (adminModal && !adminModal.classList.contains("hidden-view")) {
        adminModal.classList.add("hidden-view");
    } else if (ruleModal && !ruleModal.classList.contains("hidden-view")) {
        ruleModal.classList.add("hidden-view");
    } else if (flipCard && flipCard.classList.contains("flipped")) {
        flipCard.classList.remove("flipped");
    }
});

window.onload = function() {
    initBackgroundPokerChips();
    initNativeNotificationChannels();

    if (sessionStorage.getItem("cpl_admin") === "true") {
        document.getElementById("auth-view").classList.add("hidden-view");
        document.getElementById("admin-dashboard-view").classList.remove("hidden-view");
    }

    onValue(ref(db, 'cpl_global_data'), (snapshot) => {
        if (snapshot.exists()) {
            let data = snapshot.val();
            state = {
                config: {
                    matchesPerH2H: data.config?.matchesPerH2H || 2,
                    websiteLogo: data.config?.websiteLogo || "",
                    audioPaths: { ...DEFAULT_AUDIO_PATHS, ...(data.config?.audioPaths || {}) }
                },
                franchises: (data.franchises && Object.keys(data.franchises).length > 0) ? data.franchises : state.franchises,
                history: data.history ? Object.values(data.history) : [],
                latestNotification: data.latestNotification || null,
                activeTournament: {
                    stage: data.activeTournament?.stage || "inactive",
                    currentMatchIndex: data.activeTournament?.currentMatchIndex || 0,
                    format: data.activeTournament?.format || "pure_league",
                    fixtures: data.activeTournament?.fixtures ? Object.values(data.activeTournament.fixtures) : [],
                    table: data.activeTournament?.table || {},
                    stats: data.activeTournament?.stats || {}
                }
            };

            // Check & Fire Real-Time Clash-of-Clans Notification on All Connected Devices
            if (state.latestNotification && state.latestNotification.id) {
                const lastSeenId = Number(localStorage.getItem("cpl_last_notif_id") || 0);
                if (!initialNotifSyncDone) {
                    // On initial app launch, only fire if notification was broadcast within the last 90 seconds
                    initialNotifSyncDone = true;
                    if (state.latestNotification.id > lastSeenId && (Date.now() - state.latestNotification.timestamp < 90000)) {
                        localStorage.setItem("cpl_last_notif_id", String(state.latestNotification.id));
                        triggerDeviceNotification(state.latestNotification);
                    } else {
                        localStorage.setItem("cpl_last_notif_id", String(state.latestNotification.id));
                    }
                } else if (state.latestNotification.id > lastSeenId) {
                    localStorage.setItem("cpl_last_notif_id", String(state.latestNotification.id));
                    triggerDeviceNotification(state.latestNotification);
                }
            } else {
                initialNotifSyncDone = true;
            }
            
            let logoEl = document.getElementById("website-logo-img");
            let cfgLogoEl = document.getElementById("cfg-logo");
            if (state.config.websiteLogo) {
                if (logoEl) { logoEl.src = state.config.websiteLogo; logoEl.style.display = "block"; }
                if (cfgLogoEl && document.activeElement !== cfgLogoEl) cfgLogoEl.value = state.config.websiteLogo;
            } else {
                if (logoEl) logoEl.style.display = "none";
                if (cfgLogoEl && document.activeElement !== cfgLogoEl) cfgLogoEl.value = "";
            }
        } else {
            set(ref(db, 'cpl_global_data'), state);
        }
        
        refreshCoreUI(); 
        renderSeasonArchiveList(); 
        window.renderAllTimeRecords(); 
        updateFormatRulesDisplay();
        
        let adminModal = document.getElementById("admin-modal");
        if (adminModal && adminModal.classList.contains("hidden-view")) {
            renderAdminTeamsConfig();
            renderAdminAudioConfig();
        }
    });
};

function saveDataState() { set(ref(db, 'cpl_global_data'), state); }

window.saveGlobalConfig = function() {
    if (!state.config) state.config = { matchesPerH2H: 2, websiteLogo: "", audioPaths: { ...DEFAULT_AUDIO_PATHS } };
    let url = document.getElementById("cfg-logo").value.trim();
    state.config.websiteLogo = url;
    saveDataState();
    alert("✅ Global Config Saved! Brand logo is synced across the platform.");
};

function renderAdminAudioConfig() {
    const paths = state.config?.audioPaths || DEFAULT_AUDIO_PATHS;
    const map = {
        "aud-notif-default": paths.notif_default || DEFAULT_AUDIO_PATHS.notif_default,
        "aud-notif-winner": paths.notif_winner || DEFAULT_AUDIO_PATHS.notif_winner,
        "aud-ambient": paths.ambient || DEFAULT_AUDIO_PATHS.ambient,
        "aud-shuffle": paths.shuffle || DEFAULT_AUDIO_PATHS.shuffle,
        "aud-vsclash": paths.vsclash || DEFAULT_AUDIO_PATHS.vsclash,
        "aud-kot": paths.kot || DEFAULT_AUDIO_PATHS.kot,
        "aud-champion": paths.champion || DEFAULT_AUDIO_PATHS.champion,
        "aud-flip": paths.flip || DEFAULT_AUDIO_PATHS.flip
    };
    Object.keys(map).forEach(id => {
        let el = document.getElementById(id);
        if (el && document.activeElement !== el) el.value = map[id];
    });
}

window.saveAudioConfig = function() {
    if (!state.config) state.config = {};
    state.config.audioPaths = {
        notif_default: document.getElementById("aud-notif-default")?.value.trim() || DEFAULT_AUDIO_PATHS.notif_default,
        notif_winner: document.getElementById("aud-notif-winner")?.value.trim() || DEFAULT_AUDIO_PATHS.notif_winner,
        ambient: document.getElementById("aud-ambient")?.value.trim() || DEFAULT_AUDIO_PATHS.ambient,
        shuffle: document.getElementById("aud-shuffle")?.value.trim() || DEFAULT_AUDIO_PATHS.shuffle,
        vsclash: document.getElementById("aud-vsclash")?.value.trim() || DEFAULT_AUDIO_PATHS.vsclash,
        kot: document.getElementById("aud-kot")?.value.trim() || DEFAULT_AUDIO_PATHS.kot,
        champion: document.getElementById("aud-champion")?.value.trim() || DEFAULT_AUDIO_PATHS.champion,
        flip: document.getElementById("aud-flip")?.value.trim() || DEFAULT_AUDIO_PATHS.flip
    };
    saveDataState();
    if (ambientEnabled && soundEnabled) startAmbientAudio();
    alert("✅ Transition, Ambience & Notification Audio paths saved!");
};

window.resetDefaultAudioConfig = function() {
    if (!confirm("Reset all transition and notification audio paths to default audio/ folder names?")) return;
    if (!state.config) state.config = {};
    state.config.audioPaths = { ...DEFAULT_AUDIO_PATHS };
    saveDataState();
    renderAdminAudioConfig();
    if (ambientEnabled && soundEnabled) startAmbientAudio();
};

window.renderAllTimeRecords = function() {
    const tbody = document.getElementById("all-time-body");
    if (!tbody) return;
    tbody.innerHTML = '';
    let records = {}; 
    
    Object.values(state.franchises).forEach(f => {
        if (f && f.name) records[f.name] = { name: f.name, logo: f.logo || "🛡️", titles: 0, w: 0, l: 0, pts: 0, kot: 0, played: 0, deleted: f.deleted };
    });
    
    if (state.history && Array.isArray(state.history)) {
        state.history.forEach(h => {
            if (!h) return;
            if (h.champion) {
                let cName = h.champion;
                if (!records[cName]) records[cName] = { name: cName, logo: h.logo || "🏆", titles: 0, played: 0, w: 0, l: 0, pts: 0, kot: 0, deleted: true };
                records[cName].titles++;
            }
            if (h.standings) {
                let stdArr = Array.isArray(h.standings) ? h.standings : Object.values(h.standings);
                stdArr.forEach(t => {
                    if (!t || !t.name) return;
                    let n = t.name;
                    if (!records[n]) records[n] = { name: n, logo: t.logo || "🛡️", titles: 0, played: 0, w: 0, l: 0, pts: 0, kot: 0, deleted: true };
                    records[n].w += Number(t.w) || 0;
                    records[n].l += Number(t.l) || 0;
                    records[n].pts += Number(t.pts) || 0;
                    records[n].kot += Number(t.kot) || 0;
                    records[n].played += (Number(t.w) || 0) + (Number(t.l) || 0);
                });
            }
        });
    }
    
    let validTeams = Object.values(records).filter(r => r.played > 0 || !r.deleted);
    let sortedTeams = validTeams.sort((a, b) => {
        let winPctA = a.played > 0 ? (a.w / a.played) : 0;
        let winPctB = b.played > 0 ? (b.w / b.played) : 0;
        if (Math.abs(winPctB - winPctA) > 0.0001) return winPctB - winPctA; 
        if (b.pts !== a.pts) return b.pts - a.pts;
        if (b.w !== a.w) return b.w - a.w;
        if (b.titles !== a.titles) return b.titles - a.titles;
        return b.kot - a.kot;
    });
    
    sortedTeams.forEach((r, idx) => {
        let winPct = r.played > 0 ? Math.round((r.w / r.played) * 100) + '%' : '0%';
        let row = tbody.insertRow();
        let isArchived = !Object.values(state.franchises).some(f => f.name === r.name && !f.deleted);
        let ghostLabel = isArchived ? ' <span style="font-size:0.7rem; color:var(--suit-red); font-weight:600;">(Archived)</span>' : '';
        row.innerHTML = `
            <td>${window.getRankHTML(idx)}</td>
            <td class="team-col">
                <div style="display:flex; align-items:center; gap:10px; font-weight:700;">
                    ${getLogoHTML(r.logo, 'logo-sm')} <span>${r.name}${ghostLabel}</span>
                </div>
            </td>
            <td style="color:var(--accent); font-weight:800;">${winPct}</td>
            <td>${r.played}</td><td>${r.w}</td><td>${r.l}</td>
            <td style="font-weight:700; color:var(--accent);">${r.pts}</td>
            <td>${r.titles} 🏆</td>
            <td style="color:var(--suit-red); font-weight:700;">${r.kot}</td>`;
    });
};

window.renderDefaultArchiveView = function() {
    document.getElementById("default-hof-title").classList.remove("hidden-view");
    document.getElementById("default-hof-desc").classList.remove("hidden-view");
    let html = `<div style="display:flex; flex-direction:column; gap:12px; align-items:center; width: 100%; max-height: 440px; overflow-y: auto; padding: 5px 10px;">`;
    if (!state.history || state.history.length === 0) {
        html += `<p style="color:var(--text-gray); margin-top:20px;">No champions have been crowned yet.</p>`;
    } else {
        [...state.history].reverse().forEach((h) => {
            html += `<div style="background: var(--bg-body); border: 1px solid var(--border-light); padding: 18px 25px; border-radius: 8px; width: 100%; display: flex; justify-content: space-between; align-items: center; box-shadow: 0 2px 8px rgba(0,0,0,0.5);">
                    <span style="color: var(--text-gray); font-size: 1rem; font-weight: 700; text-transform: uppercase;">${h.season}</span>
                    <span style="color: var(--accent); font-size: 1.1rem; font-weight: 800; display:flex; align-items:center; gap:8px;">🏆 ${getLogoHTML(h.logo, 'logo-sm')} ${h.champion}</span>
                </div>`;
        });
    }
    html += `</div>`;
    document.getElementById("detail-celebration-view").innerHTML = html;
    document.querySelectorAll(".season-btn").forEach(b => b.classList.remove("active-season"));
};

window.switchMainView = function(viewName) {
    unlockAudioEngine(); 
    playLocalSound("flip");
    ['live', 'champions', 'records'].forEach(v => {
        document.getElementById(`view-${v}`).classList.add("hidden-view");
        document.getElementById(`btn-${v === 'champions' ? 'champs' : v}`).classList.remove("active");
    });
    document.getElementById(`view-${viewName}`).classList.remove("hidden-view");
    document.getElementById(`btn-${viewName === 'champions' ? 'champs' : viewName}`).classList.add("active");
    
    if (viewName === 'champions') {
        stopAllAudio();
        document.getElementById("archive-flip-card").classList.remove("flipped");
        window.renderDefaultArchiveView();
    }
    if (viewName === 'records') window.renderAllTimeRecords();
};

window.openRulebookModal = function() {
    history.pushState({ modal: 'rulebook' }, '');
    document.getElementById("rulebook-modal").classList.remove("hidden-view");
};
window.closeRulebookModal = function() { document.getElementById("rulebook-modal").classList.add("hidden-view"); };

window.openAdminModal = function() { 
    unlockAudioEngine(); 
    history.pushState({ modal: 'admin' }, '');
    document.getElementById("admin-modal").classList.remove("hidden-view"); 
    updateFormatRulesDisplay(); 
    renderAdminTeamsConfig(); 
    renderAdminAudioConfig();
};

window.closeAdminModal = function() { document.getElementById("admin-modal").classList.add("hidden-view"); };

window.handleLogin = function() {
    const user = document.getElementById("admin-user").value.trim();
    const pass = document.getElementById("admin-pass").value;
    if (user === ADMIN_CREDENTIALS.username && pass === ADMIN_CREDENTIALS.password) {
        sessionStorage.setItem("cpl_admin", "true");
        document.getElementById("auth-view").classList.add("hidden-view");
        document.getElementById("admin-dashboard-view").classList.remove("hidden-view");
        renderAdminTeamsConfig(); 
        renderAdminAudioConfig();
        updateFormatRulesDisplay();
    } else {
        alert("🔒 Access Denied.");
    }
};

window.switchAdminTab = function(targetTab, btnEl = null) {
    document.querySelectorAll(".tab-content").forEach(el => el.classList.add("hidden-view"));
    document.querySelectorAll(".tab-btn").forEach(el => el.classList.remove("active"));
    
    let contentEl = document.getElementById(`tab-${targetTab}`);
    if (contentEl) contentEl.classList.remove("hidden-view");
    
    let activeBtn = btnEl || document.querySelector(`.tab-btn[data-tab="${targetTab}"]`);
    if (activeBtn) activeBtn.classList.add("active");
    
    if (targetTab === 'history') window.renderAdminHistory();
    if (targetTab === 'match') renderAdminEditMatches();
    if (targetTab === 'setup') updateFormatRulesDisplay();
    if (targetTab === 'teams') renderAdminTeamsConfig();
    if (targetTab === 'audio') renderAdminAudioConfig();
};

window.updateFormatRulesDisplay = function() {
    const formatEl = document.getElementById("cfg-format");
    const matchEl = document.getElementById("cfg-matches");
    const ruleBox = document.getElementById("format-rules-box"); 
    if (!formatEl || !ruleBox) return;

    const format = formatEl.value;
    const h2h = parseInt(matchEl.value) || 2;
    const activeCount = Object.keys(state.franchises).filter(id => state.franchises[id].active !== false && !state.franchises[id].deleted).length;
    let baseLeagueMatches = (activeCount * (activeCount - 1) / 2) * h2h;

    let text = "";
    if (format === "pure_league") text = `<div style="color:var(--text-main); font-weight:700; margin-bottom:5px;">🏆 TRUE CHAMPION FORMAT (${baseLeagueMatches} Matches)</div>• <b>No Playoffs. No Flukes.</b><br>• Whoever is <b>1st</b> on the Points Table at the end wins instantly.<br>• Only <b>Ties</b> trigger a sudden-death match.`;
    else if (format === "cpl_strict") text = `<div style="color:var(--text-main); font-weight:700; margin-bottom:5px;">⚔️ TOP 3 STEPLADDER (${baseLeagueMatches + 2} Matches)</div>• <b>Last Place Eliminated</b> instantly.<br>• <b>Eliminator</b>: #2 plays #3.<br>• <b>Grand Final</b>: #1 gets direct ticket to the Final.`;
    else if (format === "cpl_playoffs") text = `<div style="color:var(--text-main); font-weight:700; margin-bottom:5px;">🏏 CPL IPL-STYLE PLAYOFFS (${baseLeagueMatches + 4} Matches)</div>• All 4 teams qualify.<br>• Q1 (#1 vs #2), Eliminator (#3 vs #4), Q2, and Final.`;
    else text = `<div style="color:var(--text-main); font-weight:700; margin-bottom:5px;">🛡️ STANDARD LEAGUE + FINALS (${baseLeagueMatches + 2} Matches)</div>• <b>3rd Place Playoff</b>: #3 vs #4.<br>• <b>Grand Final</b>: #1 vs #2 directly.`;
    ruleBox.innerHTML = text;
};

function renderAdminTeamsConfig() {
    const box = document.getElementById("team-edit-list"); 
    if (!box) return;
    box.innerHTML = '';
    
    let sndOptions = SOUND_KEYS.map(k => `<option value="${k.key}">${k.name}</option>`).join('');
    Object.keys(state.franchises).forEach(id => {
        let team = state.franchises[id];
        if (team.deleted) return; 
        let div = document.createElement("div");
        div.className = "team-cfg-card";
        
        let safeName = team.name ? team.name.replace(/"/g, '&quot;') : '';
        let safeLogo = team.logo ? team.logo.replace(/"/g, '&quot;') : '';
        let safeAudio = team.customAudio ? team.customAudio.replace(/"/g, '&quot;') : '';

        div.innerHTML = `
            <div class="team-cfg-top">
                <input type="checkbox" id="active-${id}" ${team.active !== false ? 'checked' : ''} style="transform: scale(1.2); margin-left: 4px; accent-color: var(--accent);" title="Active in tournament">
                <input type="text" value="${safeLogo}" id="logo-${id}" placeholder="Emoji/images/..." class="light-input" style="width:95px; margin:0; padding:8px; text-align:center; font-size:0.8rem;">
                <input type="text" value="${safeName}" id="name-${id}" placeholder="Team Name" class="light-input" style="flex-grow:1; margin:0; padding:8px; font-size:0.82rem;">
                <button onclick="removeTeam('${id}')" class="btn-danger" style="width:auto; padding: 8px 10px; margin:0; border-radius:6px;" title="Archive Team">🗑️</button>
            </div>
            <div class="team-cfg-bottom">
                <select id="sound-${id}" class="light-input" style="width:135px; margin:0; padding:7px 6px; font-size:0.76rem;" title="Fallback Synth / Preset">${sndOptions}</select>
                <input type="text" value="${safeAudio}" id="custom-audio-${id}" placeholder="Custom Audio (e.g. audio/${id.toLowerCase()}.mp3)" class="light-input" style="flex-grow:1; margin:0; padding:7px 10px; font-size:0.78rem;">
                <button onclick="previewTeamAudio('${id}')" class="btn-sm-edit" title="Test Team Sound">🔊 Test</button>
            </div>`;
        box.appendChild(div);
        document.getElementById(`sound-${id}`).value = team.soundKey || "royal";
    });
}

window.removeTeam = function(id) {
    if (!confirm(`⚠️ Remove ${state.franchises[id].name} from roster? Their legacy records will remain intact.`)) return;
    state.franchises[id].deleted = true;
    state.franchises[id].active = false;
    saveDataState();
    renderAdminTeamsConfig();
    updateFormatRulesDisplay();
    window.renderAllTimeRecords();
};

window.saveAllFranchiseEdits = function() {
    Object.keys(state.franchises).forEach(id => {
        if (state.franchises[id].deleted) return;
        
        let nameEl = document.getElementById(`name-${id}`);
        let logoEl = document.getElementById(`logo-${id}`);
        let activeEl = document.getElementById(`active-${id}`);
        let soundEl = document.getElementById(`sound-${id}`);
        let customAudioEl = document.getElementById(`custom-audio-${id}`);
        
        if (!nameEl || !logoEl || !activeEl || !soundEl) return; 

        let oldName = state.franchises[id].name;
        state.franchises[id].name = nameEl.value.trim() || oldName;
        state.franchises[id].logo = logoEl.value.trim() || "🛡️";
        state.franchises[id].active = activeEl.checked;
        state.franchises[id].soundKey = soundEl.value;
        state.franchises[id].customAudio = customAudioEl ? customAudioEl.value.trim() : "";

        if (state.history) {
            state.history.forEach(h => {
                if (h.champion === oldName) {
                    h.champion = state.franchises[id].name;
                    h.logo = state.franchises[id].logo;
                }
                if (h.standings) {
                    let st = Array.isArray(h.standings) ? h.standings : Object.values(h.standings);
                    st.forEach(t => {
                        if (t.name === oldName) {
                            t.name = state.franchises[id].name;
                            t.logo = state.franchises[id].logo;
                        }
                    });
                    h.standings = st;
                }
            });
        }
    });
    
    saveDataState(); 
    window.renderAllTimeRecords(); 
    alert("✅ Team & Custom Audio configurations saved!");
};

window.addNewTeam = function() {
    let name = document.getElementById("new-team-name").value.trim();
    if (!name) { alert("Please enter a Franchise Name."); return; }
    let nextSound = SOUND_KEYS[Object.keys(state.franchises).length % SOUND_KEYS.length].key;
    let customAudio = document.getElementById("new-team-audio")?.value.trim() || "";
    let newId = "T" + Date.now();
    state.franchises[newId] = {
        name: name,
        logo: document.getElementById("new-team-logo").value.trim() || "🛡️",
        active: true,
        deleted: false,
        soundKey: nextSound,
        customAudio: customAudio
    };
    saveDataState();
    renderAdminTeamsConfig();
    updateFormatRulesDisplay();
    document.getElementById("new-team-logo").value = '';
    document.getElementById("new-team-name").value = '';
    if (document.getElementById("new-team-audio")) document.getElementById("new-team-audio").value = '';
};

function buildSeasonScheduler() {
    let ids = Object.keys(state.franchises).filter(id => state.franchises[id].active !== false && !state.franchises[id].deleted);
    if (ids.length < 2) { alert("Need at least 2 active teams!"); return; }

    const format = document.getElementById("cfg-format") ? document.getElementById("cfg-format").value : "pure_league";
    for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
    }

    state.activeTournament = { stage: "league", currentMatchIndex: 0, format: format, fixtures: [], table: {}, stats: {} };
    ids.forEach(id => {
        state.activeTournament.table[id] = { p: 0, w: 0, l: 0, pts: 0, nhr: 0, form: [] };
        state.activeTournament.stats[id] = { hw: 0, hl: 0, kot: 0 };
    });

    let rounds = document.getElementById("cfg-matches") ? (parseInt(document.getElementById("cfg-matches").value) || 2) : 2;
    let n = ids.length;
    let teams = [...ids];
    if (n % 2 !== 0) { teams.push("BYE"); n++; }
    let baseFixtures = [];

    for (let round = 0; round < n - 1; round++) {
        for (let match = 0; match < n / 2; match++) {
            let home = teams[match];
            let away = teams[n - 1 - match];
            if (home !== "BYE" && away !== "BYE") baseFixtures.push([home, away]);
        }
        teams.splice(1, 0, teams.pop());
    }

    for (let r = 0; r < rounds; r++) {
        baseFixtures.forEach(m => {
            if (r % 2 !== 0) state.activeTournament.fixtures.push({ t1: m[1], t2: m[0], played: false, s1: null, s2: null, k1: false, k2: false, type: null });
            else state.activeTournament.fixtures.push({ t1: m[0], t2: m[1], played: false, s1: null, s2: null, k1: false, k2: false, type: null });
        });
    }

    // 🔔 CLASH OF CLANS ALERT 1: TOURNAMENT STARTED + OPENING MATCH
    const firstMatch = state.activeTournament.fixtures[0];
    const m1T1 = state.franchises[firstMatch?.t1]?.name || "Team A";
    const m1T2 = state.franchises[firstMatch?.t2]?.name || "Team B";
    const seasonNum = (state.history ? state.history.length : 0) + 1;

    state.latestNotification = createNotificationPayload(
        "tournament_start",
        `⚔️ WAR HORNS SOUND! SEASON ${seasonNum} IS LIVE!`,
        `The deck is dealt for ${ids.length} Franchises (${state.activeTournament.fixtures.length} Battles)! Opening Clash: ${m1T1} vs ${m1T2} — Enter the Arena!`,
        "🃏",
        false
    );

    saveDataState();
}

window.initiateNewSeason = function() {
    let ids = Object.keys(state.franchises).filter(id => state.franchises[id].active !== false && !state.franchises[id].deleted);
    if (ids.length < 2) { alert("Need at least 2 active teams checked in the Teams tab!"); return; }
    if (!confirm("Deal a brand new tournament live?")) return;

    document.getElementById("admin-modal").classList.add("hidden-view");
    let shuffOverlay = document.getElementById("shuffle-overlay");
    if (shuffOverlay) {
        shuffOverlay.querySelectorAll('.shuffle-card').forEach(card => {
            card.style.animation = 'none';
            void card.offsetWidth;
            card.style.animation = '';
        });
        shuffOverlay.classList.remove("hidden-view");
        playLocalSound("shuffle");
    }
    setTimeout(() => {
        if (shuffOverlay) shuffOverlay.classList.add("hidden-view");
        buildSeasonScheduler();
    }, 2200);
};

window.endCurrentSeason = function() {
    if (!confirm("⚠️ Force end the active season without crowning a champion?")) return;
    state.activeTournament.stage = "inactive";
    state.activeTournament.fixtures = [];
    saveDataState();
    closeAdminModal();
};

// ==============================================================
// 🎬 CINEMATIC MATCH INTRO, TAUNT & CORONATION SEQUENCES
// ==============================================================
window.triggerMatchIntro = function() {
    unlockAudioEngine();
    let match = state.activeTournament.fixtures[state.activeTournament.currentMatchIndex];
    if (!match) return;

    let overlay = document.getElementById("vs-overlay");
    let t1 = document.getElementById("vs-t1");
    let t2 = document.getElementById("vs-t2");
    let badge = document.getElementById("vs-badge");
    let shockwave = document.getElementById("vs-shockwave");
    
    let t1Info = state.franchises[match.t1] || { logo: "❓", name: "Unknown" };
    let t2Info = state.franchises[match.t2] || { logo: "❓", name: "Unknown" };

    document.getElementById("vs-logo1").innerHTML = getLogoHTML(t1Info.logo, 'logo-xl'); 
    document.getElementById("vs-name1").innerText = t1Info.name;
    document.getElementById("vs-logo2").innerHTML = getLogoHTML(t2Info.logo, 'logo-xl'); 
    document.getElementById("vs-name2").innerText = t2Info.name;

    t1.className = "vs-team";
    t2.className = "vs-team";
    badge.className = "vs-badge";
    if (shockwave) shockwave.className = "vs-shockwave";

    if (overlay) overlay.classList.remove("hidden-view");
    document.getElementById("admin-modal").classList.add("hidden-view");
    stopAllAudio();
    playLocalSound("shuffle");

    setTimeout(() => { t1.classList.add("anim-slide-left"); playLocalSound(match.t1); }, 700);
    setTimeout(() => { t2.classList.add("anim-slide-right"); playLocalSound(match.t2); }, 1700);
    setTimeout(() => {
        badge.classList.add("anim-zoom");
        if (shockwave) shockwave.classList.add("anim-vs-shock");
        playLocalSound("cardslap");
    }, 2500);
    setTimeout(() => {
        if (overlay) overlay.classList.add("hidden-view");
        document.getElementById("admin-modal").classList.remove("hidden-view");
        stopAllAudio();
    }, 4600);
};

window.initiateTauntAndScore = function() {
    if (isSubmittingScore) return;
    unlockAudioEngine();

    let s1 = Number(document.getElementById("scr-t1").value);
    let s2 = Number(document.getElementById("scr-t2").value);
    let k1 = document.getElementById("kot-t1")?.checked || false;
    let k2 = document.getElementById("kot-t2")?.checked || false;

    if (!Number.isInteger(s1) || !Number.isInteger(s2) || s1 < 0 || s2 < 0 || (s1 + s2 !== 13)) {
        alert("⚠️ Invalid Score: Hands must be whole numbers between 0 and 13 that total exactly 13.");
        return;
    }
    if (k1 && k2) {
        alert("⚠️ Both teams cannot score a KOT in the same match.");
        return;
    }
    if ((k1 && s1 < 7) || (k2 && s2 < 7)) {
        alert("⚠️ Only the match winner (7+ hands) can be credited with a KOT sweep.");
        return;
    }

    let match = state.activeTournament.fixtures[state.activeTournament.currentMatchIndex];
    if (!match) return;

    isSubmittingScore = true;
    const scorePayload = { s1, s2, k1, k2 };
    let isKot = k1 || k2;
    
    playLocalSound(isKot ? "kot" : "cardslap");
    
    let isDecidingMatch = false;
    try {
        if (state.activeTournament.currentMatchIndex === state.activeTournament.fixtures.length - 1) {
            if (state.activeTournament.format === "pure_league" && state.activeTournament.stage === "league") {
                let mockTable = JSON.parse(JSON.stringify(state.activeTournament.table));
                let winner = s1 >= 7 ? match.t1 : match.t2;
                let loser = s1 >= 7 ? match.t2 : match.t1;
                
                if (mockTable[winner]) { mockTable[winner].pts += 2; mockTable[winner].w++; }
                if (mockTable[loser]) { mockTable[loser].l++; }
                if (mockTable[match.t1]) { mockTable[match.t1].nhr += ((s1 - s2) + (k1 ? 1 : 0)); }
                if (mockTable[match.t2]) { mockTable[match.t2].nhr += ((s2 - s1) + (k2 ? 1 : 0)); }
                
                let reSorted = Object.keys(mockTable).sort((a, b) => {
                    if (mockTable[b].pts !== mockTable[a].pts) return mockTable[b].pts - mockTable[a].pts;
                    if (mockTable[b].nhr !== mockTable[a].nhr) return mockTable[b].nhr - mockTable[a].nhr;
                    return mockTable[b].w - mockTable[a].w;
                });
                
                let m1 = mockTable[reSorted[0]];
                let m2 = mockTable[reSorted[1]];
                if (m1 && m2 && (m1.pts !== m2.pts || m1.nhr !== m2.nhr || m1.w !== m2.w)) isDecidingMatch = true; 
            } else if (match.type && (match.type.includes("GRAND FINAL") || match.type.includes("TIE-BREAKER"))) {
                isDecidingMatch = true;
            }
        }
    } catch(e) { console.warn("isDecidingMatch evaluation bypassed", e); }

    let adminModal = document.getElementById("admin-modal");
    if (adminModal) adminModal.classList.add("hidden-view");
    
    let winnerId = s1 > s2 ? match.t1 : match.t2;
    let loserId = s1 > s2 ? match.t2 : match.t1;
    let winnerInfo = state.franchises[winnerId] || { name: "TBD", logo: "🏆" };
    let loserInfo = state.franchises[loserId] || { name: "TBD", logo: "👑" };

    if (isDecidingMatch) {
        let gfOverlay = document.getElementById("grand-final-overlay");
        if (gfOverlay) {
            document.getElementById("gf-winner-logo").innerHTML = getLogoHTML(winnerInfo.logo, 'logo-xl');
            document.getElementById("gf-winner-name").innerText = winnerInfo.name;
            
            ['gf-trophy', 'gf-title', 'gf-winner-logo', 'gf-crown', 'gf-winner-name'].forEach(id => {
                let el = document.getElementById(id);
                if (el) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
            });

            gfOverlay.classList.remove("hidden-view");
            setTimeout(() => playLocalSound("champion"), 180);
            setTimeout(() => startFireworks(true, "gf-fireworks"), 450); 

            setTimeout(() => {
                try {
                    gfOverlay.classList.add("hidden-view");
                    stopFireworks();
                    window.processMatchUpdate(scorePayload);
                } catch(e) {
                    window.processMatchUpdate(scorePayload);
                } finally {
                    isSubmittingScore = false;
                }
            }, 6800);
            return; 
        }
    }

    let tOverlay = document.getElementById("taunt-overlay");
    if (!tOverlay) {
        isSubmittingScore = false;
        window.processMatchUpdate(scorePayload);
        return;
    }

    let message = isKot
        ? `🚨 KING OF TRUMP! 🚨\n${winnerInfo.name} ANNIHILATES ${loserInfo.name}!`
        : `${winnerInfo.name} DOMINATES ${loserInfo.name}! (${Math.max(s1, s2)}-${Math.min(s1, s2)})`;
    document.getElementById("taunt-message").innerText = message;
    tOverlay.classList.toggle("kot-overlay", isKot);
    
    let winLogo = document.getElementById("taunt-winner");
    let loseLogo = document.getElementById("taunt-loser");
    let shockwave = document.getElementById("taunt-shockwave");

    winLogo.innerHTML = getLogoHTML(winnerInfo.logo, 'logo-xl'); 
    loseLogo.innerHTML = getLogoHTML(loserInfo.logo, 'logo-xl');
    winLogo.className = "taunt-logo-slot";
    loseLogo.className = "taunt-logo-slot";
    if (shockwave) shockwave.className = "impact-shockwave";

    tOverlay.classList.remove("hidden-view");

    setTimeout(() => playLocalSound(winnerId), 220);
    startFireworks(true, "taunt-confetti"); 

    setTimeout(() => {
        winLogo.classList.add("anim-winner-smash");
        loseLogo.classList.add("anim-loser-shake");
        if (shockwave) shockwave.classList.add("anim-impact-wave");
    }, 60);

    setTimeout(() => {
        try {
            tOverlay.classList.add("hidden-view"); 
            if (adminModal) adminModal.classList.remove("hidden-view");
            stopFireworks();
            window.processMatchUpdate(scorePayload); 
        } catch (e) {
            window.processMatchUpdate(scorePayload);
        } finally {
            isSubmittingScore = false;
        }
    }, 3900);
};

window.processMatchUpdate = function(payload = null) {
    try {
        let s1 = payload ? payload.s1 : (parseInt(document.getElementById("scr-t1").value) || 0);
        let s2 = payload ? payload.s2 : (parseInt(document.getElementById("scr-t2").value) || 0);
        let k1 = payload ? payload.k1 : (document.getElementById("kot-t1")?.checked || false);
        let k2 = payload ? payload.k2 : (document.getElementById("kot-t2")?.checked || false);

        const finishedIdx = state.activeTournament.currentMatchIndex;
        let match = state.activeTournament.fixtures[finishedIdx];
        if (!match) return;

        match.s1 = s1;
        match.s2 = s2;
        match.played = true; 
        match.k1 = k1; 
        match.k2 = k2;

        if (state.activeTournament.stage === "league") {
            let t1 = state.activeTournament.table[match.t1];
            let t2 = state.activeTournament.table[match.t2];
            let st1 = state.activeTournament.stats[match.t1];
            let st2 = state.activeTournament.stats[match.t2];
            if (t1 && t2) {
                if (!t1.form) t1.form = [];
                if (!t2.form) t2.form = [];
                
                t1.p++; t2.p++;
                st1.hw += s1; st1.hl += s2;
                st2.hw += s2; st2.hl += s1;
                if (match.k1) st1.kot++;
                if (match.k2) st2.kot++;
                
                if (s1 >= 7) {
                    t1.w++; t2.l++; t1.pts += 2;
                    t1.form.push('W'); t2.form.push('L');
                } else {
                    t2.w++; t1.l++; t2.pts += 2;
                    t2.form.push('W'); t2.form.push('L');
                }
                
                t1.nhr = (st1.hw - st1.hl) + st1.kot;
                t2.nhr = (st2.hw - st2.hl) + st2.kot;
            }
        }

        state.activeTournament.currentMatchIndex++;
        
        let format = state.activeTournament.format;
        let stage = state.activeTournament.stage;
        let completedAll = state.activeTournament.currentMatchIndex >= state.activeTournament.fixtures.length;

        if (format === "pure_league" && stage === "league" && completedAll) {
            const endedSeason = handlePureLeagueConclusion();
            if (endedSeason) return;
        } else if (format === "pure_league" && stage === "pure_league_tiebreaker") {
            finalizeChampionship("pure_league");
            return;
        } else if (format === "cpl_strict" && stage === "league" && completedAll) {
            if (handleCplStrictLeagueConclusion()) return;
        } else if (format === "cpl_strict" && stage === "cpl_strict_elim" && completedAll) {
            let elim = state.activeTournament.fixtures.find(f => f.matchRole === "Elim");
            let winnerElim = (Number(elim.s1) > Number(elim.s2)) ? elim.t1 : elim.t2;
            let sorted = getSortedTeamIds();
            state.activeTournament.stage = "cpl_strict_final";
            state.activeTournament.fixtures.push({ t1: sorted[0], t2: winnerElim, played: false, type: "🏆 GRAND FINAL", matchRole: "Final" });
        } else if (format === "cpl_strict" && stage === "cpl_strict_final" && completedAll) {
            finalizeChampionship("cpl_strict");
            return;
        } else if (format === "league" && stage === "league" && completedAll) {
            if (handleLeaguePhaseConclusion()) return;
        } else if (format === "league" && stage === "playoffs" && completedAll) {
            finalizeChampionship("league");
            return;
        } else if (format === "cpl_playoffs" && stage === "league" && completedAll) {
            if (handleCplPlayoffsLeagueConclusion()) return;
        } else if (format === "cpl_playoffs" && stage === "cpl_playoffs_q1_elim" && completedAll) {
            let q1 = state.activeTournament.fixtures.find(f => f.matchRole === "Q1");
            let elim = state.activeTournament.fixtures.find(f => f.matchRole === "Elim");
            let loserQ1 = (Number(q1.s1) > Number(q1.s2)) ? q1.t2 : q1.t1;
            let winnerElim = (Number(elim.s1) > Number(elim.s2)) ? elim.t1 : elim.t2;
            state.activeTournament.stage = "cpl_playoffs_q2";
            state.activeTournament.fixtures.push({ t1: loserQ1, t2: winnerElim, played: false, type: "⚔ QUALIFIER 2", matchRole: "Q2" });
        } else if (format === "cpl_playoffs" && stage === "cpl_playoffs_q2" && completedAll) {
            let q1 = state.activeTournament.fixtures.find(f => f.matchRole === "Q1");
            let q2 = state.activeTournament.fixtures.find(f => f.matchRole === "Q2");
            let winnerQ1 = (Number(q1.s1) > Number(q1.s2)) ? q1.t1 : q1.t2;
            let winnerQ2 = (Number(q2.s1) > Number(q2.s2)) ? q2.t1 : q2.t2;
            state.activeTournament.stage = "cpl_playoffs_final";
            state.activeTournament.fixtures.push({ t1: winnerQ1, t2: winnerQ2, played: false, type: "🏆 GRAND FINAL", matchRole: "Final" });
        } else if (format === "cpl_playoffs" && stage === "cpl_playoffs_final" && completedAll) {
            finalizeChampionship("cpl_playoffs");
            return;
        }

        // 🔔 CLASH OF CLANS ALERT 2 & 3: MATCH FINISHED + SCORE + WINNER + NEXT MATCH (OR TIE-BREAKER)
        const winnerId = s1 >= 7 ? match.t1 : match.t2;
        const loserId = s1 >= 7 ? match.t2 : match.t1;
        const winnerName = state.franchises[winnerId]?.name || "Winner";
        const loserName = state.franchises[loserId]?.name || "Opponent";
        const winHands = Math.max(s1, s2);
        const loseHands = Math.min(s1, s2);
        const isKot = k1 || k2;

        const nextMatch = state.activeTournament.fixtures[state.activeTournament.currentMatchIndex];
        let nextMatchText = "";
        if (nextMatch) {
            const nt1 = state.franchises[nextMatch.t1]?.name || "TBD";
            const nt2 = state.franchises[nextMatch.t2]?.name || "TBD";
            const nLabel = nextMatch.type ? nextMatch.type : `Match ${state.activeTournament.currentMatchIndex + 1}`;
            nextMatchText = ` ⚔️ NEXT UP (${nLabel}): ${nt1} vs ${nt2}!`;
        }

        if (state.activeTournament.stage === "pure_league_tiebreaker") {
            const tbMatch = state.activeTournament.fixtures[state.activeTournament.currentMatchIndex];
            const tb1 = state.franchises[tbMatch?.t1]?.name || "Team 1";
            const tb2 = state.franchises[tbMatch?.t2]?.name || "Team 2";
            state.latestNotification = createNotificationPayload(
                "tie_breaker",
                `⚡ SUDDEN-DEATH TIE-BREAKER TRIGGERED!`,
                `${winnerName} beat ${loserName} (${winHands}-${loseHands})! ${tb1} & ${tb2} are deadlocked on PTS & NHR — Winner-Takes-All Tie-Breaker is LIVE!`,
                "⚡",
                false
            );
        } else if (isKot) {
            state.latestNotification = createNotificationPayload(
                "match_kot",
                `🚨 KING OF TRUMP! ${winnerName.toUpperCase()} ANNIHILATES ${loserName.toUpperCase()}!`,
                `Devastating ${winHands}-${loseHands} KOT sweep (+1 NHR strike)!${nextMatchText}`,
                "🚨",
                false
            );
        } else {
            state.latestNotification = createNotificationPayload(
                "match_over",
                `🃏 BATTLE RESULT: ${winnerName} Defeats ${loserName} (${winHands}-${loseHands})!`,
                `${winnerName} claims +2 PTS at the table!${nextMatchText}`,
                "⚔️",
                false
            );
        }

        saveDataState(); 
        
        let scr1 = document.getElementById("scr-t1"); if (scr1) scr1.value = '';
        let scr2 = document.getElementById("scr-t2"); if (scr2) scr2.value = '';
        let kot1 = document.getElementById("kot-t1"); if (kot1) kot1.checked = false;
        let kot2 = document.getElementById("kot-t2"); if (kot2) kot2.checked = false;

    } catch (e) {
        console.error("Match Update Force Recovered:", e);
        saveDataState();
    }
};

function finalizeChampionship(formatTag) {
    state.activeTournament.stage = "inactive"; 
    let sortedTable = getSortedTeamIds();
    let fixtures = state.activeTournament.fixtures;
    let playedFixtures = fixtures.filter(f => f.played && !f.skipped);
    
    let finalRankings = [];
    if (formatTag === "pure_league") {
        finalRankings = [sortedTable[0], sortedTable[1], sortedTable[2], sortedTable[3]];
    } else {
        let champId = null, runnerUpId = null, thirdId = null, fourthId = null;
        let finalMatch = playedFixtures[playedFixtures.length - 1];
        if (finalMatch) {
            champId = (Number(finalMatch.s1) > Number(finalMatch.s2)) ? finalMatch.t1 : finalMatch.t2;
            runnerUpId = (Number(finalMatch.s1) > Number(finalMatch.s2)) ? finalMatch.t2 : finalMatch.t1;
        } else {
            champId = sortedTable[0];
            runnerUpId = sortedTable[1];
        }
        
        if (formatTag === "league") {
            let thirdMatch = playedFixtures.find(f => f.type && f.type.includes("3rd Place"));
            if (thirdMatch && !thirdMatch.skipped) {
                thirdId = (Number(thirdMatch.s1) > Number(thirdMatch.s2)) ? thirdMatch.t1 : thirdMatch.t2;
                fourthId = (Number(thirdMatch.s1) > Number(thirdMatch.s2)) ? thirdMatch.t2 : thirdMatch.t1;
            } else if (thirdMatch && thirdMatch.skipped) {
                thirdId = thirdMatch.t1;
                fourthId = thirdMatch.t2; 
            } else {
                thirdId = sortedTable[2];
                fourthId = sortedTable[3];
            }
        } else if (formatTag === "cpl_strict") {
            let elim = playedFixtures.find(f => f.matchRole === "Elim");
            if (elim) thirdId = (Number(elim.s1) > Number(elim.s2)) ? elim.t2 : elim.t1;
            fourthId = sortedTable[3];
        } else if (formatTag === "cpl_playoffs") {
            let q2 = playedFixtures.find(f => f.matchRole === "Q2");
            let elim = playedFixtures.find(f => f.matchRole === "Elim");
            if (q2) thirdId = (Number(q2.s1) > Number(q2.s2)) ? q2.t2 : q2.t1;
            if (elim) fourthId = (Number(elim.s1) > Number(elim.s2)) ? elim.t2 : elim.t1;
        }
        
        [champId, runnerUpId, thirdId, fourthId].forEach(id => {
            if (id && !finalRankings.includes(id)) finalRankings.push(id);
        });
        sortedTable.forEach(id => {
            if (id && !finalRankings.includes(id)) finalRankings.push(id);
        });
    }

    let championId = finalRankings[0];
    let runnerUpId = finalRankings[1];
    let champName = state.franchises[championId] ? state.franchises[championId].name : "Champion";
    let runnerName = state.franchises[runnerUpId] ? state.franchises[runnerUpId].name : "Runner-Up";
    let champLogo = state.franchises[championId] ? state.franchises[championId].logo : "👑";

    if (!state.history) state.history = [];
    const seasonTitle = `Season ${state.history.length + 1}`;
    let historyEntry = {
        season: seasonTitle,
        champion: champName,
        logo: champLogo,
        format: formatTag,
        fixtures: JSON.parse(JSON.stringify(state.activeTournament.fixtures)),
        tournamentRanks: finalRankings 
    };
    
    historyEntry.standings = sortedTable.map(id => {
        let fInfo = state.franchises[id] || { name: id, logo: "🛡️" };
        let tData = state.activeTournament.table[id] || { w: 0, l: 0, pts: 0, nhr: 0 };
        return {
            name: fInfo.name,
            logo: fInfo.logo,
            w: Number(tData.w) || 0,
            l: Number(tData.l) || 0,
            pts: Number(tData.pts) || 0,
            nhr: Number(tData.nhr) || 0,
            kot: state.activeTournament.stats[id] ? state.activeTournament.stats[id].kot : 0
        };
    });
    
    state.history.push(historyEntry);

    // 👑 CLASH OF CLANS ALERT 4: DEDICATED CHAMPION CORONATION NOTIFICATION (Uses Winner Notification Sound!)
    const lastPlayed = playedFixtures[playedFixtures.length - 1];
    const finalScoreStr = lastPlayed ? ` (Final Clash: ${Math.max(lastPlayed.s1, lastPlayed.s2)}-${Math.min(lastPlayed.s1, lastPlayed.s2)})` : "";
    state.latestNotification = createNotificationPayload(
        "champion_crowned",
        `👑 ALL HAIL THE CHAMPION: ${champName.toUpperCase()}! 🏆`,
        `${champName} has conquered ${seasonTitle} over ${runnerName}${finalScoreStr}! Enter the Hall of Fame to witness the coronation!`,
        "👑",
        true // Triggers dedicated Winner Notification Channel & Sound!
    );

    saveDataState();
    
    let scr1 = document.getElementById("scr-t1"); if (scr1) scr1.value = ''; 
    let scr2 = document.getElementById("scr-t2"); if (scr2) scr2.value = '';
    closeAdminModal();
    window.switchMainView('champions'); 
    window.showSeasonDetails(state.history.length - 1, null);
    window.renderAllTimeRecords();
}

window.flipArchiveCard = function() {
    playLocalSound("flip");
    const card = document.getElementById("archive-flip-card");
    if (card) {
        const willFlip = !card.classList.contains("flipped");
        if (willFlip) history.pushState({ flip: true }, '');
        card.classList.toggle("flipped");
    }
};

window.showSeasonDetails = function(index, btnElement) {
    document.querySelectorAll(".season-btn").forEach(b => b.classList.remove("active-season"));
    if (btnElement) btnElement.classList.add("active-season");

    stopAllAudio();
    document.getElementById("archive-flip-card").classList.remove("flipped");
    document.getElementById("default-hof-title").classList.add("hidden-view");
    document.getElementById("default-hof-desc").classList.add("hidden-view");
    
    const data = state.history[index];
    if (!data) return;

    let champName = data.champion;
    let champLogo = data.logo || "👑";
    let champId = Object.keys(state.franchises).find(key => state.franchises[key].name === champName);

    let fallbackStandings = data.standings ? (Array.isArray(data.standings) ? data.standings : Object.values(data.standings)) : [];
    
    const lookup = (id) => {
        let team = state.franchises[id];
        if (team) return { name: team.name, logo: team.logo };
        let archivedTeam = fallbackStandings.find(s => s.name === id || s.name === state.franchises[id]?.name);
        if (archivedTeam) return { name: archivedTeam.name, logo: archivedTeam.logo };
        return { name: id, logo: "🛡️" };
    };

    let p1 = null, p2 = null, p3 = null;
    if (data.tournamentRanks && data.tournamentRanks.length > 0) {
        if (data.tournamentRanks[0]) p1 = lookup(data.tournamentRanks[0]);
        if (data.tournamentRanks[1]) p2 = lookup(data.tournamentRanks[1]);
        if (data.tournamentRanks[2]) p3 = lookup(data.tournamentRanks[2]);
    } else {
        fallbackStandings.sort((a, b) => {
            if (Number(b.pts) !== Number(a.pts)) return Number(b.pts) - Number(a.pts);
            if (Number(b.nhr) !== Number(a.nhr)) return Number(b.nhr) - Number(a.nhr);
            return Number(b.w) - Number(a.w);
        });
        p1 = fallbackStandings[0];
        p2 = fallbackStandings[1];
        p3 = fallbackStandings[2];
    }

    let frontHtml = `
        <div id="front-fireworks" style="position:absolute; top:0; left:0; width:100%; height:100%; z-index:0; pointer-events:none;"></div>
        <div class="ultimate-champ-box">
            <h3>🌟 TOURNAMENT CHAMPION 🌟</h3>
            <div class="c-logo">${getLogoHTML(champLogo, 'logo-xl')}</div>
            <div class="c-name">${champName}</div>
        </div>
        <p style="color:var(--text-gray); font-weight:700; font-size:0.9rem; position:relative; z-index:5; margin-bottom: 10px; margin-top: 15px;">FINAL PODIUM</p>
        <div class="podium-container" style="position:relative; z-index:5;">
    `;
    
    if (p1 && p2 && p3) {
        frontHtml += `
            <div class="podium-step silver"><div class="p-logo">${getLogoHTML(p2.logo, 'logo-lg')}</div><div class="p-rank">2ND</div><div class="p-name">${p2.name}</div></div>
            <div class="podium-step gold"><div class="p-logo">${getLogoHTML(p1.logo, 'logo-lg')}</div><div class="p-rank">1ST</div><div class="p-name">${p1.name}</div></div>
            <div class="podium-step bronze"><div class="p-logo">${getLogoHTML(p3.logo, 'logo-lg')}</div><div class="p-rank">3RD</div><div class="p-name">${p3.name}</div></div>
        `;
    } else if (p1 && p2) {
        frontHtml += `
            <div class="podium-step silver" style="width:40%;"><div class="p-logo">${getLogoHTML(p2.logo, 'logo-lg')}</div><div class="p-rank">2ND</div><div class="p-name">${p2.name}</div></div>
            <div class="podium-step gold" style="width:45%;"><div class="p-logo">${getLogoHTML(p1.logo, 'logo-lg')}</div><div class="p-rank">1ST</div><div class="p-name">${p1.name}</div></div>
        `;
    }
    
    frontHtml += `</div><button class="btn-accent" onclick="flipArchiveCard()" style="position:relative; z-index:5; margin-top:20px; width:auto; padding: 10px 30px;">View Stats & Journey 🔄</button>`;
    document.getElementById("detail-celebration-view").innerHTML = frontHtml;

    let statsHtml = `<div class="table-responsive"><table style="width: 100%; font-size: 0.85rem; text-align: center;"><thead><tr><th style="text-align:left;">Team</th><th>W</th><th>L</th><th>KOT</th><th>PTS</th><th>NHR</th></tr></thead><tbody>`;
    fallbackStandings.forEach((t, idx) => {
        statsHtml += `<tr><td style="text-align:left; color:var(--text-main); font-weight:700;"><div style="display:flex; align-items:center; gap:8px;">${window.getRankHTML(idx)} ${getLogoHTML(t.logo, 'logo-sm')} <span>${t.name}</span></div></td><td>${t.w}</td><td>${t.l}</td><td style="color:var(--suit-red); font-weight:700;">${t.kot || 0}</td><td style="font-weight:800; color:var(--accent);">${t.pts}</td><td style="color:var(--text-main); font-weight:600;">${t.nhr > 0 && !t.nhr.toString().includes('+') ? '+' + t.nhr : t.nhr}</td></tr>`;
    });
    statsHtml += `</tbody></table></div>`;

    let journeyHtml = `<h2 class="panel-title" style="margin-top:20px; font-size: 1.1rem;">MATCH JOURNEY</h2>`;
    journeyHtml += `<div class="journey-scroll">`;
    
    if (data.fixtures && data.fixtures.length > 0) {
        data.fixtures.forEach((f, i) => {
            if (!f.played) return; 
            let t1Info = lookup(f.t1);
            let t2Info = lookup(f.t2);
            let isKot = f.k1 || f.k2;
            let kotClass = isKot ? " kot-glow" : "";
            let matchType = f.type ? f.type : `MATCH ${i + 1}`;
            let scoreText = f.skipped ? 'SKIPPED' : `${f.s1} - ${f.s2}`;
            
            journeyHtml += `
            <div class="journey-match${kotClass}">
                <div class="j-type">${matchType}</div>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:15px;">
                    <div style="display:flex; flex-direction:column; align-items:center; text-align:center; flex:1; width:40%;">
                        ${getLogoHTML(t1Info.logo, 'logo-md')}
                        <span style="font-size:0.75rem; margin-top:8px; color:var(--text-main); font-weight:600; line-height:1.2;">${t1Info.name}</span>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:center; gap:6px;">
                        <span style="font-size:0.7rem; font-weight:800; color:var(--text-gray); background:#222; padding:4px 6px; border-radius:4px;">VS</span>
                        <span style="font-size:1.05rem; font-weight:800; color:var(--accent);">${scoreText}</span>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:center; text-align:center; flex:1; width:40%;">
                        ${getLogoHTML(t2Info.logo, 'logo-md')}
                        <span style="font-size:0.75rem; margin-top:8px; color:var(--text-main); font-weight:600; line-height:1.2;">${t2Info.name}</span>
                    </div>
                </div>
                ${isKot ? '<div style="color:var(--suit-red); font-size:0.75rem; font-weight:700; margin-top:5px; letter-spacing:1px;">🚨 KOT 🚨</div>' : ''}
            </div>`;
        });
    } else {
        journeyHtml += `<p style="color:var(--text-gray); width: 100%; padding: 10px;">No match records found for this season.</p>`;
    }
    journeyHtml += `</div>`;

    document.getElementById("flip-back-content").innerHTML = `
        <h2 class="panel-title" style="margin-top:10px; font-size: 1.1rem;">LEAGUE PHASE STATS</h2>
        ${statsHtml}
        ${journeyHtml}
        <button class="btn-primary" onclick="flipArchiveCard()" style="margin-top:20px; width:auto; padding: 10px 30px; margin-bottom: 20px;">🔙 Back to Podium</button>
    `;

    window.startFireworks(false, "front-fireworks");
    playLocalSound(champId || "champion", null, true);
    celebrationTimeout = setTimeout(() => { stopAllAudio(); }, 30000);
};

function getSortedTeamIds() {
    return Object.keys(state.activeTournament.table).sort((a, b) => {
        let ptsA = Number(state.activeTournament.table[a].pts) || 0;
        let ptsB = Number(state.activeTournament.table[b].pts) || 0;
        let nhrA = Number(state.activeTournament.table[a].nhr) || 0;
        let nhrB = Number(state.activeTournament.table[b].nhr) || 0;
        let wA = Number(state.activeTournament.table[a].w) || 0;
        let wB = Number(state.activeTournament.table[b].w) || 0;
        if (ptsB !== ptsA) return ptsB - ptsA;
        if (nhrB !== nhrA) return nhrB - nhrA;
        return wB - wA;
    });
}

function handlePureLeagueConclusion() {
    let sorted = getSortedTeamIds();
    let t1 = state.activeTournament.table[sorted[0]];
    let t2 = state.activeTournament.table[sorted[1]];
    if (t1 && t2 && t1.pts === t2.pts && t1.nhr === t2.nhr && t1.w === t2.w) {
        state.activeTournament.stage = "pure_league_tiebreaker";
        state.activeTournament.fixtures.push({ t1: sorted[0], t2: sorted[1], played: false, type: "⚡ CHAMPIONSHIP TIE-BREAKER" });
        return false; // Tie-breaker added, season not finalized yet
    }
    finalizeChampionship("pure_league");
    return true;
}

function handleCplStrictLeagueConclusion() {
    let sorted = getSortedTeamIds(); 
    if (sorted.length < 3) { finalizeChampionship("cpl_strict"); return true; }
    state.activeTournament.stage = "cpl_strict_elim";
    state.activeTournament.fixtures.push({ t1: sorted[1], t2: sorted[2], played: false, type: "⚔️ ELIMINATOR", matchRole: "Elim" });
    return false;
}

function handleLeaguePhaseConclusion() {
    let sorted = getSortedTeamIds(); 
    if (sorted.length < 2) { finalizeChampionship("league"); return true; }
    state.activeTournament.stage = "playoffs";
    if (sorted[2] && sorted[3]) state.activeTournament.fixtures.push({ t1: sorted[2], t2: sorted[3], played: false, type: "🥉 3rd Place Playoff" });
    if (sorted[0] && sorted[1]) state.activeTournament.fixtures.push({ t1: sorted[0], t2: sorted[1], played: false, type: "🏆 GRAND FINAL" });
    return false;
}

function handleCplPlayoffsLeagueConclusion() {
    let sorted = getSortedTeamIds(); 
    if (sorted.length < 4) { finalizeChampionship("cpl_playoffs"); return true; }
    state.activeTournament.stage = "cpl_playoffs_q1_elim";
    state.activeTournament.fixtures.push({ t1: sorted[0], t2: sorted[1], played: false, type: "⚔ QUALIFIER 1", matchRole: "Q1" });
    state.activeTournament.fixtures.push({ t1: sorted[2], t2: sorted[3], played: false, type: "⚔ ELIMINATOR", matchRole: "Elim" });
    return false;
}

window.skipThirdPlaceMatch = function() {
    let cur = state.activeTournament.fixtures[state.activeTournament.currentMatchIndex];
    if (!cur || !cur.type || !cur.type.includes("3rd Place")) return;
    cur.played = true; cur.s1 = 0; cur.s2 = 0; cur.skipped = true;
    state.activeTournament.currentMatchIndex++;

    const nextMatch = state.activeTournament.fixtures[state.activeTournament.currentMatchIndex];
    if (nextMatch) {
        const nt1 = state.franchises[nextMatch.t1]?.name || "Team 1";
        const nt2 = state.franchises[nextMatch.t2]?.name || "Team 2";
        state.latestNotification = createNotificationPayload(
            "playoff_skip",
            `🏆 GRAND FINAL UP NEXT: ${nt1} vs ${nt2}!`,
            `3rd Place Playoff skipped — all eyes on the Grand Final table!`,
            "🏆",
            false
        );
    }

    saveDataState();
    refreshCoreUI();
};

function renderAdminEditMatches() {
    const box = document.getElementById("edit-matches-list");
    if (!box) return;
    box.innerHTML = '';
    if (!state.activeTournament.fixtures || state.activeTournament.currentMatchIndex === 0) {
        box.innerHTML = '<p style="color:var(--text-gray); font-size:0.85rem;">No played matches to edit yet.</p>';
        return;
    }
    for (let i = 0; i < state.activeTournament.currentMatchIndex; i++) {
        let f = state.activeTournament.fixtures[i];
        let t1Info = state.franchises[f.t1] || { logo: "⏸️", name: "BYE" };
        let t2Info = state.franchises[f.t2] || { logo: "⏸️", name: "BYE" };
        let matchTitle = f.type ? f.type : `Match ${i + 1}`;
        let div = document.createElement("div");
        div.style.background = "var(--bg-body)";
        div.style.border = "1px solid var(--border-light)";
        div.style.padding = "10px 12px";
        div.style.marginBottom = "8px";
        div.style.borderRadius = "8px";
        div.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;"><span style="color:var(--text-main); font-size:0.85rem; font-weight:700;">${matchTitle}</span><button onclick="promptEditMatch(${i})" class="btn-sm-edit">Edit</button></div>
            <div style="display:flex; align-items:center; gap:8px; font-size:0.8rem; color:var(--text-gray); margin-top:8px; font-weight:600;">
                ${getLogoHTML(t1Info.logo, 'logo-sm')} ${f.s1} <span style="color:var(--suit-red); font-weight:bold;">VS</span> ${f.s2} ${getLogoHTML(t2Info.logo, 'logo-sm')} ${f.k1 ? '(KOT)' : ''} ${f.k2 ? '(KOT)' : ''}
            </div>`;
        box.appendChild(div);
    }
}

window.promptEditMatch = function(index) {
    let f = state.activeTournament.fixtures[index];
    let newS1 = prompt(`New score for ${state.franchises[f.t1].name}:`, f.s1);
    if (newS1 === null) return;
    let newS2 = prompt(`New score for ${state.franchises[f.t2].name}:`, f.s2);
    if (newS2 === null) return;
    newS1 = Number(newS1);
    newS2 = Number(newS2);
    if (!Number.isInteger(newS1) || !Number.isInteger(newS2) || newS1 < 0 || newS2 < 0 || (newS1 + newS2 !== 13)) {
        alert("⚠️ Hands must be whole numbers between 0 and 13 that total 13.");
        return;
    }
    f.s1 = newS1;
    f.s2 = newS2;
    f.k1 = newS1 >= 7 ? confirm(`Did ${state.franchises[f.t1].name} score a KOT?`) : false;
    f.k2 = (!f.k1 && newS2 >= 7) ? confirm(`Did ${state.franchises[f.t2].name} score a KOT?`) : false;
    recalculateEntireTable();
    saveDataState();
    alert("✅ Match updated!");
};

function recalculateEntireTable() {
    let ids = new Set();
    state.activeTournament.fixtures.forEach(f => {
        if (f.t1 && f.t1 !== "BYE") ids.add(f.t1);
        if (f.t2 && f.t2 !== "BYE") ids.add(f.t2);
    });
    state.activeTournament.table = {};
    state.activeTournament.stats = {};
    ids.forEach(id => {
        state.activeTournament.table[id] = { p: 0, w: 0, l: 0, pts: 0, nhr: 0, form: [] };
        state.activeTournament.stats[id] = { hw: 0, hl: 0, kot: 0 };
    });
    for (let i = 0; i < state.activeTournament.fixtures.length; i++) {
        let m = state.activeTournament.fixtures[i];
        if (!m.played || m.type) continue; 
        let t1 = state.activeTournament.table[m.t1];
        let t2 = state.activeTournament.table[m.t2];
        let st1 = state.activeTournament.stats[m.t1];
        let st2 = state.activeTournament.stats[m.t2];
        if (t1 && t2) {
            if (!t1.form) t1.form = [];
            if (!t2.form) t2.form = [];
            t1.p++; t2.p++;
            st1.hw += Number(m.s1); st1.hl += Number(m.s2);
            st2.hw += Number(m.s2); st2.hl += Number(m.s1);
            if (m.k1) st1.kot++;
            if (m.k2) st2.kot++;
            if (Number(m.s1) >= 7) {
                t1.w++; t2.l++; t1.pts += 2;
                t1.form.push('W'); t2.form.push('L');
            } else {
                t2.w++; t1.l++; t2.pts += 2;
                t2.form.push('W'); t1.form.push('L');
            }
            t1.nhr = (st1.hw - st1.hl) + st1.kot;
            t2.nhr = (st2.hw - st2.hl) + st2.kot;
        }
    }
}

window.rebuildPlayoffs = function() {
    if (state.activeTournament.stage === "league" || state.activeTournament.stage === "inactive") {
        alert("You are not in a playoff stage yet.");
        return;
    }
    state.activeTournament.fixtures = state.activeTournament.fixtures.filter(f => !f.type);
    state.activeTournament.currentMatchIndex = state.activeTournament.fixtures.length;
    recalculateEntireTable();
    if (state.activeTournament.format === "cpl_strict") handleCplStrictLeagueConclusion();
    else if (state.activeTournament.format === "cpl_playoffs") {
        state.activeTournament.stage = "league";
        handleCplPlayoffsLeagueConclusion();
    } else if (state.activeTournament.format === "league") {
        state.activeTournament.stage = "league";
        handleLeaguePhaseConclusion();
    }
    saveDataState();
    refreshCoreUI();
};

function refreshCoreUI() {
    if (state.activeTournament.stage === "inactive") {
        document.getElementById("inactive-league-banner").classList.remove("hidden-view");
        document.getElementById("active-league-grid").classList.add("hidden-view");
        document.getElementById("scoring-interface").classList.add("hidden-view");
        document.getElementById("scoring-disabled").classList.remove("hidden-view");
    } else {
        document.getElementById("inactive-league-banner").classList.add("hidden-view");
        document.getElementById("active-league-grid").classList.remove("hidden-view");
        document.getElementById("scoring-interface").classList.remove("hidden-view");
        document.getElementById("scoring-disabled").classList.add("hidden-view");
        
        document.getElementById("active-format-tag").innerText = (state.activeTournament.format || "league").toUpperCase().replace(/_/g, ' ');
        renderLeaderboard();
        renderMatrixAnalytics();
        renderTimelineView();
        renderAdminEditMatches();
        
        let perc = state.activeTournament.fixtures.length ? Math.round((state.activeTournament.currentMatchIndex / state.activeTournament.fixtures.length) * 100) : 0;
        let pFill = document.getElementById("season-progress-fill"); if (pFill) pFill.style.width = `${perc}%`;
        let pTag = document.getElementById("progress-tag"); if (pTag) pTag.innerText = `${perc}%`;
    }
    
    if (state.activeTournament.stage !== "inactive" && state.activeTournament.currentMatchIndex < state.activeTournament.fixtures.length) {
        let cur = state.activeTournament.fixtures[state.activeTournament.currentMatchIndex];
        let t1Info = state.franchises[cur.t1] || { logo: "⏸️", name: "BYE" };
        let t2Info = state.franchises[cur.t2] || { logo: "⏸️", name: "BYE" };
        let lbl1 = document.getElementById("lbl-t1"); if (lbl1) lbl1.innerHTML = `<div style="display:flex; align-items:center; gap:8px;">${getLogoHTML(t1Info.logo, 'logo-sm')} ${t1Info.name}</div>`; 
        let lbl2 = document.getElementById("lbl-t2"); if (lbl2) lbl2.innerHTML = `<div style="display:flex; align-items:center; gap:8px;">${getLogoHTML(t2Info.logo, 'logo-sm')} ${t2Info.name}</div>`;
        let title = document.getElementById("next-match-title"); if (title) title.innerText = cur.type ? cur.type : `Match ${state.activeTournament.currentMatchIndex + 1}`;
        let skipBtn = document.getElementById("btn-skip-3rd"); if (skipBtn) skipBtn.classList.toggle("hidden-view", !(cur.type && cur.type.includes("3rd Place")));
    }
}

function renderLeaderboard() {
    const tbody = document.getElementById("league-standings-body");
    if (!tbody) return;
    tbody.innerHTML = '';
    getSortedTeamIds().forEach((id, idx) => {
        let t = state.activeTournament.table[id];
        let fInfo = state.franchises[id] || { logo: "❓", name: "TBD" }; 
        let formHtml = `<div class="form-container">` + (t.form || []).slice(-3).map(res => `<span class="form-pill form-${res}">${res}</span>`).join('') + `</div>`;
        let streak = (t.form || []).slice(-3).join('');
        let onFire = streak === 'WWW' ? ' 🔥' : '';
        let row = tbody.insertRow();
        row.innerHTML = `<td style="width: 50px;">${window.getRankHTML(idx)}</td><td class="team-col"><div style="display:flex; align-items:center; gap:10px; font-weight:700; color:var(--text-main);">${getLogoHTML(fInfo.logo, 'logo-sm')} <span>${fInfo.name}${onFire}</span></div></td><td>${formHtml}</td><td>${t.p || 0}</td><td>${t.w || 0}</td><td>${t.l || 0}</td><td style="font-weight:800; color:var(--accent);">${t.pts || 0}</td><td style="color:var(--text-main); font-weight:700;">${(t.nhr > 0) ? '+' + t.nhr : (t.nhr || 0)}</td>`;
    });
}

function renderMatrixAnalytics() {
    const grid = document.getElementById("team-matrix-container");
    if (!grid) return;
    grid.innerHTML = '';
    Object.keys(state.activeTournament.stats).forEach(id => {
        let s = state.activeTournament.stats[id] || { hw: 0, hl: 0, kot: 0 }; 
        let fInfo = state.franchises[id] || { logo: "❓", name: "TBD" };
        let card = document.createElement("div");
        card.className = "matrix-card";
        card.innerHTML = `<h4 style="display:flex; align-items:center; gap:10px; color:var(--text-main); font-size:1.05rem; font-weight:700;">${getLogoHTML(fInfo.logo, 'logo-md')} ${fInfo.name}</h4><p style="font-size:0.85rem; color:var(--text-gray); margin-top:12px; font-weight:500;">Hands Won: <b style="color:var(--accent);">${s.hw || 0}</b> | Lost: <b style="color:var(--text-main);">${s.hl || 0}</b><br>KOT Marks: <b style="color:var(--suit-red)">${s.kot || 0}</b></p>`;
        grid.appendChild(card);
    });
}

function renderTimelineView() {
    const box = document.getElementById("timeline-container");
    if (!box) return;
    box.innerHTML = '';
    state.activeTournament.fixtures.forEach((f, i) => {
        let item = document.createElement("div");
        item.className = `timeline-item ${i === state.activeTournament.currentMatchIndex ? 'timeline-active' : ''} ${f.played ? 'timeline-complete' : ''}`;
        let scoreText = f.played ? (f.skipped ? '<i>SKIPPED</i>' : `${f.s1 || 0} - ${f.s2 || 0}`) : 'PENDING';
        let t1Info = state.franchises[f.t1] || { logo: "⏸", name: "BYE" };
        let t2Info = state.franchises[f.t2] || { logo: "⏸️", name: "BYE" };
        
        item.innerHTML = `
            <div style="width: 100%;">
                <div style="text-align:center; color:var(--accent-dark); font-size:0.85rem; font-weight:700; text-transform:uppercase; margin-bottom: 15px; letter-spacing:1px;">${f.type ? f.type : `Match ${i + 1}`}</div>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
                    <div style="display:flex; flex-direction:column; align-items:center; text-align:center; flex:1; width:40%;">
                        ${getLogoHTML(t1Info.logo, 'logo-md')}
                        <span style="font-size:0.75rem; margin-top:8px; line-height:1.2; font-weight:600; color:var(--text-main);">${t1Info.name}</span>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:center; gap: 8px;">
                        <span style="font-size:0.7rem; font-weight:800; color:var(--bg-body); background:var(--accent-dark); padding:4px 8px; border-radius:4px;">VS</span>
                        <span style="font-size:1rem; font-weight:800; color:${f.played ? 'var(--accent)' : 'var(--text-gray)'};">${scoreText}</span>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:center; text-align:center; flex:1; width:40%;">
                        ${getLogoHTML(t2Info.logo, 'logo-md')}
                        <span style="font-size:0.75rem; margin-top:8px; line-height:1.2; font-weight:600; color:var(--text-main);">${t2Info.name}</span>
                    </div>
                </div>
            </div>`;
        box.appendChild(item);
    });
}

function renderSeasonArchiveList() {
    const box = document.getElementById("season-btn-list");
    if (!box) return;
    box.innerHTML = '';
    if (!state.history) return;
    state.history.forEach((h, index) => {
        let btn = document.createElement("button");
        btn.className = "season-btn";
        btn.innerHTML = `<div style="display:flex; align-items:center; gap:10px;">🏆 <span style="font-weight:600; font-size:0.85rem; color:var(--text-gray);">${h.season}</span> <span style="color:var(--text-main);">${h.champion}</span></div>`;
        btn.onclick = () => window.showSeasonDetails(index, btn);
        box.appendChild(btn);
    });
}

window.renderAdminHistory = function() {
    const box = document.getElementById("admin-history-list");
    if (!box) return;
    box.innerHTML = '';
    if (!state.history || state.history.length === 0) {
        box.innerHTML = '<p style="color:var(--text-gray); font-size:0.9rem;">No archived seasons found.</p>';
        return;
    }
    state.history.forEach((h, index) => {
        let div = document.createElement("div");
        div.style.display = "flex"; div.style.justifyContent = "space-between"; div.style.alignItems = "center"; div.style.background = "var(--bg-body)"; div.style.border = "1px solid var(--border-light)"; div.style.padding = "10px"; div.style.marginBottom = "8px"; div.style.borderRadius = "8px";
        div.innerHTML = `<span style="color:var(--text-main); font-size:0.9rem; font-weight:700;">🏆 ${h.season} — ${h.champion}</span><div><button onclick="editSeasonChamp(${index})" class="btn-sm-edit">✏️ Edit</button> <button onclick="deleteSeason(${index})" class="btn-danger" style="padding: 4px 8px; width:auto; margin-left:5px;">🗑️</button></div>`;
        box.appendChild(div);
    });
};

window.editSeasonChamp = function(index) {
    let newChamp = prompt(`Override Champion:\n(Current: ${state.history[index].champion})`, state.history[index].champion);
    if (newChamp && newChamp.trim() !== state.history[index].champion) {
        let trimmed = newChamp.trim();
        state.history[index].champion = trimmed;
        let matchedTeam = Object.values(state.franchises).find(f => f.name.toLowerCase() === trimmed.toLowerCase());
        if (matchedTeam) state.history[index].logo = matchedTeam.logo;
        saveDataState();
        renderSeasonArchiveList();
        window.renderDefaultArchiveView();
        window.renderAllTimeRecords();
        window.renderAdminHistory();
        alert("✅ Champion overridden!");
    }
};

window.deleteSeason = function(index) {
    if (!confirm(`⚠️ WARNING: Delete ${state.history[index].season} permanently?`)) return;
    state.history.splice(index, 1);
    state.history.forEach((h, i) => { h.season = `Season ${i + 1}`; });
    saveDataState();
    stopAllAudio();
    renderSeasonArchiveList();
    window.renderDefaultArchiveView();
    window.renderAllTimeRecords();
    window.renderAdminHistory();
};