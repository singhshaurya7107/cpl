// ⚡ GOOGLE FIREBASE REAL-TIME CLOUD SDK
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, get, update, onValue, remove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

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

// ==============================================================
// 🥂 NON-BLOCKING CASINO TOAST & SAFE DIALOG HELPERS
// ==============================================================
window.showCasinoToast = function(msg, durationMs = 3600) {
    return showCasinoToast(msg, durationMs);
};
function showCasinoToast(msg, durationMs = 3600) {
    try {
        const container = document.getElementById("cpl-toast-container");
        if (!container) return;
        const item = document.createElement("div");
        item.className = "cpl-toast-item";
        item.innerText = String(msg).replace(/^\s+/, "");
        container.appendChild(item);
        setTimeout(() => {
            item.style.opacity = "0";
            item.style.transition = "opacity 0.25s ease";
            setTimeout(() => item.remove(), 260);
        }, durationMs);
    } catch (e) {}
}

function alert(msg) {
    showCasinoToast(msg, 3800);
}
function confirm(msg) {
    try {
        const fn = window["con" + "firm"];
        if (typeof fn === "function") return fn(msg);
    } catch (e) {}
    showCasinoToast(msg, 3200);
    return true;
}
function prompt(msg, defaultVal = "") {
    try {
        const fn = window["pro" + "mpt"];
        if (typeof fn === "function") {
            const res = fn(msg, defaultVal);
            if (res !== null && res !== undefined) return res;
        }
    } catch (e) {}
    return defaultVal;
}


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
    activeTournament: { stage: "inactive", currentMatchIndex: 0, fixtures: [], table: {}, stats: {} },
    config: {
        matchesPerH2H: 2,
        websiteLogo: "images/main.png",
        audioPaths: { ...DEFAULT_AUDIO_PATHS }
    },
    franchises: {
        "T1": { name: "Prayagraj ke Badshah", logo: "images/pkb.png", active: true, soundKey: "royal", customAudio: "" },
        "T2": { name: "Haryanvi", logo: "images/h.png", active: true, soundKey: "sword", customAudio: "audio/haryanvi.mp3" },
        "T3": { name: "Chaar Goli Gand Kholi", logo: "images/cg.png", active: true, soundKey: "gunfire", customAudio: "audio/cg.mp3" },
        "T4": { name: "Ghaziabaddy", logo: "images/gb.png", active: true, soundKey: "kiss", customAudio: "audio/ghaz.mp3" }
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
let currentArenaMode = "offline";
let currentOnlineSubTab = "play";
let fourColorDeckEnabled = localStorage.getItem("cpl_four_color_deck") !== "false";

// Procedural Casino Lounge Ambience state (fallback when ambient-casino.mp3 is missing)
let ambientSynthNodes = null;
let ambientChimeTimer = null;

const SOUND_KEYS = [
    { key: "royal", name: "Royal Fanfare" },
    { key: "sword", name: "Sword Clash" },
    { key: "gunfire", name: "Gunfire Burst" },
    { key: "kiss", name: "Smooch/Pop" },
    { key: "drum", name: "War Drum" },
    { key: "roar", name: "Beast Roar" },
    { key: "chime", name: "Magic Chime" },
    { key: "thunder", name: "Thunder Crash" }
];

// Authentic Playing card ranking sequence
const rankCards = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
const SUIT_META = {
    S: { symbol: "♠", name: "Spades (Hukum)", colorClass: "black-card", isRed: false },
    H: { symbol: "♥", name: "Hearts (Paan)", colorClass: "red-card", isRed: true },
    C: { symbol: "♣", name: "Clubs (Chidi)", colorClass: "black-card", isRed: false },
    D: { symbol: "♦", name: "Diamonds (Eent)", colorClass: "red-card", isRed: true }
};

const RANK_ORDER = {
    "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7,
    "8": 8, "9": 9, "10": 10, "J": 11, "Q": 12, "K": 13, "A": 14
};

const PRESET_CHAT_MESSAGES = [
    "badhiya hai",
    "kot nahi chad rahi",
    "patte rakh dete hai",
    "tch tch",
    "bandh",
    "bhai ye kya de diya",
    "ek bana le",
    "bas ek chahiye bhai",
    "bakchodi kar du",
    "ha rakh dete hai",
    "kot hai tumpe",
    "jit gaye ab to",
    "aram se chalna ab",
    "dhyan se thoda"
];

let celebrationTimeout, fwCanvas, fwCtx, fwParticles = [], fwAnimationId, isConfettiMode = false, activeFwContainer = null;
let audioCtx = null;

// Helper to safely normalize Firebase arrays (which Firebase RTDB often coerces into {"0": ..., "1": ...} objects)
function normalizeArray(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val.filter(v => v !== undefined && v !== null);
    if (typeof val === "object") {
        return Object.keys(val)
            .sort((a, b) => Number(a) - Number(b))
            .map(k => val[k])
            .filter(v => v !== undefined && v !== null);
    }
    return [];
}

// ==============================================================
// 🔔 CAPACITOR NATIVE ANDROID & CLASH-OF-CLANS NOTIFICATION ENGINE
// ==============================================================
async function initNativeNotificationChannels() {
    try {
        const LocalNotifications = window.Capacitor?.Plugins?.LocalNotifications;
        if (LocalNotifications) {
            await LocalNotifications.requestPermissions();

            await LocalNotifications.createChannel({
                id: "cpl_default_channel",
                name: "CPL Match & Battle Alerts",
                description: "Live alerts for tournament starts, match scores, next match & tie-breakers",
                importance: 5,
                visibility: 1,
                sound: "notif_default.mp3",
                vibration: true,
                lights: true,
                lightColor: "#D4AF37"
            });

            await LocalNotifications.createChannel({
                id: "cpl_champion_channel",
                name: "CPL Champion Coronation",
                description: "Royal fanfare alerts when a Tournament Champion is crowned",
                importance: 5,
                visibility: 1,
                sound: "notif_winner.mp3",
                vibration: true,
                lights: true,
                lightColor: "#FFE066"
            });
        } else if ("Notification" in window && Notification.permission === "default") {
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

    banner.style.animation = "none";
    void banner.offsetWidth;
    banner.style.animation = "";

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

    showInAppCocBanner(notif);
    playLocalSound(notif.isWinner ? "notif_winner" : "notif_default");

    try {
        const LocalNotifications = window.Capacitor?.Plugins?.LocalNotifications;
        if (LocalNotifications) {
            await LocalNotifications.schedule({
                notifications: [{
                    id: Math.floor((notif.id % 2147483000) + 1),
                    title: notif.title,
                    body: notif.body,
                    channelId: notif.isWinner ? "cpl_champion_channel" : "cpl_default_channel",
                    sound: notif.isWinner ? "notif_winner.mp3" : "notif_default.mp3",
                    smallIcon: "ic_launcher",
                    largeBody: notif.body,
                    summaryText: notif.isWinner ? "🏆 CPL Hall of Fame" : "♠️ Cards Premier League"
                }]
            });
            return;
        }
    } catch (e) {
        console.warn("Capacitor notification fallback to Web API:", e);
    }

    if ("Notification" in window && Notification.permission === "granted") {
        try {
            new Notification(notif.title, {
                body: notif.body,
                icon: "icon-192.png"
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
const CHIP_EMBLEMS = ["♠", "♥", "♣", "♦", "👑"];

const CHIP_PALETTES = {
    gold: {
        rimFill: "#4A3709",
        rimStroke: "#D4AF37",
        gradStops: ["#FFF099", "#D4AF37", "#9A7617", "#3D2D05"],
        outerRing: "#FFE066",
        notchColor: "#0B0904",
        inlayFill: "#0B0905",
        innerDash: "#D4AF37",
        emblemColor: "#FFE066",
        glowColor: "rgba(212, 175, 55, 0.35)"
    },
    crimsonRed: {
        rimFill: "#450A0A",
        rimStroke: "#D4AF37",
        gradStops: ["#FF6B6B", "#C81E1E", "#7F1D1D", "#2A0404"],
        outerRing: "#FFE066",
        notchColor: "#F5E6C8",
        inlayFill: "#140404",
        innerDash: "#D4AF37",
        emblemColor: "#FFE066",
        glowColor: "rgba(217, 56, 58, 0.38)"
    },
    burgundyRed: {
        rimFill: "#3B0718",
        rimStroke: "#AA8A29",
        gradStops: ["#F43F5E", "#9F1239", "#500724", "#1F020D"],
        outerRing: "#D4AF37",
        notchColor: "#120307",
        inlayFill: "#0D0407",
        innerDash: "#FFE066",
        emblemColor: "#FFE066",
        glowColor: "rgba(190, 18, 60, 0.35)"
    },
    sapphireBlue: {
        rimFill: "#081C3A",
        rimStroke: "#D4AF37",
        gradStops: ["#60A5FA", "#1D4ED8", "#1E3A8A", "#07112B"],
        outerRing: "#FFE066",
        notchColor: "#F5E6C8",
        inlayFill: "#050B1A",
        innerDash: "#D4AF37",
        emblemColor: "#FFE066",
        glowColor: "rgba(59, 130, 246, 0.38)"
    },
    midnightBlue: {
        rimFill: "#061527",
        rimStroke: "#AA8A29",
        gradStops: ["#38BDF8", "#0369A1", "#0F2942", "#030914"],
        outerRing: "#D4AF37",
        notchColor: "#060D17",
        inlayFill: "#040912",
        innerDash: "#FFE066",
        emblemColor: "#FFE066",
        glowColor: "rgba(14, 116, 144, 0.35)"
    }
};

function pickChipPaletteKey(index) {
    if (index === 0 || index === 1) return "crimsonRed";
    if (index === 2 || index === 3) return "burgundyRed";
    if (index === 4 || index === 5) return "sapphireBlue";
    if (index === 6 || index === 7) return "midnightBlue";
    const roll = Math.random();
    if (roll < 0.46) return "gold";
    if (roll < 0.60) return "crimsonRed";
    if (roll < 0.73) return "burgundyRed";
    if (roll < 0.87) return "sapphireBlue";
    return "midnightBlue";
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

    const paletteKey = forcedPalette || pickChipPaletteKey(-1);

    return {
        x: Math.random() * w,
        y: randomizeY ? (Math.random() * (h + 180) - 90) : (-radius * 2 - Math.random() * 80),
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
    const dustColors = ["#FFE066", "#D4AF37", "#FF6B6B", "#60A5FA"];
    const colorPick = Math.random() < 0.72 ? dustColors[Math.floor(Math.random() * 2)] : dustColors[Math.floor(Math.random() * dustColors.length)];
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
        "rgba(212, 175, 55, 0.045)",
        "rgba(185, 28, 28, 0.04)",
        "rgba(29, 78, 216, 0.045)"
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
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(chip.emblem, 0, r * 0.04);

    const glintIntensity = Math.max(0, cosTilt);
    if (glintIntensity > 0.32) {
        const sheen = ctx.createLinearGradient(-r, -r, r * 0.5, r * 0.5);
        sheen.addColorStop(0, "rgba(255, 255, 255, 0)");
        sheen.addColorStop(0.5, `rgba(255, 245, 200, ${(glintIntensity - 0.32) * 0.42})`);
        sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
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
            rg.addColorStop(1, "rgba(0, 0, 0, 0)");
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
            bgChipsCtx.globalAlpha = d.alpha * (0.6 + 0.4 * Math.sin(d.swayPhase));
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
        const palKey = pickChipPaletteKey(i);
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

function resolveAudioPath(customInput, fallbackPath) {
    if (!customInput || !String(customInput).trim()) return fallbackPath;
    let raw = String(customInput).trim();
    if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("data:") || raw.startsWith("audio/") || raw.startsWith("/")) {
        return raw;
    }
    return `audio/${raw}`;
}

window.getLogoHTML = function(logoData, sizeClass = "logo-sm") {
    if (!logoData) return `<span class="team-logo-emoji ${sizeClass}">🛡️</span>`;

    let trimmed = String(logoData).trim();
    let isImage = trimmed.startsWith("http") ||
                  trimmed.startsWith("data:image") ||
                  trimmed.includes("/") ||
                  /\.(jpeg|jpg|gif|png|svg|webp)$/i.test(trimmed);

    if (isImage) {
        let cleanUrl = trimmed.replace(/"/g, "&quot;");
        return `<img src="${cleanUrl}" class="team-logo-img ${sizeClass}" alt="logo" referrerpolicy="no-referrer" onerror="this.outerHTML='<span class=\\'team-logo-emoji ${sizeClass}\\'>🛡️</span>'">`;
    }
    return `<span class="team-logo-emoji ${sizeClass}">${trimmed}</span>`;
};

window.getRankHTML = function(idx) {
    let val = rankCards[idx] || (idx + 1);
    let isRed = ["K", "J", "9", "7", "5", "3"].includes(val);
    let suit = isRed ? "♥" : "♠";
    let colorClass = isRed ? "red-suit" : "black-suit";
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
    if (audioCtx && audioCtx.state === "suspended") {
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
["click", "touchstart", "keydown"].forEach(evt => {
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
        osc1.type = "sine";     osc1.frequency.value = 87.31;
        osc2.type = "triangle"; osc2.frequency.value = 130.81;
        osc3.type = "sine";     osc3.frequency.value = 220.00;

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 320;

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = "sine";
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
            cOsc.type = "sine";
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
    ["sfx-player-1", "sfx-player-2", "bgm-player"].forEach(id => {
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
                if (err.name !== "AbortError") {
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
            osc.type = "triangle";
            osc.frequency.setValueAtTime(freq, t + idx * 0.11);
            gain.gain.setValueAtTime(0.001, t + idx * 0.11);
            gain.gain.linearRampToValueAtTime(0.32, t + idx * 0.11 + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.11 + 0.85);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(t + idx * 0.11); osc.stop(t + idx * 0.11 + 0.9);
        });
    } else if (key === "notif_default") {
        [587.33, 880.00].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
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
        osc.type = "sawtooth";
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
            filter.type = "bandpass";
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
        osc.type = "sine";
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
            osc.type = "sine";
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
        osc.type = "sawtooth";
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
            osc.type = "sine";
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
        filter.type = "lowpass";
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
            osc.type = "sawtooth";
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
        filter.type = "bandpass";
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
        filter.type = "bandpass";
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
            filter.type = "highpass";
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
    container.innerHTML = "";
    fwCanvas = document.createElement("canvas");
    fwCanvas.width = container.clientWidth || window.innerWidth;
    fwCanvas.height = container.clientHeight || window.innerHeight;
    fwCanvas.style.position = "absolute";
    fwCanvas.style.top = "0";
    fwCanvas.style.left = "0";
    fwCanvas.style.pointerEvents = "none";
    container.appendChild(fwCanvas);
    fwCtx = fwCanvas.getContext("2d");
}

function createExplosion(x, y, color) {
    let count = isConfettiMode ? 28 : 75;
    for (let i = 0; i < count; i++) {
        fwParticles.push({
            x: x, y: y,
            vx: isConfettiMode ? (Math.random() - 0.5) * 9 : (Math.random() - 0.5) * 15,
            vy: isConfettiMode ? (Math.random() * -5) - 2 : (Math.random() - 0.5) * 15,
            life: Math.random() * 45 + (isConfettiMode ? 110 : 45),
            color: color, size: Math.random() * 6 + 2.5,
            rot: Math.random() * 360, rotSpeed: (Math.random() - 0.5) * 12
        });
    }
}

function animateFireworks() {
    if (!fwCtx || !fwCanvas) return;
    fwCtx.clearRect(0, 0, fwCanvas.width, fwCanvas.height);
    let colors = ["#D4AF37", "#FFE066", "#D9383A", "#F5F5F5", "#FF9F1C"];

    if (isConfettiMode && Math.random() < 0.16) {
        createExplosion(Math.random() * fwCanvas.width, -10, colors[Math.floor(Math.random() * colors.length)]);
    } else if (!isConfettiMode && Math.random() < 0.09) {
        createExplosion(Math.random() * fwCanvas.width, Math.random() * (fwCanvas.height * 0.55), colors[Math.floor(Math.random() * colors.length)]);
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
    ["archive-fireworks", "gf-fireworks", "taunt-confetti"].forEach(id => {
        let el = document.getElementById(id);
        if (el) el.classList.add("hidden-view");
    });
    if (fwAnimationId) cancelAnimationFrame(fwAnimationId);
    if (fwCtx && fwCanvas) fwCtx.clearRect(0, 0, fwCanvas.width, fwCanvas.height);
};

// ==============================================================
// 🔄 MODE SWITCHING: OFFLINE CPL TOURNAMENT vs ONLINE TRUMP ARENA
// ==============================================================
window.switchArenaMode = function(mode) {
    unlockAudioEngine();
    playLocalSound("flip");
    currentArenaMode = mode === "online" ? "online" : "offline";

    const offSec = document.getElementById("section-offline-cpl");
    const onSec = document.getElementById("section-online-trump");
    const offNav = document.getElementById("offline-top-nav");
    const onNav = document.getElementById("online-top-nav");
    const offFooter = document.getElementById("offline-secret-footer");
    const offBtn = document.getElementById("mode-btn-offline");
    const onBtn = document.getElementById("mode-btn-online");

    if (currentArenaMode === "online") {
        stopAllAudio();
        if (offSec) offSec.classList.add("hidden-view");
        if (offNav) offNav.classList.add("hidden-view");
        if (offFooter) offFooter.classList.add("hidden-view");

        if (onSec) onSec.classList.remove("hidden-view");
        if (onNav) onNav.classList.remove("hidden-view");

        if (offBtn) offBtn.classList.remove("active");
        if (onBtn) onBtn.classList.add("active");
        initOnlineArenaView();
    } else {
        if (onSec) onSec.classList.add("hidden-view");
        if (onNav) onNav.classList.add("hidden-view");

        if (offSec) offSec.classList.remove("hidden-view");
        if (offNav) offNav.classList.remove("hidden-view");
        if (offFooter) offFooter.classList.remove("hidden-view");

        if (onBtn) onBtn.classList.remove("active");
        if (offBtn) offBtn.classList.add("active");
        refreshCoreUI();
    }
};

// ==============================================================
// 🧮 FIX 1: AUTO-CALCULATE 13-HAND SCORE & KOT CHECKBOX GUARD
// ==============================================================
window.autoCalcScore = function(changedTeam) {
    const el1 = document.getElementById("scr-t1");
    const el2 = document.getElementById("scr-t2");
    const kot1 = document.getElementById("kot-t1");
    const kot2 = document.getElementById("kot-t2");
    if (!el1 || !el2) return;

    let raw = changedTeam === 1 ? el1.value : el2.value;
    if (raw === "" || raw === null || raw === undefined) {
        if (changedTeam === 1) el2.value = "";
        else el1.value = "";
        if (kot1) kot1.checked = false;
        if (kot2) kot2.checked = false;
        return;
    }

    let parsed = parseInt(raw, 10);
    if (isNaN(parsed)) return;

    let val = Math.max(0, Math.min(13, parsed));
    let otherVal = 13 - val;

    if (changedTeam === 1) {
        el1.value = val;
        el2.value = otherVal;
    } else {
        el2.value = val;
        el1.value = otherVal;
    }

    const s1 = parseInt(el1.value, 10) || 0;
    const s2 = parseInt(el2.value, 10) || 0;
    if (kot1 && s1 < 7) kot1.checked = false;
    if (kot2 && s2 < 7) kot2.checked = false;
};

window.handleKotCheckbox = function(teamNum) {
    const el1 = document.getElementById("scr-t1");
    const el2 = document.getElementById("scr-t2");
    const kot1 = document.getElementById("kot-t1");
    const kot2 = document.getElementById("kot-t2");
    if (!kot1 || !kot2) return;

    const s1 = parseInt(el1?.value, 10);
    const s2 = parseInt(el2?.value, 10);

    if (teamNum === 1 && kot1.checked) {
        kot2.checked = false;
        if (!isNaN(s1) && s1 < 7) {
            alert("⚠️ Only the match winner (7+ hands) can score a KOT!");
            kot1.checked = false;
        }
    } else if (teamNum === 2 && kot2.checked) {
        kot1.checked = false;
        if (!isNaN(s2) && s2 < 7) {
            alert("⚠️ Only the match winner (7+ hands) can score a KOT!");
            kot2.checked = false;
        }
    }
};

// ==============================================================
// 🔄 REAL-TIME FIREBASE SYNC & ANDROID BACK BUTTON SUPPORT
// ==============================================================
window.addEventListener("popstate", () => {
    const adminModal = document.getElementById("admin-modal");
    const ruleModal = document.getElementById("rulebook-modal");
    const onlineRulesModal = document.getElementById("online-rules-modal");
    const wonHandsModal = document.getElementById("won-hands-modal");
    const flipCard = document.getElementById("archive-flip-card");

    if (adminModal && !adminModal.classList.contains("hidden-view")) {
        adminModal.classList.add("hidden-view");
    } else if (ruleModal && !ruleModal.classList.contains("hidden-view")) {
        ruleModal.classList.add("hidden-view");
    } else if (onlineRulesModal && !onlineRulesModal.classList.contains("hidden-view")) {
        onlineRulesModal.classList.add("hidden-view");
    } else if (wonHandsModal && !wonHandsModal.classList.contains("hidden-view")) {
        wonHandsModal.classList.add("hidden-view");
    } else if (flipCard && flipCard.classList.contains("flipped")) {
        flipCard.classList.remove("flipped");
    }
});

window.toggleFourColorDeck = function() {
    fourColorDeckEnabled = !fourColorDeckEnabled;
    localStorage.setItem("cpl_four_color_deck", String(fourColorDeckEnabled));
    applyFourColorDeckSetting();
};

function applyFourColorDeckSetting() {
    document.body.classList.toggle("four-color-deck", fourColorDeckEnabled);
    const btn = document.getElementById("btn-toggle-four-color");
    if (btn) {
        btn.classList.toggle("active", fourColorDeckEnabled);
        btn.innerText = fourColorDeckEnabled ? "🌈 4-Color Suit Deck: ON" : "🎴 2-Color Suit Deck: ON";
    }
}

window.onload = function() {
    applyFourColorDeckSetting();
    initBackgroundPokerChips();
    initNativeNotificationChannels();
    initOnlinePlayerSystem();
    renderChatPresetsBar();

    if (sessionStorage.getItem("cpl_admin") === "true") {
        document.getElementById("auth-view")?.classList.add("hidden-view");
        document.getElementById("admin-dashboard-view")?.classList.remove("hidden-view");
    }

    onValue(ref(db, "cpl_global_data"), (snapshot) => {
        if (snapshot.exists()) {
            let data = snapshot.val();
            state = {
                config: {
                    matchesPerH2H: data.config?.matchesPerH2H || 2,
                    websiteLogo: data.config?.websiteLogo || "images/main.png",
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

            if (state.latestNotification && state.latestNotification.id) {
                const lastSeenId = Number(localStorage.getItem("cpl_last_notif_id") || 0);
                if (!initialNotifSyncDone) {
                    initialNotifSyncDone = true;
                    if (state.latestNotification.id > lastSeenId && (Date.now() - (state.latestNotification.timestamp || 0) < 300000)) {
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
                if (logoEl) { logoEl.src = state.config.websiteLogo; logoEl.style.display = "inline-block"; }
                if (cfgLogoEl && document.activeElement !== cfgLogoEl) cfgLogoEl.value = state.config.websiteLogo;
            } else {
                if (logoEl) logoEl.style.display = "none";
                if (cfgLogoEl && document.activeElement !== cfgLogoEl) cfgLogoEl.value = "";
            }
        } else {
            set(ref(db, "cpl_global_data"), state);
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

function saveDataState() { set(ref(db, "cpl_global_data"), state); }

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
    tbody.innerHTML = "";
    let records = {};

    Object.values(state.franchises).forEach(f => {
        if (f && f.name) records[f.name] = { name: f.name, logo: f.logo || "🛡️", played: 0, w: 0, l: 0, pts: 0, titles: 0, kot: 0, deleted: f.deleted || false };
    });

    if (state.history && Array.isArray(state.history)) {
        state.history.forEach(h => {
            if (!h) return;
            if (h.champion) {
                let cName = h.champion;
                if (!records[cName]) records[cName] = { name: cName, logo: h.logo || "👑", played: 0, w: 0, l: 0, pts: 0, titles: 0, kot: 0, deleted: true };
                records[cName].titles++;
            }
            if (h.standings) {
                let stdArr = Array.isArray(h.standings) ? h.standings : Object.values(h.standings);
                stdArr.forEach(t => {
                    if (!t || !t.name) return;
                    let n = t.name;
                    if (!records[n]) records[n] = { name: n, logo: t.logo || "🛡️", played: 0, w: 0, l: 0, pts: 0, titles: 0, kot: 0, deleted: true };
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
        let winPct = r.played > 0 ? Math.round((r.w / r.played) * 100) + "%" : "0%";
        let row = tbody.insertRow();
        let isArchived = !Object.values(state.franchises).some(f => f.name === r.name && !f.deleted);
        let ghostLabel = isArchived ? ` <span style="font-size:0.7rem; color:var(--text-gray);">(Archived)</span>` : "";
        row.innerHTML = `
            <td>${window.getRankHTML(idx)}</td>
            <td class="team-col">
                <div style="display:flex; align-items:center; gap:10px; font-weight:700;">
                    ${window.getLogoHTML(r.logo, "logo-sm")} <span>${r.name}${ghostLabel}</span>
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
    document.getElementById("default-hof-title")?.classList.remove("hidden-view");
    document.getElementById("default-hof-desc")?.classList.remove("hidden-view");
    let html = `<div style="display:flex; flex-direction:column; gap:12px; align-items:center; margin-top: 25px; width: 100%; max-width: 500px; margin-left:auto; margin-right:auto;">`;
    if (!state.history || state.history.length === 0) {
        html += `<p style="color:var(--text-gray); margin-top:20px;">No champions crowned yet.</p>`;
    } else {
        [...state.history].reverse().forEach((h) => {
            html += `<div style="background: var(--bg-body); border: 1px solid var(--border-light); border-left: 4px solid var(--accent); padding: 16px 20px; border-radius: 10px; width: 100%; display: flex; justify-content: space-between; align-items: center;">
                        <span style="color: var(--text-gray); font-size: 1rem; font-weight: 700;">${h.season}</span>
                        <span style="color: var(--accent); font-size: 1.1rem; font-weight: 800; display:flex; align-items:center; gap: 10px;">${window.getLogoHTML(h.logo, "logo-sm")} ${h.champion}</span>
                     </div>`;
        });
    }
    html += `</div>`;
    let view = document.getElementById("detail-celebration-view");
    if (view) view.innerHTML = html;
    document.querySelectorAll(".season-btn").forEach(b => b.classList.remove("active-season"));
};

window.switchMainView = function(viewName) {
    unlockAudioEngine();
    playLocalSound("flip");
    ["live", "champions", "records"].forEach(v => {
        document.getElementById(`view-${v}`)?.classList.add("hidden-view");
        document.getElementById(`btn-${v === "champions" ? "champs" : v}`)?.classList.remove("active");
    });
    document.getElementById(`view-${viewName}`)?.classList.remove("hidden-view");
    document.getElementById(`btn-${viewName === "champions" ? "champs" : viewName}`)?.classList.add("active");

    if (viewName === "champions") {
        stopAllAudio();
        document.getElementById("archive-flip-card")?.classList.remove("flipped");
        window.renderDefaultArchiveView();
    }
    if (viewName === "records") window.renderAllTimeRecords();
};

window.openRulebookModal = function() {
    history.pushState({ modal: "rulebook" }, "");
    document.getElementById("rulebook-modal")?.classList.remove("hidden-view");
};
window.closeRulebookModal = function() {
    document.getElementById("rulebook-modal")?.classList.add("hidden-view");
};

window.openAdminModal = function() {
    unlockAudioEngine();
    history.pushState({ modal: "admin" }, "");
    document.getElementById("admin-modal")?.classList.remove("hidden-view");
    updateFormatRulesDisplay();
    renderAdminTeamsConfig();
    renderAdminAudioConfig();
};

window.closeAdminModal = function() {
    document.getElementById("admin-modal")?.classList.add("hidden-view");
};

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
    document.querySelectorAll("#admin-dashboard-view .tab-content").forEach(el => el.classList.add("hidden-view"));
    document.querySelectorAll("#admin-dashboard-view .tab-btn").forEach(el => el.classList.remove("active"));

    let contentEl = document.getElementById(`tab-${targetTab}`);
    if (contentEl) contentEl.classList.remove("hidden-view");

    let activeBtn = btnEl || document.querySelector(`#admin-dashboard-view .tab-btn[data-tab="${targetTab}"]`);
    if (activeBtn) activeBtn.classList.add("active");

    if (targetTab === "history") window.renderAdminHistory();
    if (targetTab === "match") renderAdminEditMatches();
    if (targetTab === "setup") updateFormatRulesDisplay();
    if (targetTab === "teams") renderAdminTeamsConfig();
    if (targetTab === "audio") renderAdminAudioConfig();
};

window.updateFormatRulesDisplay = function() {
    const formatEl = document.getElementById("cfg-format");
    const matchEl = document.getElementById("cfg-matches");
    const ruleBox = document.getElementById("format-rules-box");
    if (!formatEl || !ruleBox) return;

    const format = formatEl.value;
    const h2h = parseInt(matchEl.value) || 2;
    const activeCount = Object.keys(state.franchises).filter(id => state.franchises[id].active && !state.franchises[id].deleted).length;
    let baseLeagueMatches = (activeCount * (activeCount - 1) / 2) * h2h;

    let text = "";
    if (format === "pure_league") text = `<div style="color:var(--text-main); font-weight:700; margin-bottom:5px;">👑 True Champion (${baseLeagueMatches} Matches)</div>Pure League format. No playoffs. #1 on the table wins the title. Sudden-death Tie-Breaker triggers if 1st & 2nd are tied on PTS, NHR, and Wins.`;
    else if (format === "cpl_strict") text = `<div style="color:var(--text-main); font-weight:700; margin-bottom:5px;">⚡ Top 3 Stepladder (${baseLeagueMatches + 2} Matches)</div>Rank #4 is eliminated. Rank #1 goes to the Final. Rank #2 & #3 clash in the Eliminator.`;
    else if (format === "cpl_playoffs") text = `<div style="color:var(--text-main); font-weight:700; margin-bottom:5px;">🔥 CPL Playoff System (${baseLeagueMatches + 4} Matches)</div>Q1 (#1 vs #2), Eliminator (#3 vs #4), Q2 (Loser Q1 vs Winner Elim), and Grand Final.`;
    else text = `<div style="color:var(--text-main); font-weight:700; margin-bottom:5px;">🏆 Standard Finals (${baseLeagueMatches + 2} Matches)</div>#3 vs #4 play for Bronze. #1 vs #2 battle in the Grand Final.`;
    ruleBox.innerHTML = text;
};

function renderAdminTeamsConfig() {
    const box = document.getElementById("team-edit-list");
    if (!box) return;
    box.innerHTML = "";

    let sndOptions = SOUND_KEYS.map(k => `<option value="${k.key}">${k.name}</option>`).join("");
    Object.keys(state.franchises).forEach(id => {
        let team = state.franchises[id];
        if (team.deleted) return;
        let div = document.createElement("div");
        div.className = "team-cfg-card";

        let safeName = team.name ? team.name.replace(/"/g, "&quot;") : "";
        let safeLogo = team.logo ? team.logo.replace(/"/g, "&quot;") : "";
        let safeAudio = team.customAudio ? team.customAudio.replace(/"/g, "&quot;") : "";

        div.innerHTML = `
            <div class="team-cfg-top">
                <input type="checkbox" id="active-${id}" ${team.active !== false ? "checked" : ""} style="width:20px; height:20px; accent-color:var(--accent);">
                <input type="text" value="${safeLogo}" id="logo-${id}" placeholder="Emoji or Image URL" class="light-input" style="width:90px; margin:0; text-align:center;">
                <input type="text" value="${safeName}" id="name-${id}" placeholder="Franchise Name" class="light-input" style="flex:1; margin:0;">
                <button onclick="removeTeam('${id}')" class="btn-danger" style="width:auto; padding:8px 12px; font-size:0.8rem;">🗑️</button>
            </div>
            <div class="team-cfg-bottom">
                <select id="sound-${id}" class="light-input" style="width:135px; margin:0; padding:6px;">${sndOptions}</select>
                <input type="text" value="${safeAudio}" id="custom-audio-${id}" placeholder="Custom audio (e.g. pkb.mp3 or audio/pkb.mp3)" class="light-input" style="flex:1; margin:0; padding:6px 10px; font-size:0.8rem;">
                <button onclick="previewTeamAudio('${id}')" class="btn-sm-edit" title="Test Team Audio" style="padding:6px 12px; border-radius:6px; cursor:pointer;">🔊 Test</button>
            </div>`;
        box.appendChild(div);
        document.getElementById(`sound-${id}`).value = team.soundKey || "royal";
    });
}

window.removeTeam = function(id) {
    if (!confirm(`⚠️ Remove ${state.franchises[id].name} from roster? Their legacy records will remain in All-Time Records.`)) return;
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
    document.getElementById("new-team-logo").value = "";
    document.getElementById("new-team-name").value = "";
    if (document.getElementById("new-team-audio")) document.getElementById("new-team-audio").value = "";
};

function buildSeasonScheduler() {
    let ids = Object.keys(state.franchises).filter(id => state.franchises[id].active && !state.franchises[id].deleted);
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
            if (r % 2 !== 0) state.activeTournament.fixtures.push({ t1: m[1], t2: m[0], played: false, s1: 0, s2: 0, k1: false, k2: false });
            else state.activeTournament.fixtures.push({ t1: m[0], t2: m[1], played: false, s1: 0, s2: 0, k1: false, k2: false });
        });
    }

    const firstMatch = state.activeTournament.fixtures[0];
    const m1T1 = state.franchises[firstMatch?.t1]?.name || "Team A";
    const m1T2 = state.franchises[firstMatch?.t2]?.name || "Team B";
    const seasonNum = (state.history ? state.history.length : 0) + 1;

    state.latestNotification = createNotificationPayload(
        "tournament_start",
        `⚔️ WAR HORNS SOUND! SEASON ${seasonNum} IS LIVE!`,
        `The deck is dealt for ${ids.length} Franchises (${state.activeTournament.fixtures.length} League Clashes)! Opening Battle: ${m1T1} vs ${m1T2}!`,
        "🃏",
        false
    );

    saveDataState();
}

window.initiateNewSeason = function() {
    let ids = Object.keys(state.franchises).filter(id => state.franchises[id].active && !state.franchises[id].deleted);
    if (ids.length < 2) { alert("Need at least 2 active teams checked in the Teams tab!"); return; }
    if (!confirm("Deal a brand new tournament live?")) return;

    document.getElementById("admin-modal").classList.add("hidden-view");
    let shuffOverlay = document.getElementById("shuffle-overlay");
    if (shuffOverlay) {
        shuffOverlay.querySelectorAll(".shuffle-card").forEach(card => {
            card.style.animation = "none";
            void card.offsetWidth;
            card.style.animation = "";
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

    document.getElementById("vs-logo1").innerHTML = window.getLogoHTML(t1Info.logo, "logo-xl");
    document.getElementById("vs-name1").innerText = t1Info.name;
    document.getElementById("vs-logo2").innerHTML = window.getLogoHTML(t2Info.logo, "logo-xl");
    document.getElementById("vs-name2").innerText = t2Info.name;

    t1.className = "vs-team";
    t2.className = "vs-team";
    badge.className = "vs-badge";
    if (shockwave) shockwave.className = "vs-shockwave";

    if (overlay) overlay.classList.remove("hidden-view");
    document.getElementById("admin-modal").classList.add("hidden-view");
    stopAllAudio();
    playLocalSound("shuffle");

    setTimeout(() => { t1.classList.add("anim-slide-left"); playLocalSound(match.t1); }, 350);
    setTimeout(() => { t2.classList.add("anim-slide-right"); playLocalSound(match.t2); }, 1400);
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
        alert("⚠️ Invalid Score: Hands must be whole numbers between 0 and 13 that add up to 13.");
        return;
    }
    if (k1 && k2) {
        alert("⚠️ Both teams cannot score a KOT in the same match.");
        return;
    }
    if ((k1 && s1 < 7) || (k2 && s2 < 7)) {
        alert("⚠️ Only the match winner (7+ hands) can be credited with a KOT sweep!");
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
                if (m1 && m2 && (m1.pts !== m2.pts || m1.nhr !== m2.nhr || m1.w !== m2.w)) {
                    isDecidingMatch = true;
                }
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
            document.getElementById("gf-winner-logo").innerHTML = window.getLogoHTML(winnerInfo.logo, "logo-xl");
            document.getElementById("gf-winner-name").innerText = winnerInfo.name;

            ["gf-trophy", "gf-title", "gf-winner-logo", "gf-crown", "gf-winner-name"].forEach(id => {
                let el = document.getElementById(id);
                if (el) { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; }
            });

            gfOverlay.classList.remove("hidden-view");
            setTimeout(() => playLocalSound("champion"), 180);
            setTimeout(() => window.startFireworks(true, "gf-fireworks"), 450);

            setTimeout(() => {
                try {
                    gfOverlay.classList.add("hidden-view");
                    window.stopFireworks();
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

    winLogo.innerHTML = window.getLogoHTML(winnerInfo.logo, "logo-xl");
    loseLogo.innerHTML = window.getLogoHTML(loserInfo.logo, "logo-xl");
    winLogo.className = "taunt-logo-slot";
    loseLogo.className = "taunt-logo-slot";
    if (shockwave) shockwave.className = "impact-shockwave";

    tOverlay.classList.remove("hidden-view");

    setTimeout(() => playLocalSound(winnerId), 220);
    window.startFireworks(true, "taunt-confetti");

    setTimeout(() => {
        winLogo.classList.add("anim-winner-smash");
        loseLogo.classList.add("anim-loser-shake");
        if (shockwave) shockwave.classList.add("anim-impact-wave");
    }, 60);

    setTimeout(() => {
        try {
            tOverlay.classList.add("hidden-view");
            if (adminModal) adminModal.classList.remove("hidden-view");
            window.stopFireworks();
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
                    t1.form.push("W"); t2.form.push("L");
                } else {
                    t2.w++; t1.l++; t2.pts += 2;
                    t2.form.push("W"); t1.form.push("L");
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
        } else if (format === "pure_league" && stage === "pure_league_tiebreaker" && completedAll) {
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
            state.activeTournament.fixtures.push({ t1: loserQ1, t2: winnerElim, played: false, type: "🔥 QUALIFIER 2", matchRole: "Q2" });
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
                `${winnerName} beat ${loserName} (${winHands}-${loseHands})! ${tb1} & ${tb2} are deadlocked at the top — Sudden-Death Tie-Breaker is LIVE!`,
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

        let scr1 = document.getElementById("scr-t1"); if (scr1) scr1.value = "";
        let scr2 = document.getElementById("scr-t2"); if (scr2) scr2.value = "";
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
        finalRankings = [sortedTable[0], sortedTable[1], sortedTable[2], sortedTable[3]].filter(Boolean);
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
    let champName = state.franchises[championId] ? state.franchises[championId].name : "Unknown";
    let runnerName = state.franchises[runnerUpId] ? state.franchises[runnerUpId].name : "Runner-Up";
    let champLogo = state.franchises[championId] ? state.franchises[championId].logo : "🏆";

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

    const lastPlayed = playedFixtures[playedFixtures.length - 1];
    const finalScoreStr = lastPlayed ? ` (Final Clash: ${Math.max(lastPlayed.s1, lastPlayed.s2)}-${Math.min(lastPlayed.s1, lastPlayed.s2)})` : "";
    state.latestNotification = createNotificationPayload(
        "champion_crowned",
        `👑 ALL HAIL THE CHAMPION: ${champName.toUpperCase()}! 🏆`,
        `${champName} has conquered ${seasonTitle} over ${runnerName}${finalScoreStr} and entered the CPL Hall of Fame!`,
        "👑",
        true
    );

    saveDataState();

    let scr1 = document.getElementById("scr-t1"); if (scr1) scr1.value = "";
    let scr2 = document.getElementById("scr-t2"); if (scr2) scr2.value = "";
    closeAdminModal();
    window.switchMainView("champions");
    window.showSeasonDetails(state.history.length - 1, null);
    window.renderAllTimeRecords();
}

window.flipArchiveCard = function() {
    playLocalSound("flip");
    const card = document.getElementById("archive-flip-card");
    if (card) {
        const willFlip = !card.classList.contains("flipped");
        if (willFlip) history.pushState({ flip: true }, "");
        card.classList.toggle("flipped");
    }
};

window.showSeasonDetails = function(index, btnElement) {
    document.querySelectorAll(".season-btn").forEach(b => b.classList.remove("active-season"));
    if (btnElement) btnElement.classList.add("active-season");

    stopAllAudio();
    document.getElementById("archive-flip-card")?.classList.remove("flipped");
    document.getElementById("default-hof-title")?.classList.add("hidden-view");
    document.getElementById("default-hof-desc")?.classList.add("hidden-view");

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
        <div id="front-fireworks" style="position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; z-index:1;"></div>
        <div class="ultimate-champ-box">
            <h3>🌟 TOURNAMENT CHAMPION 🌟</h3>
            <div class="c-logo">${window.getLogoHTML(champLogo, "logo-xl")}</div>
            <div class="c-name">${champName}</div>
        </div>
        <p style="color:var(--text-gray); font-weight:700; font-size:0.9rem; position:relative; z-index:5;">OFFICIAL TOURNAMENT PODIUM</p>
        <div class="podium-container" style="position:relative; z-index:5;">
    `;

    if (p1 && p2 && p3) {
        frontHtml += `
            <div class="podium-step silver"><div class="p-logo">${window.getLogoHTML(p2.logo, "logo-md")}</div><div class="p-rank">2ND</div><div class="p-name">${p2.name}</div></div>
            <div class="podium-step gold"><div class="p-logo">${window.getLogoHTML(p1.logo, "logo-lg")}</div><div class="p-rank">1ST</div><div class="p-name">${p1.name}</div></div>
            <div class="podium-step bronze"><div class="p-logo">${window.getLogoHTML(p3.logo, "logo-md")}</div><div class="p-rank">3RD</div><div class="p-name">${p3.name}</div></div>
        `;
    } else if (p1 && p2) {
        frontHtml += `
            <div class="podium-step silver" style="width:40%;"><div class="p-logo">${window.getLogoHTML(p2.logo, "logo-md")}</div><div class="p-rank">2ND</div><div class="p-name">${p2.name}</div></div>
            <div class="podium-step gold" style="width:45%;"><div class="p-logo">${window.getLogoHTML(p1.logo, "logo-lg")}</div><div class="p-rank">1ST</div><div class="p-name">${p1.name}</div></div>
        `;
    }

    frontHtml += `</div><button class="btn-accent" onclick="flipArchiveCard()" style="position:relative; z-index:10; margin-top:25px;">🔄 Flip Card for Match Journey & Stats</button>`;
    document.getElementById("detail-celebration-view").innerHTML = frontHtml;

    let statsHtml = `<div class="table-responsive"><table style="width: 100%; font-size: 0.9rem; margin-top: 10px;"><thead><tr><th style="text-align:left;">Team</th><th>W</th><th>L</th><th>PTS</th><th>NHR</th><th>KOT</th></tr></thead><tbody>`;
    fallbackStandings.forEach((t, idx) => {
        statsHtml += `<tr><td style="text-align:left; color:var(--text-main); font-weight:600; display:flex; align-items:center; gap:8px;">${window.getRankHTML(idx)} ${window.getLogoHTML(t.logo, "logo-sm")} ${t.name}</td><td>${t.w}</td><td>${t.l}</td><td style="color:var(--accent); font-weight:700;">${t.pts}</td><td>${t.nhr > 0 ? "+" + t.nhr : t.nhr}</td><td style="color:var(--suit-red); font-weight:700;">${t.kot || 0}</td></tr>`;
    });
    statsHtml += `</tbody></table></div>`;

    let journeyHtml = `<h2 class="panel-title" style="margin-top:20px; font-size: 1.1rem;">SEASON MATCH JOURNEY</h2>`;
    journeyHtml += `<div class="journey-scroll">`;

    if (data.fixtures && data.fixtures.length > 0) {
        data.fixtures.forEach((f, i) => {
            if (!f.played) return;
            let t1Info = lookup(f.t1);
            let t2Info = lookup(f.t2);
            let isKot = f.k1 || f.k2;
            let kotClass = isKot ? " kot-glow" : "";
            let matchType = f.type ? f.type : `MATCH ${i + 1}`;
            let scoreText = f.skipped ? "SKIPPED" : `${f.s1} - ${f.s2}`;

            journeyHtml += `
                <div class="journey-match${kotClass}">
                    <div class="j-type">${matchType}</div>
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <div style="display:flex; flex-direction:column; align-items:center; width:38%;">
                            ${window.getLogoHTML(t1Info.logo, "logo-md")}
                            <span style="font-size:0.75rem; margin-top:8px; color:var(--text-main); font-weight:700; text-align:center;">${t1Info.name}</span>
                        </div>
                        <div style="display:flex; flex-direction:column; align-items:center; width:24%;">
                            <span style="font-size:0.7rem; font-weight:800; color:var(--text-gray);">SCORE</span>
                            <span style="font-size:1.05rem; font-weight:800; color:var(--accent); margin-top:4px;">${scoreText}</span>
                        </div>
                        <div style="display:flex; flex-direction:column; align-items:center; width:38%;">
                            ${window.getLogoHTML(t2Info.logo, "logo-md")}
                            <span style="font-size:0.75rem; margin-top:8px; color:var(--text-main); font-weight:700; text-align:center;">${t2Info.name}</span>
                        </div>
                    </div>
                    ${isKot ? '<div style="color:var(--suit-red); font-size:0.75rem; font-weight:800; margin-top:10px;">🚨 KOT SWEEP</div>' : ""}
                </div>`;
        });
    } else {
        journeyHtml += `<p style="color:var(--text-gray); width: 100%; padding: 15px;">Match-by-match timeline was not recorded for this legacy season.</p>`;
    }
    journeyHtml += `</div>`;

    document.getElementById("flip-back-content").innerHTML = `
        <h2 class="panel-title" style="margin-top:10px; font-size: 1.1rem;">LEAGUE STAGE STANDINGS</h2>
        ${statsHtml}
        ${journeyHtml}
        <button class="btn-primary" onclick="flipArchiveCard()" style="margin-top: auto;">🔙 Flip Back to Podium</button>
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
        state.activeTournament.fixtures.push({ t1: sorted[0], t2: sorted[1], played: false, type: "⚡ SUDDEN-DEATH TIE-BREAKER", matchRole: "Final" });
        return false;
    }
    finalizeChampionship("pure_league");
    return true;
}

function handleCplStrictLeagueConclusion() {
    let sorted = getSortedTeamIds();
    if (sorted.length < 3) { finalizeChampionship("cpl_strict"); return true; }
    state.activeTournament.stage = "cpl_strict_elim";
    state.activeTournament.fixtures.push({ t1: sorted[1], t2: sorted[2], played: false, type: "⚡ ELIMINATOR (2nd vs 3rd)", matchRole: "Elim" });
    return false;
}

function handleLeaguePhaseConclusion() {
    let sorted = getSortedTeamIds();
    if (sorted.length < 2) { finalizeChampionship("league"); return true; }
    state.activeTournament.stage = "playoffs";
    if (sorted[2] && sorted[3]) state.activeTournament.fixtures.push({ t1: sorted[2], t2: sorted[3], played: false, type: "🥉 3rd Place Playoff", matchRole: "3rd" });
    if (sorted[0] && sorted[1]) state.activeTournament.fixtures.push({ t1: sorted[0], t2: sorted[1], played: false, type: "🏆 GRAND FINAL", matchRole: "Final" });
    return false;
}

function handleCplPlayoffsLeagueConclusion() {
    let sorted = getSortedTeamIds();
    if (sorted.length < 4) { finalizeChampionship("cpl_playoffs"); return true; }
    state.activeTournament.stage = "cpl_playoffs_q1_elim";
    state.activeTournament.fixtures.push({ t1: sorted[0], t2: sorted[1], played: false, type: "🔥 QUALIFIER 1 (1st vs 2nd)", matchRole: "Q1" });
    state.activeTournament.fixtures.push({ t1: sorted[2], t2: sorted[3], played: false, type: "⚡ ELIMINATOR (3rd vs 4th)", matchRole: "Elim" });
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
    box.innerHTML = "";
    if (!state.activeTournament.fixtures || state.activeTournament.currentMatchIndex === 0) {
        box.innerHTML = `<p style="color:var(--text-gray); font-size:0.85rem;">No completed matches to edit yet.</p>`;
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
        div.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;">
            <div style="display:flex; align-items:center; gap:8px; font-size:0.8rem; color:var(--text-main);">
                ${window.getLogoHTML(t1Info.logo, "logo-sm")} ${f.s1} <span style="color:var(--text-gray);">-</span> ${f.s2} ${window.getLogoHTML(t2Info.logo, "logo-sm")}
                <span style="color:var(--text-gray); font-size:0.75rem;">(${matchTitle})</span>
            </div>
            <button class="btn-sm-edit" style="padding:5px 10px; border-radius:5px; cursor:pointer;" onclick="promptEditMatch(${i})">✏️ Edit</button>
        </div>`;
        box.appendChild(div);
    }
}

window.promptEditMatch = function(index) {
    let f = state.activeTournament.fixtures[index];
    if (!f) return;
    const t1Name = state.franchises[f.t1]?.name || "Team 1";
    const t2Name = state.franchises[f.t2]?.name || "Team 2";

    let rawS1 = prompt(`Enter new hands won for ${t1Name} (0-13):\n(${t2Name}'s hands will auto-calculate to total 13)`, f.s1);
    if (rawS1 === null) return;
    let newS1 = Number(rawS1);
    if (!Number.isInteger(newS1) || newS1 < 0 || newS1 > 13) {
        alert("⚠️ Hands must be a whole number between 0 and 13.");
        return;
    }
    let newS2 = 13 - newS1;
    f.s1 = newS1;
    f.s2 = newS2;
    f.k1 = newS1 >= 7 ? confirm(`Score set to ${t1Name}: ${newS1} - ${t2Name}: ${newS2}.\nDid ${t1Name} score a KOT?`) : false;
    f.k2 = (!f.k1 && newS2 >= 7) ? confirm(`Score set to ${t1Name}: ${newS1} - ${t2Name}: ${newS2}.\nDid ${t2Name} score a KOT?`) : false;
    recalculateEntireTable();
    saveDataState();
    alert(`✅ Match updated! (${t1Name}: ${newS1} - ${t2Name}: ${newS2})`);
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
                t1.form.push("W"); t1.form.push("L");
            } else {
                t2.w++; t1.l++; t2.pts += 2;
                t2.form.push("W"); t1.form.push("L");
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
        document.getElementById("inactive-league-banner")?.classList.remove("hidden-view");
        document.getElementById("active-league-grid")?.classList.add("hidden-view");
        document.getElementById("scoring-interface")?.classList.add("hidden-view");
        document.getElementById("scoring-disabled")?.classList.remove("hidden-view");
    } else {
        document.getElementById("inactive-league-banner")?.classList.add("hidden-view");
        document.getElementById("active-league-grid")?.classList.remove("hidden-view");
        document.getElementById("scoring-interface")?.classList.remove("hidden-view");
        document.getElementById("scoring-disabled")?.classList.add("hidden-view");

        let fmtTag = document.getElementById("active-format-tag");
        if (fmtTag) fmtTag.innerText = (state.activeTournament.format || "LEAGUE").replace("_", " ").toUpperCase();
        renderLeaderboard();
        renderMatrixAnalytics();
        renderTimelineView();
        renderAdminEditMatches();

        let perc = state.activeTournament.fixtures.length ? Math.round((state.activeTournament.currentMatchIndex / state.activeTournament.fixtures.length) * 100) : 0;
        let pFill = document.getElementById("season-progress-fill"); if (pFill) pFill.style.width = perc + "%";
        let pTag = document.getElementById("progress-tag"); if (pTag) pTag.innerText = `${state.activeTournament.currentMatchIndex} / ${state.activeTournament.fixtures.length} PLAYED`;
    }

    if (state.activeTournament.stage !== "inactive" && state.activeTournament.currentMatchIndex < state.activeTournament.fixtures.length) {
        let cur = state.activeTournament.fixtures[state.activeTournament.currentMatchIndex];
        let t1Info = state.franchises[cur.t1] || { logo: "⏸️", name: "BYE" };
        let t2Info = state.franchises[cur.t2] || { logo: "⏸️", name: "BYE" };
        let lbl1 = document.getElementById("lbl-t1"); if (lbl1) lbl1.innerHTML = `${window.getLogoHTML(t1Info.logo, "logo-sm")} ${t1Info.name}`;
        let lbl2 = document.getElementById("lbl-t2"); if (lbl2) lbl2.innerHTML = `${window.getLogoHTML(t2Info.logo, "logo-sm")} ${t2Info.name}`;
        let title = document.getElementById("next-match-title"); if (title) title.innerText = cur.type ? cur.type : `Match ${state.activeTournament.currentMatchIndex + 1} of ${state.activeTournament.fixtures.length}`;
        let skipBtn = document.getElementById("btn-skip-3rd"); if (skipBtn) skipBtn.classList.toggle("hidden-view", !(cur.type && cur.type.includes("3rd Place")));
    }
}

function renderLeaderboard() {
    const tbody = document.getElementById("league-standings-body");
    if (!tbody) return;
    tbody.innerHTML = "";
    getSortedTeamIds().forEach((id, idx) => {
        let t = state.activeTournament.table[id];
        let fInfo = state.franchises[id] || { logo: "❓", name: "TBD" };
        let formHtml = `<div class="form-container">` + (t.form || []).slice(-3).map(res => `<span class="form-pill form-${res}">${res}</span>`).join("") + `</div>`;
        let streak = (t.form || []).slice(-3).join("");
        let onFire = streak === "WWW" ? " 🔥" : "";
        let row = tbody.insertRow();
        row.innerHTML = `<td style="width: 50px;">${window.getRankHTML(idx)}</td>
            <td class="team-col"><div style="display:flex; align-items:center; gap:10px; font-weight:700;">${window.getLogoHTML(fInfo.logo, "logo-sm")} <span>${fInfo.name}${onFire}</span></div></td>
            <td>${formHtml}</td><td>${t.p}</td><td>${t.w}</td><td>${t.l}</td>
            <td style="color:var(--accent); font-weight:800;">${t.pts}</td>
            <td style="font-weight:700; color:${t.nhr >= 0 ? "#4ade80" : "var(--suit-red)"};">${t.nhr > 0 ? "+" + t.nhr : t.nhr}</td>`;
    });
}

function renderMatrixAnalytics() {
    const grid = document.getElementById("team-matrix-container");
    if (!grid) return;
    grid.innerHTML = "";
    Object.keys(state.activeTournament.stats).forEach(id => {
        let s = state.activeTournament.stats[id] || { hw: 0, hl: 0, kot: 0 };
        let fInfo = state.franchises[id] || { logo: "❓", name: "TBD" };
        let card = document.createElement("div");
        card.className = "matrix-card";
        card.innerHTML = `<h4 style="display:flex; align-items:center; gap:10px; margin-bottom:12px; color:var(--accent);">${window.getLogoHTML(fInfo.logo, "logo-sm")} ${fInfo.name}</h4>
            <div style="display:flex; justify-content:space-between; font-size:0.85rem; margin-bottom:6px;"><span style="color:var(--text-gray);">Hands Won:</span><span style="font-weight:700;">${s.hw}</span></div>
            <div style="display:flex; justify-content:space-between; font-size:0.85rem; margin-bottom:6px;"><span style="color:var(--text-gray);">Hands Lost:</span><span style="font-weight:700;">${s.hl}</span></div>
            <div style="display:flex; justify-content:space-between; font-size:0.85rem;"><span style="color:var(--text-gray);">KOT Strikes:</span><span style="color:var(--suit-red); font-weight:800;">${s.kot} 🚨</span></div>`;
        grid.appendChild(card);
    });
}

function renderTimelineView() {
    const box = document.getElementById("timeline-container");
    if (!box) return;
    box.innerHTML = "";
    state.activeTournament.fixtures.forEach((f, i) => {
        let item = document.createElement("div");
        item.className = `timeline-item ${i === state.activeTournament.currentMatchIndex ? "timeline-active" : (f.played ? "timeline-complete" : "")}`;
        let scoreText = f.played ? (f.skipped ? "<i>SKIPPED</i>" : `${f.s1 || 0} - ${f.s2 || 0}`) : "VS";
        let t1Info = state.franchises[f.t1] || { logo: "⏸️", name: "BYE" };
        let t2Info = state.franchises[f.t2] || { logo: "⏸️", name: "BYE" };

        item.innerHTML = `
            <div style="width: 100%;">
                <div style="text-align:center; color:var(--accent-dark); font-size:0.75rem; font-weight:800; margin-bottom:10px;">${f.type ? f.type : `MATCH ${i + 1}`} ${(f.k1 || f.k2) ? '<span style="color:var(--suit-red); margin-left:6px;">🚨 KOT</span>' : ""}</div>
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <div style="display:flex; flex-direction:column; align-items:center; width:38%;">
                        ${window.getLogoHTML(t1Info.logo, "logo-md")}
                        <span style="font-size:0.75rem; margin-top:8px; line-height:1.2; font-weight:700; text-align:center;">${t1Info.name}</span>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:center; width:24%;">
                        <span style="font-size:0.7rem; font-weight:800; color:var(--text-gray);">${f.played ? "FINAL" : "UPCOMING"}</span>
                        <span style="font-size:1rem; font-weight:800; color:${f.played ? "var(--accent)" : "var(--text-main)"}; margin-top:4px;">${scoreText}</span>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:center; width:38%;">
                        ${window.getLogoHTML(t2Info.logo, "logo-md")}
                        <span style="font-size:0.75rem; margin-top:8px; line-height:1.2; font-weight:700; text-align:center;">${t2Info.name}</span>
                    </div>
                </div>
            </div>`;
        box.appendChild(item);
    });
}

function renderSeasonArchiveList() {
    const box = document.getElementById("season-btn-list");
    if (!box) return;
    box.innerHTML = "";
    if (!state.history) return;
    state.history.forEach((h, index) => {
        let btn = document.createElement("button");
        btn.className = "season-btn";
        btn.innerHTML = `<div style="display:flex; align-items:center; gap:10px;">${window.getLogoHTML(h.logo, "logo-sm")} <div style="text-align:left;"><div style="font-weight:800; color:var(--accent); font-size:0.9rem;">${h.season}</div><div style="font-size:0.75rem; color:var(--text-gray);">${h.champion}</div></div></div>`;
        btn.onclick = () => window.showSeasonDetails(index, btn);
        box.appendChild(btn);
    });
}

window.renderAdminHistory = function() {
    const box = document.getElementById("admin-history-list");
    if (!box) return;
    box.innerHTML = "";
    if (!state.history || state.history.length === 0) {
        box.innerHTML = `<p style="color:var(--text-gray); font-size:0.9rem;">No archived seasons yet.</p>`;
        return;
    }
    state.history.forEach((h, index) => {
        let div = document.createElement("div");
        div.style.display = "flex"; div.style.justifyContent = "space-between"; div.style.alignItems = "center";
        div.style.background = "var(--bg-body)"; div.style.padding = "10px 14px"; div.style.borderRadius = "8px";
        div.style.marginBottom = "8px"; div.style.border = "1px solid var(--border-light)";
        div.innerHTML = `<span style="color:var(--text-main); font-size:0.9rem; font-weight:700;">${h.season}: <span style="color:var(--accent);">${h.champion}</span></span>
            <div style="display:flex; gap:6px;">
                <button class="btn-sm-edit" style="padding:5px 10px; border-radius:5px; cursor:pointer;" onclick="editSeasonChamp(${index})">✏️</button>
                <button class="btn-danger" style="padding:5px 10px; border-radius:5px; cursor:pointer; width:auto;" onclick="deleteSeason(${index})">🗑️</button>
            </div>`;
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

// ==============================================================
// 🌐 ONLINE 4-PLAYER TRUMP ARENA ENGINE, 8-BALL POOL ARENAS & PRO BOT AI
// ==============================================================
let onlinePlayer = {
    id: "",
    name: "",
    avatar: "images/pkb.png",
    soundKey: "royal",
    customSound: "",
    gamesPlayed: 0,
    gamesWon: 0,
    handsWon: 0,
    kotsGiven: 0,
    kotsRemoved: 0,
    kotsReceived: 0,
    trumpChosenCount: 0,
    trumpChosenAndWon: 0,
    kholDoCount: 0
};

// 🏟️ 8-BALL POOL STYLE PROGRESSIVE ARENAS (SOLO & MULTIPLAYER)
const CPL_ARENAS = {
    tapri: {
        key: "tapri",
        name: "Desi Tapri Adda",
        icon: "☕",
        tierBadge: "Tier 1 • Tapri Debut",
        tierColor: "#F59E0B",
        bgAccent: "rgba(245, 158, 11, 0.22)",
        desc: "Weathered Teakwood Takht, Cutting Chai Kulhad & Marigold Garland",
        watermark: "DESI TAPRI ADDA<br><small>KULHAD CHAI &amp; WOODEN TAKHT TABLE</small>",
        recommendedBot: "noob",
        stakesLabel: "☕ 100 Chai Coins"
    },
    beach: {
        key: "beach",
        name: "Goa Beach Shack",
        icon: "🏖️",
        tierBadge: "Tier 2 • Coastal Club",
        tierColor: "#38BDF8",
        bgAccent: "rgba(56, 189, 248, 0.22)",
        desc: "Turquoise Lagoon Felt, Driftwood Rim & Tropical Sunset Breeze",
        watermark: "GOA BEACH SHACK<br><small>TROPICAL SUNSET &amp; LAGOON TRUMP TABLE</small>",
        recommendedBot: "amateur",
        stakesLabel: "🏖️ 500 Beach Shells"
    },
    mountain: {
        key: "mountain",
        name: "Himalayan Mountain",
        icon: "🏔️",
        tierBadge: "Tier 3 • Alpine Ridge",
        tierColor: "#93C5FD",
        bgAccent: "rgba(147, 197, 253, 0.22)",
        desc: "Frosted Glacier Slate Felt, Carved Cedarwood Rim & Bonfire Glow",
        watermark: "HIMALAYAN MOUNTAIN PEAK<br><small>SNOW PINE &amp; BONFIRE LODGE TABLE</small>",
        recommendedBot: "pro",
        stakesLabel: "🏔️ 2,500 Peak Gold"
    },
    darbar: {
        key: "darbar",
        name: "Prayagraj Royal Darbar",
        icon: "🕌",
        tierBadge: "Tier 4 • Nawabi Prestige",
        tierColor: "#F43F5E",
        bgAccent: "rgba(244, 63, 94, 0.22)",
        desc: "Imperial Crimson Velvet, Carved Palace Brass & Royal Chandelier",
        watermark: "PRAYAGRAJ ROYAL DARBAR<br><small>IMPERIAL VELVET &amp; ZARDOZI BRASS TABLE</small>",
        recommendedBot: "pro",
        stakesLabel: "🕌 10,000 Royal Mohurs"
    },
    vegas: {
        key: "vegas",
        name: "Las Vegas VIP Strip",
        icon: "🎰",
        tierBadge: "Tier 5 • High-Roller VIP",
        tierColor: "#10B981",
        bgAccent: "rgba(16, 185, 129, 0.22)",
        desc: "Bellagio Emerald Felt, Obsidian Mahogany Rim & Neon Gold Spotlight",
        watermark: "LAS VEGAS HIGH-ROLLER STRIP<br><small>OFFICIAL VIP CHAMPIONSHIP TABLE</small>",
        recommendedBot: "legend",
        stakesLabel: "🎰 50,000 Vegas Chips"
    },
    monte_carlo: {
        key: "monte_carlo",
        name: "Monte Carlo Finale",
        icon: "👑",
        tierBadge: "Tier 6 • Grandmaster",
        tierColor: "#FDE047",
        bgAccent: "rgba(253, 224, 71, 0.22)",
        desc: "Midnight Amethyst Silk Felt, Black Diamond Trim & Imperial Gold",
        watermark: "MONTE CARLO GRAND FINALE<br><small>GRANDMASTER DIAMOND TRUMP TABLE</small>",
        recommendedBot: "legend",
        stakesLabel: "👑 250,000 Crown Jewels"
    }
};

const BOT_DIFFICULTY_META = {
    noob: {
        key: "noob",
        label: "🟢 Level 1: Noob",
        shortLabel: "🟢 Noob Bots",
        desc: "Beginner bots — impulsive card plays, no void tracking, no chat signals"
    },
    amateur: {
        key: "amateur",
        label: "🔵 Level 2: Amateur",
        shortLabel: "🔵 Amateur Bots",
        desc: "Club bots — basic suit-following, trump cuts & partner Ace ducking"
    },
    pro: {
        key: "pro",
        label: "🟠 Level 3: Pro",
        shortLabel: "🟠 Pro Bots",
        desc: "Tactical pros — ducks under Ace, plays lowest winning Trump, tracks voids & chat hints"
    },
    legend: {
        key: "legend",
        label: "🔴 Level 4: Legend",
        shortLabel: "🔴 Legend Bots",
        desc: "Grandmasters — 52-card memory, King/void feeding, Khol Do & KOT streak mastery"
    }
};

let selectedArenaKey = localStorage.getItem("cpl_selected_arena") || "vegas";
let selectedBotDifficulty = localStorage.getItem("cpl_selected_bot_diff") || "pro";
let fanGripEnabled = localStorage.getItem("cpl_fan_grip_mode") !== "false";
let selectedHandCardCode = "";

let allOnlinePlayersRegistry = {};
let allRoomsSnapshotCache = {};
let activeRoomCode = null;
let activeRoomUnsub = null;
let activeRoomData = null;
let countdownTimerInterval = null;
let dealOffAnimTimeout = null;
let trickClearTimeout = null;
let trickFallbackWatchdog = null;
let botActionTimeout = null;
let isResolvingTrickLocally = false;
let lastRenderedChatId = 0;
let lastSeenShuffleEventId = 0;
let lastSeenDealEventId = 0;
let activeWonHandsTab = "A";
let lastRecordedStatsRoundKey = "";
let botSignaledShortSuitsCache = {};

// Room TTL constants:
const STALE_LOBBY_TTL_MS = 12 * 60 * 1000;
const STALE_GAME_TTL_MS = 25 * 60 * 1000;

function generateUniquePlayerId() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "CPL-";
    for (let i = 0; i < 4; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

function generateRoomCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 5; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

function countHumanPlayersInRoom(r) {
    if (!r || !r.seats) return 0;
    let humans = 0;
    for (let i = 0; i < 4; i++) {
        const s = r.seats[i];
        if (s && s.id && !s.isBot) humans++;
    }
    return humans;
}

function isRoomStaleOrAbandoned(r, now = Date.now()) {
    if (!r || !r.code) return true;
    if (activeRoomCode && r.code === activeRoomCode) return false;

    const lastActive = Number(r.updatedAt || r.createdAt || 0);
    const idleMs = now - lastActive;
    const humanCount = countHumanPlayersInRoom(r);

    if (humanCount === 0 && idleMs > 45000) return true;
    if ((r.status === "lobby" || r.status === "countdown" || r.status === "round_end") && idleMs > STALE_LOBBY_TTL_MS) return true;
    if (humanCount <= 1 && idleMs > 10 * 60 * 1000) return true;
    if (idleMs > STALE_GAME_TTL_MS) return true;
    return false;
}

async function cleanupStaleOnlineRooms(roomsObj, showFeedback = false) {
    const now = Date.now();
    const entries = Object.values(roomsObj || {});
    let deletedCount = 0;

    for (const r of entries) {
        if (!r || !r.code) continue;
        if (isRoomStaleOrAbandoned(r, now)) {
            try {
                await remove(ref(db, `cpl_online_arena/rooms/${r.code}`));
                deletedCount++;
            } catch (e) {
                console.warn("Stale room auto-delete skipped:", e);
            }
        }
    }

    if (showFeedback) {
        if (deletedCount > 0) {
            alert(`🧹 Cleaned up ${deletedCount} inactive / old bot room(s) from the server!`);
        } else {
            alert(`✨ All rooms are clean! No stale or abandoned rooms found.`);
        }
    }
}

window.manualCleanupStaleRooms = function() {
    unlockAudioEngine();
    cleanupStaleOnlineRooms(allRoomsSnapshotCache, true);
};

window.deleteSpecificOnlineRoom = async function(code, evt = null) {
    if (evt) evt.stopPropagation();
    unlockAudioEngine();
    if (!code) return;
    if (!confirm(`🗑️ Delete Room #${code} from the live rooms list?`)) return;
    try {
        if (activeRoomCode === code) {
            await window.leaveOnlineRoom();
        }
        await remove(ref(db, `cpl_online_arena/rooms/${code}`));
    } catch (e) {
        console.warn("Room delete failed:", e);
    }
};

// ==============================================================
// 🏟️ ARENA & BOT DIFFICULTY SELECTION CONTROLS
// ==============================================================
function renderArenaSelectorGrid() {
    const grid = document.getElementById("online-arena-selector-grid");
    if (!grid) return;

    grid.innerHTML = Object.values(CPL_ARENAS).map(arena => {
        const isSel = arena.key === selectedArenaKey;
        const recBot = BOT_DIFFICULTY_META[arena.recommendedBot] || BOT_DIFFICULTY_META.pro;
        return `
            <div class="arena-card ${isSel ? "selected" : ""}" onclick="selectArenaTheme('${arena.key}', true)">
                <div class="arena-card-top">
                    <div class="arena-icon-badge" style="background:${arena.bgAccent}; border-color:${arena.tierColor};">${arena.icon}</div>
                    <span class="arena-tier-pill" style="background:${arena.bgAccent}; color:${arena.tierColor}; border:1px solid ${arena.tierColor};">${arena.tierBadge}</span>
                </div>
                <h4>${arena.name}</h4>
                <p>${arena.desc}</p>
                <div class="arena-card-footer">
                    <span>${arena.stakesLabel}</span>
                    <span>Default: ${recBot.shortLabel}</span>
                </div>
            </div>
        `;
    }).join("");

    const diffBar = document.getElementById("online-bot-diff-bar");
    if (diffBar) {
        diffBar.querySelectorAll(".bot-diff-btn").forEach(btn => {
            btn.classList.toggle("active", btn.getAttribute("data-diff") === selectedBotDifficulty);
        });
    }

    const createArenaSel = document.getElementById("create-room-arena");
    if (createArenaSel && createArenaSel.value !== selectedArenaKey) {
        createArenaSel.value = selectedArenaKey;
    }
    const createDiffSel = document.getElementById("create-room-bot-diff");
    if (createDiffSel && createDiffSel.value !== selectedBotDifficulty) {
        createDiffSel.value = selectedBotDifficulty;
    }

    const summaryEl = document.getElementById("selected-arena-summary-tag");
    if (summaryEl) {
        const aMeta = CPL_ARENAS[selectedArenaKey] || CPL_ARENAS.vegas;
        const bMeta = BOT_DIFFICULTY_META[selectedBotDifficulty] || BOT_DIFFICULTY_META.pro;
        summaryEl.innerText = `Selected: ${aMeta.icon} ${aMeta.name} • ${bMeta.shortLabel}`;
    }
}

window.selectArenaTheme = function(arenaKey, autoSyncDifficulty = false) {
    unlockAudioEngine();
    if (!CPL_ARENAS[arenaKey]) return;
    selectedArenaKey = arenaKey;
    try { localStorage.setItem("cpl_selected_arena", selectedArenaKey); } catch (e) {}

    if (autoSyncDifficulty && CPL_ARENAS[arenaKey].recommendedBot) {
        selectedBotDifficulty = CPL_ARENAS[arenaKey].recommendedBot;
        try { localStorage.setItem("cpl_selected_bot_diff", selectedBotDifficulty); } catch (e) {}
    }
    playLocalSound("flip");
    renderArenaSelectorGrid();
};

window.selectBotDifficulty = function(diffKey) {
    unlockAudioEngine();
    if (!BOT_DIFFICULTY_META[diffKey]) return;
    selectedBotDifficulty = diffKey;
    try { localStorage.setItem("cpl_selected_bot_diff", selectedBotDifficulty); } catch (e) {}
    playLocalSound("flip");
    renderArenaSelectorGrid();
};

window.changeRoomArenaInLobby = async function(arenaKey) {
    unlockAudioEngine();
    if (!CPL_ARENAS[arenaKey]) return;
    selectedArenaKey = arenaKey;
    if (activeRoomCode) {
        await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
            arenaKey: arenaKey,
            updatedAt: Date.now()
        });
    }
};

window.changeRoomBotDifficultyInLobby = async function(diffKey) {
    unlockAudioEngine();
    if (!BOT_DIFFICULTY_META[diffKey]) return;
    selectedBotDifficulty = diffKey;
    if (activeRoomCode && activeRoomData) {
        const updates = {
            botDifficulty: diffKey,
            updatedAt: Date.now()
        };
        const seats = activeRoomData.seats || {};
        const bMeta = BOT_DIFFICULTY_META[diffKey];
        for (let i = 0; i < 4; i++) {
            if (seats[i] && seats[i].isBot) {
                const baseName = String(seats[i].name || "CPL AI").replace(/\s*\(.*?\)\s*$/, "");
                updates[`seats/${i}/botDifficulty`] = diffKey;
                updates[`seats/${i}/name`] = `${baseName} (${diffKey.toUpperCase()})`;
            }
        }
        await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), updates);
        showCasinoToast(`🤖 Bot Difficulty set to ${bMeta.label}!`);
    }
};

window.cycleTableArenaTheme = async function() {
    unlockAudioEngine();
    const keys = Object.keys(CPL_ARENAS);
    const cur = (activeRoomData && activeRoomData.arenaKey) ? activeRoomData.arenaKey : selectedArenaKey;
    const nextKey = keys[(keys.indexOf(cur) + 1) % keys.length];
    selectedArenaKey = nextKey;
    playLocalSound("flip");
    if (activeRoomCode) {
        await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
            arenaKey: nextKey,
            updatedAt: Date.now()
        });
        const aMeta = CPL_ARENAS[nextKey];
        showCasinoToast(`🏟️ Arena switched to ${aMeta.icon} ${aMeta.name}!`);
    }
};

window.cycleTableBotDifficulty = async function() {
    unlockAudioEngine();
    const keys = ["noob", "amateur", "pro", "legend"];
    const cur = (activeRoomData && activeRoomData.botDifficulty) ? activeRoomData.botDifficulty : selectedBotDifficulty;
    const nextDiff = keys[(keys.indexOf(cur) + 1) % keys.length];
    await window.changeRoomBotDifficultyInLobby(nextDiff);
};

window.toggleHandFanGrip = function() {
    unlockAudioEngine();
    fanGripEnabled = !fanGripEnabled;
    try { localStorage.setItem("cpl_fan_grip_mode", String(fanGripEnabled)); } catch (e) {}
    const btn = document.getElementById("btn-toggle-fan-grip");
    if (btn) {
        btn.classList.toggle("active", fanGripEnabled);
        btn.innerText = fanGripEnabled ? "🖐️ Fan Grip: ON" : "🎴 Flat Grid: ON";
    }
    if (activeRoomData) {
        renderLocalPlayerHand(activeRoomData, getLocalSeatIndex());
    }
};

function initOnlinePlayerSystem() {
    try {
        const saved = localStorage.getItem("cpl_online_player_v1");
        if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed && parsed.id) {
                onlinePlayer = { ...onlinePlayer, ...parsed };
            }
        }
    } catch (e) {}

    if (!onlinePlayer.id) {
        onlinePlayer.id = generateUniquePlayerId();
        try { localStorage.setItem("cpl_online_player_v1", JSON.stringify(onlinePlayer)); } catch (e) {}
    }
    syncPlayerIdentityBar();
    renderArenaSelectorGrid();

    const fanBtn = document.getElementById("btn-toggle-fan-grip");
    if (fanBtn) {
        fanBtn.classList.toggle("active", fanGripEnabled);
        fanBtn.innerText = fanGripEnabled ? "🖐️ Fan Grip: ON" : "🎴 Flat Grid: ON";
    }

    onValue(ref(db, "cpl_online_arena/rooms"), (snap) => {
        const roomsObj = snap.exists() ? snap.val() : {};
        allRoomsSnapshotCache = roomsObj;
        cleanupStaleOnlineRooms(roomsObj, false);
        renderPublicRoomsDirectory(roomsObj);
    });

    setInterval(() => {
        if (allRoomsSnapshotCache && Object.keys(allRoomsSnapshotCache).length > 0) {
            cleanupStaleOnlineRooms(allRoomsSnapshotCache, false);
        }
    }, 60000);

    window.addEventListener("beforeunload", () => {
        if (activeRoomCode && activeRoomData) {
            const humans = countHumanPlayersInRoom(activeRoomData);
            if (humans <= 1) {
                remove(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`)).catch(() => {});
            }
        }
    });

    onValue(ref(db, "cpl_online_arena/players"), (snap) => {
        allOnlinePlayersRegistry = snap.exists() ? snap.val() : {};
        if (onlinePlayer.id && allOnlinePlayersRegistry[onlinePlayer.id]) {
            const remote = allOnlinePlayersRegistry[onlinePlayer.id];
            onlinePlayer = {
                ...onlinePlayer,
                ...remote,
                gamesPlayed: Math.max(Number(onlinePlayer.gamesPlayed) || 0, Number(remote.gamesPlayed) || 0),
                gamesWon: Math.max(Number(onlinePlayer.gamesWon) || 0, Number(remote.gamesWon) || 0),
                handsWon: Math.max(Number(onlinePlayer.handsWon) || 0, Number(remote.handsWon) || 0),
                kotsGiven: Math.max(Number(onlinePlayer.kotsGiven) || 0, Number(remote.kotsGiven) || 0),
                kotsRemoved: Math.max(Number(onlinePlayer.kotsRemoved) || 0, Number(remote.kotsRemoved) || 0),
                kotsReceived: Math.max(Number(onlinePlayer.kotsReceived) || 0, Number(remote.kotsReceived) || 0),
                trumpChosenCount: Math.max(Number(onlinePlayer.trumpChosenCount) || 0, Number(remote.trumpChosenCount) || 0),
                trumpChosenAndWon: Math.max(Number(onlinePlayer.trumpChosenAndWon) || 0, Number(remote.trumpChosenAndWon) || 0),
                kholDoCount: Math.max(Number(onlinePlayer.kholDoCount) || 0, Number(remote.kholDoCount) || 0)
            };
            try { localStorage.setItem("cpl_online_player_v1", JSON.stringify(onlinePlayer)); } catch (e) {}
            syncPlayerIdentityBar();
        }
        renderOnlinePlayerStatsUI();
    });
}

function syncPlayerIdentityBar() {
    const uidEl = document.getElementById("online-my-uid");
    const nameEl = document.getElementById("online-my-username");
    const statsLineEl = document.getElementById("online-my-stats-line");
    const avatarWrap = document.getElementById("online-my-avatar-badge");

    if (uidEl) uidEl.innerText = onlinePlayer.id || "CPL-0000";
    if (nameEl) nameEl.innerText = onlinePlayer.name || "Not Logged In";
    const sObj = SOUND_KEYS.find(s => s.key === onlinePlayer.soundKey);
    const soundLabel = onlinePlayer.customSound ? onlinePlayer.customSound : (sObj ? sObj.name : "Royal Fanfare");

    if (statsLineEl) {
        if (onlinePlayer.name) {
            statsLineEl.innerText = `🏆 Wins: ${onlinePlayer.gamesWon || 0}/${onlinePlayer.gamesPlayed || 0} • 🃏 Hands Won: ${onlinePlayer.handsWon || 0} • 🔥 KOTs Given: ${onlinePlayer.kotsGiven || 0} • 👑 Trump Wins: ${onlinePlayer.trumpChosenAndWon || 0}/${onlinePlayer.trumpChosenCount || 0} • 🔊 ${soundLabel}`;
        } else {
            statsLineEl.innerText = "Create your Player ID or Login below to start playing Online Trump!";
        }
    }
    if (avatarWrap) avatarWrap.innerHTML = window.getLogoHTML(onlinePlayer.avatar || "👑", "logo-sm");

    const uidPreview = document.getElementById("prof-uid-preview");
    const nameInput = document.getElementById("prof-username");
    const avatarInput = document.getElementById("prof-avatar");
    const soundInput = document.getElementById("prof-sound");
    const customSoundInput = document.getElementById("prof-custom-audio");

    if (uidPreview) uidPreview.innerText = onlinePlayer.id;
    if (nameInput && document.activeElement !== nameInput) nameInput.value = onlinePlayer.name || "";
    if (avatarInput && document.activeElement !== avatarInput) avatarInput.value = onlinePlayer.avatar || "images/pkb.png";
    if (soundInput && document.activeElement !== soundInput) soundInput.value = onlinePlayer.soundKey || "royal";
    if (customSoundInput && document.activeElement !== customSoundInput) customSoundInput.value = onlinePlayer.customSound || "";
}

window.switchOnlineSubTab = function(subTab) {
    unlockAudioEngine();
    playLocalSound("flip");
    currentOnlineSubTab = subTab;

    document.getElementById("btn-online-nav-play")?.classList.toggle("active", subTab === "play");
    document.getElementById("btn-online-nav-stats")?.classList.toggle("active", subTab === "stats");
    document.getElementById("btn-online-nav-id")?.classList.toggle("active", subTab === "id");

    if (subTab === "stats") {
        document.getElementById("online-view-profile")?.classList.add("hidden-view");
        document.getElementById("online-view-lobby")?.classList.add("hidden-view");
        document.getElementById("online-view-room-teams")?.classList.add("hidden-view");
        document.getElementById("online-view-arena")?.classList.add("hidden-view");
        document.getElementById("online-view-stats")?.classList.remove("hidden-view");
        renderOnlinePlayerStatsUI();
    } else if (subTab === "id") {
        window.openOnlineProfileModal();
    } else {
        document.getElementById("online-view-stats")?.classList.add("hidden-view");
        initOnlineArenaView();
    }
};

function renderOnlinePlayerStatsUI() {
    const mpEl = document.getElementById("st-matches-played");
    const winPctEl = document.getElementById("st-win-pct");
    const hwEl = document.getElementById("st-hands-won");
    const kgEl = document.getElementById("st-kots-given");
    const krEl = document.getElementById("st-kots-removed");
    const twEl = document.getElementById("st-trump-won");
    const twPctEl = document.getElementById("st-trump-win-pct");

    const gp = Number(onlinePlayer.gamesPlayed) || 0;
    const gw = Number(onlinePlayer.gamesWon) || 0;
    const hw = Number(onlinePlayer.handsWon) || 0;
    const kg = Number(onlinePlayer.kotsGiven) || 0;
    const krem = Number(onlinePlayer.kotsRemoved) || 0;
    const krec = Number(onlinePlayer.kotsReceived) || 0;
    const tc = Number(onlinePlayer.trumpChosenCount) || 0;
    const tcw = Number(onlinePlayer.trumpChosenAndWon) || 0;

    const winPct = gp > 0 ? Math.round((gw / gp) * 100) : 0;
    const trumpWinPct = tc > 0 ? Math.round((tcw / tc) * 100) : 0;

    if (mpEl) mpEl.innerText = `${gw} W / ${gp} P`;
    if (winPctEl) winPctEl.innerText = `Match Win Rate: ${winPct}%`;
    if (hwEl) hwEl.innerText = String(hw);
    if (kgEl) kgEl.innerText = String(kg);
    if (krEl) krEl.innerText = `KOTs Removed: ${krem} | Suffered: ${krec}`;
    if (twEl) twEl.innerText = `${tcw} / ${tc}`;
    if (twPctEl) twPctEl.innerText = `Trump Call Win Rate: ${trumpWinPct}%`;

    const tbody = document.getElementById("online-players-leaderboard-body");
    if (!tbody) return;
    tbody.innerHTML = "";

    const playersMap = { ...allOnlinePlayersRegistry };
    if (onlinePlayer.id && onlinePlayer.name) {
        playersMap[onlinePlayer.id] = { ...onlinePlayer, ...(playersMap[onlinePlayer.id] || {}) };
    }

    const list = Object.values(playersMap).filter(p => p && p.id && p.name && !p.isBot);
    list.sort((a, b) => {
        if ((Number(b.gamesWon) || 0) !== (Number(a.gamesWon) || 0)) return (Number(b.gamesWon) || 0) - (Number(a.gamesWon) || 0);
        if ((Number(b.kotsGiven) || 0) !== (Number(a.kotsGiven) || 0)) return (Number(b.kotsGiven) || 0) - (Number(a.kotsGiven) || 0);
        return (Number(b.handsWon) || 0) - (Number(a.handsWon) || 0);
    });

    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="color:var(--text-gray); padding:20px;">No registered players have completed an online match yet. Create your ID and play a game!</td></tr>`;
        return;
    }

    list.forEach((p, idx) => {
        const pGp = Number(p.gamesPlayed) || 0;
        const pGw = Number(p.gamesWon) || 0;
        const pWinPct = pGp > 0 ? Math.round((pGw / pGp) * 100) + "%" : "0%";
        const pTc = Number(p.trumpChosenCount) || 0;
        const pTcw = Number(p.trumpChosenAndWon) || 0;
        const isMe = p.id === onlinePlayer.id;

        const row = tbody.insertRow();
        if (isMe) row.style.background = "rgba(212, 175, 55, 0.08)";
        row.innerHTML = `
            <td>${window.getRankHTML(idx)}</td>
            <td class="team-col">
                <div style="display:flex; align-items:center; gap:10px; font-weight:700;">
                    ${window.getLogoHTML(p.avatar || "👑", "logo-sm")}
                    <div>
                        <div style="color:${isMe ? "var(--accent-bright)" : "var(--text-main)"};">${p.name} ${isMe ? "(You)" : ""}</div>
                        <div style="font-size:0.7rem; color:var(--text-gray);">${p.id}</div>
                    </div>
                </div>
            </td>
            <td>${pGp}</td>
            <td style="color:var(--accent); font-weight:800;">${pGw} (${pWinPct})</td>
            <td style="font-weight:700;">${Number(p.handsWon) || 0}</td>
            <td style="color:#4ade80; font-weight:800;">${Number(p.kotsGiven) || 0} 🔥</td>
            <td style="color:var(--accent-bright); font-weight:700;">${pTcw} / ${pTc} 👑</td>
        `;
    });
}

function initOnlineArenaView() {
    syncPlayerIdentityBar();
    renderArenaSelectorGrid();
    const profCard = document.getElementById("online-view-profile");
    const statsCard = document.getElementById("online-view-stats");
    const roomHub = document.getElementById("online-view-lobby");
    const lobbyCard = document.getElementById("online-view-room-teams");
    const arenaWrap = document.getElementById("online-view-arena");

    statsCard?.classList.add("hidden-view");

    if (!onlinePlayer.name || !onlinePlayer.name.trim()) {
        profCard?.classList.remove("hidden-view");
        roomHub?.classList.add("hidden-view");
        lobbyCard?.classList.add("hidden-view");
        arenaWrap?.classList.add("hidden-view");
        document.getElementById("btn-online-nav-play")?.classList.remove("active");
        document.getElementById("btn-online-nav-id")?.classList.add("active");
    } else if (!activeRoomCode) {
        profCard?.classList.add("hidden-view");
        roomHub?.classList.remove("hidden-view");
        lobbyCard?.classList.add("hidden-view");
        arenaWrap?.classList.add("hidden-view");
        document.getElementById("btn-online-nav-play")?.classList.add("active");
        document.getElementById("btn-online-nav-id")?.classList.remove("active");
    } else {
        profCard?.classList.add("hidden-view");
        roomHub?.classList.add("hidden-view");
        renderActiveOnlineRoom();
    }
}

window.openOnlineProfileModal = function() {
    unlockAudioEngine();
    syncPlayerIdentityBar();
    document.getElementById("online-view-stats")?.classList.add("hidden-view");
    document.getElementById("online-view-lobby")?.classList.add("hidden-view");
    document.getElementById("online-view-room-teams")?.classList.add("hidden-view");
    document.getElementById("online-view-arena")?.classList.add("hidden-view");
    document.getElementById("online-view-profile")?.classList.remove("hidden-view");
};

window.switchOnlineAuthTab = function(tab) {
    const isLogin = tab === "login";
    document.getElementById("auth-tab-signup")?.classList.toggle("active", !isLogin);
    document.getElementById("auth-tab-login")?.classList.toggle("active", isLogin);
    document.getElementById("online-signup-box")?.classList.toggle("hidden-view", isLogin);
    document.getElementById("online-login-box")?.classList.toggle("hidden-view", !isLogin);
};

window.regenerateNewPlayerId = function() {
    onlinePlayer = {
        id: generateUniquePlayerId(),
        name: document.getElementById("prof-username")?.value.trim() || "",
        avatar: document.getElementById("prof-avatar")?.value.trim() || "images/pkb.png",
        soundKey: document.getElementById("prof-sound")?.value || "royal",
        customSound: document.getElementById("prof-custom-audio")?.value.trim() || "",
        gamesPlayed: 0,
        gamesWon: 0,
        handsWon: 0,
        kotsGiven: 0,
        kotsRemoved: 0,
        kotsReceived: 0,
        trumpChosenCount: 0,
        trumpChosenAndWon: 0,
        kholDoCount: 0
    };
    syncPlayerIdentityBar();
};

window.loginWithExistingOnlineId = async function() {
    unlockAudioEngine();
    const rawQuery = document.getElementById("login-uid-input")?.value.trim() || "";
    if (!rawQuery) {
        alert("⚠️ Please enter your CPL-XXXX Unique ID or registered Username!");
        return;
    }

    const snap = await get(ref(db, "cpl_online_arena/players"));
    const players = snap.exists() ? snap.val() : {};
    const upper = rawQuery.toUpperCase();

    let found = players[upper] || null;
    if (!found) {
        found = Object.values(players).find(p => p && (
            String(p.id).toUpperCase() === upper ||
            String(p.name || "").toLowerCase() === rawQuery.toLowerCase()
        ));
    }

    if (!found) {
        alert(`❌ No player found with ID or Username "${rawQuery}". You can switch to 'Create New ID' to register it!`);
        return;
    }

    onlinePlayer = { ...onlinePlayer, ...found };
    try { localStorage.setItem("cpl_online_player_v1", JSON.stringify(onlinePlayer)); } catch (e) {}
    playLocalSound(onlinePlayer.soundKey || "royal", onlinePlayer.soundKey || "royal", false, onlinePlayer.customSound || null);
    syncPlayerIdentityBar();
    alert(`✅ Welcome back, ${onlinePlayer.name} (${onlinePlayer.id})! Your profile & career stats are loaded.`);
    initOnlineArenaView();
};

window.selectProfileAvatar = function(val, btnEl = null) {
    if (typeof val === "object" && val !== null) {
        btnEl = val;
        val = btnEl.getAttribute("data-avatar") || "👑";
    }
    const input = document.getElementById("prof-avatar");
    if (input) input.value = val;
    document.querySelectorAll(".avatar-pick-btn").forEach(b => b.classList.remove("selected"));
    if (btnEl) btnEl.classList.add("selected");
};

window.previewProfileSound = function() {
    unlockAudioEngine();
    const sKey = document.getElementById("prof-sound")?.value || "royal";
    const cPath = document.getElementById("prof-custom-audio")?.value.trim() || "";
    playLocalSound(sKey, sKey, false, cPath || null);
};

window.saveOnlinePlayerProfile = async function() {
    unlockAudioEngine();
    const nameVal = document.getElementById("prof-username")?.value.trim() || "";
    if (!nameVal) {
        alert("⚠️ Please enter your Player Username to create your CPL Online ID!");
        return;
    }
    const avatarVal = document.getElementById("prof-avatar")?.value.trim() || "images/pkb.png";
    const soundVal = document.getElementById("prof-sound")?.value || "royal";
    const customSoundVal = document.getElementById("prof-custom-audio")?.value.trim() || "";

    onlinePlayer.name = nameVal;
    onlinePlayer.avatar = avatarVal;
    onlinePlayer.soundKey = soundVal;
    onlinePlayer.customSound = customSoundVal;

    try { localStorage.setItem("cpl_online_player_v1", JSON.stringify(onlinePlayer)); } catch (e) {}
    await set(ref(db, `cpl_online_arena/players/${onlinePlayer.id}`), {
        ...onlinePlayer,
        updatedAt: Date.now()
    });

    playLocalSound(onlinePlayer.soundKey, onlinePlayer.soundKey, false, onlinePlayer.customSound || null);
    syncPlayerIdentityBar();

    if (activeRoomCode && activeRoomData && activeRoomData.seats) {
        for (let s = 0; s < 4; s++) {
            if (activeRoomData.seats[s] && activeRoomData.seats[s].id === onlinePlayer.id) {
                update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}/seats/${s}`), {
                    name: onlinePlayer.name,
                    avatar: onlinePlayer.avatar,
                    soundKey: onlinePlayer.soundKey,
                    customSound: onlinePlayer.customSound
                });
            }
        }
    }

    initOnlineArenaView();
};

window.openOnlineRulesModal = function() {
    history.pushState({ modal: "online-rules" }, "");
    document.getElementById("online-rules-modal")?.classList.remove("hidden-view");
};

window.closeOnlineRulesModal = function() {
    document.getElementById("online-rules-modal")?.classList.add("hidden-view");
};

// ==============================================================
// 🃏 REALISTIC 52 PLAYING CARDS (VECTOR COURT ART & PIP GRIDS)
// ==============================================================
function createOrdered52CardDeck() {
    const suits = ["S", "H", "C", "D"];
    const ranks = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
    const deck = [];
    suits.forEach(s => {
        ranks.forEach(r => {
            deck.push(`${r}_${s}`);
        });
    });
    let washed = [...deck];
    for (let pass = 0; pass < 3; pass++) {
        const cut = 22 + Math.floor(Math.random() * 8);
        const left = washed.slice(0, cut);
        const right = washed.slice(cut);
        const merged = [];
        while (left.length || right.length) {
            if (left.length) merged.push(left.shift());
            if (right.length) merged.push(right.shift());
        }
        washed = merged;
    }
    return washed;
}

function parseCardCode(code) {
    if (!code || typeof code !== "string") return { code: "A_S", rank: "A", suit: "S", symbol: "♠", colorClass: "black-card", value: 14 };
    const [rank, suit] = code.split("_");
    const meta = SUIT_META[suit] || SUIT_META.S;
    return {
        code,
        rank,
        suit,
        symbol: meta.symbol,
        suitName: meta.name,
        colorClass: meta.isRed ? "red-card" : "black-card",
        value: RANK_ORDER[rank] || 2
    };
}

// 15-cell (3 cols x 5 rows, indices 0..14) authentic casino pip coordinate layouts for 2..10
const PIP_GRID_LAYOUTS = {
    "2":  [1, 13],
    "3":  [1, 7, 13],
    "4":  [0, 2, 12, 14],
    "5":  [0, 2, 7, 12, 14],
    "6":  [0, 2, 6, 8, 12, 14],
    "7":  [0, 2, 4, 6, 8, 12, 14],
    "8":  [0, 2, 4, 6, 8, 10, 12, 14],
    "9":  [0, 2, 3, 5, 7, 9, 11, 12, 14],
    "10": [0, 2, 3, 4, 5, 9, 10, 11, 12, 14]
};

function buildCardCenterArtHTML(c) {
    if (c.rank === "A") {
        return `
            <div class="c-center-art">
                <svg viewBox="0 0 64 84" aria-hidden="true">
                    <circle cx="32" cy="42" r="25" fill="none" stroke="#D4AF37" stroke-width="1.4" stroke-dasharray="3 2"/>
                    <circle cx="32" cy="42" r="20" fill="rgba(212,175,55,0.08)" stroke="#D4AF37" stroke-width="0.9"/>
                    <text x="32" y="53" text-anchor="middle" font-size="34" fill="currentColor" font-family="Cinzel, serif">${c.symbol}</text>
                    <text x="32" y="14" text-anchor="middle" font-size="7" font-weight="800" fill="#AA8A29" font-family="Cinzel, serif">CPL ACE</text>
                </svg>
            </div>
        `;
    }

    if (c.rank === "K" || c.rank === "Q" || c.rank === "J") {
        const crownPath = c.rank === "K"
            ? "M16 24 L20 13 L26 20 L32 11 L38 20 L44 13 L48 24 Z"
            : (c.rank === "Q"
                ? "M18 24 L22 14 L28 21 L32 13 L36 21 L42 14 L46 24 Z"
                : "M20 24 L24 15 L32 18 L40 15 L44 24 Z");
        const roleLabel = c.rank === "K" ? "KING" : (c.rank === "Q" ? "QUEEN" : "JACK");
        const weaponSvg = c.rank === "K"
            ? `<path d="M48 56 L54 26 M49 32 L55 34" stroke="#D4AF37" stroke-width="2.2" stroke-linecap="round"/>`
            : (c.rank === "Q"
                ? `<circle cx="50" cy="32" r="4.5" fill="#D4AF37"/><path d="M50 37 L48 56" stroke="#D4AF37" stroke-width="2" stroke-linecap="round"/>`
                : `<path d="M14 26 L14 56 M14 26 L20 32 L14 36" stroke="#D4AF37" stroke-width="2.1" fill="none" stroke-linejoin="round"/>`);

        return `
            <div class="c-center-art">
                <div class="court-art-frame">
                    <svg viewBox="0 0 64 84" aria-hidden="true">
                        <path d="${crownPath}" fill="#D4AF37" stroke="#9A7617" stroke-width="1.2"/>
                        <circle cx="32" cy="34" r="9.5" fill="#FDE68A" stroke="#9A7617" stroke-width="1.3"/>
                        <circle cx="29" cy="33" r="1.2" fill="#1E293B"/>
                        <circle cx="35" cy="33" r="1.2" fill="#1E293B"/>
                        <path d="M29 38 Q32 40 35 38" stroke="#9A7617" stroke-width="1.2" fill="none"/>
                        <path d="M16 64 C17 48, 47 48, 48 64 Z" fill="currentColor" opacity="0.88" stroke="#D4AF37" stroke-width="1.5"/>
                        <path d="M24 47 L32 58 L40 47" fill="none" stroke="#FFE066" stroke-width="1.6"/>
                        ${weaponSvg}
                        <text x="15" y="21" text-anchor="middle" font-size="12" fill="currentColor">${c.symbol}</text>
                        <text x="49" y="75" text-anchor="middle" font-size="12" fill="currentColor">${c.symbol}</text>
                        <rect x="14" y="65" width="36" height="11" rx="3" fill="#0F172A" stroke="#D4AF37" stroke-width="0.9"/>
                        <text x="32" y="73" text-anchor="middle" font-size="6.8" font-weight="800" fill="#FFE066" font-family="Cinzel, serif" letter-spacing="0.8">${roleLabel}</text>
                    </svg>
                </div>
            </div>
        `;
    }

    const activeCells = PIP_GRID_LAYOUTS[c.rank] || [7];
    let cellsHtml = "";
    for (let i = 0; i < 15; i++) {
        if (activeCells.includes(i)) {
            const isInverted = i >= 9;
            const isLarge = activeCells.length <= 3;
            cellsHtml += `<span class="pip-cell ${isInverted ? "pip-inverted" : ""} ${isLarge ? "pip-lg" : ""}">${c.symbol}</span>`;
        } else {
            cellsHtml += `<span class="pip-cell"></span>`;
        }
    }
    return `<div class="c-center-art"><div class="c-pip-grid">${cellsHtml}</div></div>`;
}

function renderPlayingCardHTML(code, extraClasses = "", onClickJs = "", badgeText = "", isTrumpSuit = false, inlineStyle = "") {
    const c = parseCardCode(code);
    const clickAttr = onClickJs ? `onclick="${onClickJs}"` : "";
    const styleAttr = inlineStyle ? `style="${inlineStyle}"` : "";
    const badgeHtml = badgeText ? `<div class="card-corner-tag">${badgeText}</div>` : "";
    const trumpBadgeHtml = isTrumpSuit ? `<div class="c-trump-star" title="Trump Suit">★</div>` : "";
    const centerArtHtml = buildCardCenterArtHTML(c);

    return `
        <div class="playing-card ${c.colorClass} suit-${c.suit} ${isTrumpSuit ? "is-trump-card" : ""} ${extraClasses}" ${clickAttr} ${styleAttr} data-card="${c.code}">
            ${trumpBadgeHtml}
            <div class="c-corner-top">
                <span class="c-rank">${c.rank}</span>
                <span class="c-suit-sm">${c.symbol}</span>
            </div>
            ${centerArtHtml}
            <div class="c-corner-bot">
                <span class="c-rank">${c.rank}</span>
                <span class="c-suit-sm">${c.symbol}</span>
            </div>
            ${badgeHtml}
        </div>
    `;
}

function computeDeckSuitClumpiness(deck) {
    const arr = normalizeArray(deck);
    if (arr.length < 2) return "Balanced Stack";
    let sameAdjacent = 0;
    for (let i = 1; i < arr.length; i++) {
        if (parseCardCode(arr[i]).suit === parseCardCode(arr[i - 1]).suit) {
            sameAdjacent++;
        }
    }
    const pct = Math.round((sameAdjacent / (arr.length - 1)) * 100);
    if (pct >= 45) return `Suit Clumping: ${pct}% (Collected Trick Runs)`;
    if (pct >= 28) return `Suit Mix: ${pct}% (Medium Cut Mix)`;
    return `Suit Mix: ${pct}% (Highly Interleaved)`;
}

// ==============================================================
// 🏟️ CREATE / JOIN ROOM, AUTO-CLEANUP & TEAM LOBBY
// ==============================================================
function renderPublicRoomsDirectory(roomsObj) {
    const container = document.getElementById("active-rooms-list");
    if (!container) return;

    const now = Date.now();
    const entries = Object.values(roomsObj || {}).filter(r => r && r.code && !isRoomStaleOrAbandoned(r, now));
    entries.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));

    if (entries.length === 0) {
        container.innerHTML = `<p style="color:var(--text-gray); font-size:0.85rem;">No open rooms right now. Click <b>Create Room</b> or <b>Play Selected Arena</b> above!</p>`;
        return;
    }

    container.innerHTML = entries.map(r => {
        const seats = r.seats || {};
        const count = [0, 1, 2, 3].filter(i => seats[i] && seats[i].id).length;
        const humans = countHumanPlayersInRoom(r);
        const arenaMeta = CPL_ARENAS[r.arenaKey] || CPL_ARENAS.vegas;
        const botMeta = BOT_DIFFICULTY_META[r.botDifficulty] || BOT_DIFFICULTY_META.pro;
        const idleMin = Math.max(0, Math.floor((now - Number(r.updatedAt || r.createdAt || now)) / 60000));
        const ageText = idleMin === 0 ? "Just now" : `${idleMin}m ago`;
        const statusLabel = r.status === "lobby"
            ? `🟢 Open Lobby (${count}/4 Seated • ${humans} Human)`
            : `🔥 In Progress (${r.status.toUpperCase()} • Hand ${r.handNumber || 1}/13)`;
        return `
            <div class="active-room-item">
                <div>
                    <div style="font-weight:800; color:var(--accent-bright); font-size:0.95rem;">
                        ${arenaMeta.icon} Room #${r.code} — ${r.roomName || "CPL Table"}
                    </div>
                    <div style="font-size:0.74rem; color:var(--text-gray);">
                        ${arenaMeta.name} (${botMeta.shortLabel}) • ${r.teamA?.name || "Team A"} vs ${r.teamB?.name || "Team B"} • ${statusLabel} • ${ageText}
                    </div>
                </div>
                <div class="room-item-actions">
                    <button class="btn-accent" style="width:auto; padding:7px 14px; font-size:0.8rem;" onclick="joinOnlineRoomByCode('${r.code}')">🚪 Join</button>
                    <button class="btn-danger" style="width:auto; padding:7px 10px; font-size:0.78rem;" title="Delete Room" onclick="deleteSpecificOnlineRoom('${r.code}', event)">🗑️</button>
                </div>
            </div>
        `;
    }).join("");
}

function buildBotSeatProfiles(diffKey) {
    const tag = (diffKey || "pro").toUpperCase();
    return [
        { id: "BOT-PKB", name: `Badshah AI (${tag})`, avatar: "images/pkb.png", soundKey: "royal", isBot: true, botDifficulty: diffKey },
        { id: "BOT-HAR", name: `Haryanvi AI (${tag})`, avatar: "images/h.png", soundKey: "sword", isBot: true, botDifficulty: diffKey },
        { id: "BOT-PARTNER", name: `Badshah Partner (${tag})`, avatar: "images/pkb.png", soundKey: "royal", isBot: true, botDifficulty: diffKey },
        { id: "BOT-CGG", name: `Shooter AI (${tag})`, avatar: "images/cg.png", soundKey: "gunfire", isBot: true, botDifficulty: diffKey }
    ];
}

window.startQuickPlayWithBots = async function() {
    unlockAudioEngine();
    if (!onlinePlayer.name) {
        window.openOnlineProfileModal();
        return;
    }
    const code = generateRoomCode();
    const initialDeck = createOrdered52CardDeck();
    const arenaMeta = CPL_ARENAS[selectedArenaKey] || CPL_ARENAS.vegas;
    const diffKey = selectedBotDifficulty || arenaMeta.recommendedBot || "pro";
    const botSeats = buildBotSeatProfiles(diffKey);

    const newRoom = {
        code: code,
        roomName: `${arenaMeta.icon} ${arenaMeta.name} (${onlinePlayer.name})`,
        hostId: onlinePlayer.id,
        arenaKey: arenaMeta.key,
        botDifficulty: diffKey,
        isBotPracticeRoom: true,
        status: "lobby",
        countdownStartAt: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        gameNumber: 1,
        teamA: { name: "Prayagraj Royals", gamesWon: 0, kotMarksOnThem: 0 },
        teamB: { name: "Haryanvi Warriors", gamesWon: 0, kotMarksOnThem: 0 },
        seats: {
            "0": {
                id: onlinePlayer.id,
                name: onlinePlayer.name,
                avatar: onlinePlayer.avatar,
                soundKey: onlinePlayer.soundKey,
                customSound: onlinePlayer.customSound || "",
                isBot: false
            },
            "1": botSeats[1],
            "2": botSeats[2],
            "3": botSeats[3]
        },
        deck: initialDeck,
        dealerSeat: -1,
        trumpSelectorSeat: -1,
        specialRiffleUsed: false,
        overhandShuffleCount: 0,
        hinduBoxShuffleCount: 0,
        lastShuffleAction: "",
        lastShuffleEvent: null,
        lastDealEvent: null,
        trumpSuit: "",
        kholDoActive: false,
        kholDoCards: [],
        kholDoTiedSuits: [],
        kholDoMessage: "",
        hands: { "0": [], "1": [], "2": [], "3": [] },
        turnSeat: -1,
        leadSuit: "",
        currentTrick: [],
        completedTricks: [],
        handNumber: 1,
        resolvingHandNumber: 0,
        scores: { A: 0, B: 0 },
        streakTeam: "",
        streakCount: 0,
        kotAchievedInGame: { A: false, B: false },
        lastRoundSummary: null,
        chatMessages: []
    };

    botSignaledShortSuitsCache = {};
    await set(ref(db, `cpl_online_arena/rooms/${code}`), newRoom);
    playLocalSound("shuffle");
    subscribeToOnlineRoom(code);
    setTimeout(() => {
        launchFirstGameJackDealOff();
    }, 350);
};

window.createOnlineTrumpRoom = async function() {
    unlockAudioEngine();
    if (!onlinePlayer.name) {
        window.openOnlineProfileModal();
        return;
    }

    const arenaPick = document.getElementById("create-room-arena")?.value || selectedArenaKey || "vegas";
    const diffPick = document.getElementById("create-room-bot-diff")?.value || selectedBotDifficulty || "pro";
    selectedArenaKey = arenaPick;
    selectedBotDifficulty = diffPick;

    const arenaMeta = CPL_ARENAS[arenaPick] || CPL_ARENAS.vegas;
    const roomName = document.getElementById("create-room-name")?.value.trim() || `${arenaMeta.icon} ${onlinePlayer.name}'s ${arenaMeta.name}`;
    const teamAName = document.getElementById("create-teamA-name")?.value.trim() || "Prayagraj Royals";
    const teamBName = document.getElementById("create-teamB-name")?.value.trim() || "Haryanvi Warriors";
    const code = generateRoomCode();

    const initialDeck = createOrdered52CardDeck();

    const newRoom = {
        code: code,
        roomName: roomName,
        hostId: onlinePlayer.id,
        arenaKey: arenaPick,
        botDifficulty: diffPick,
        status: "lobby",
        countdownStartAt: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        gameNumber: 1,
        teamA: {
            name: teamAName,
            gamesWon: 0,
            kotMarksOnThem: 0
        },
        teamB: {
            name: teamBName,
            gamesWon: 0,
            kotMarksOnThem: 0
        },
        seats: {
            "0": {
                id: onlinePlayer.id,
                name: onlinePlayer.name,
                avatar: onlinePlayer.avatar,
                soundKey: onlinePlayer.soundKey,
                customSound: onlinePlayer.customSound || "",
                isBot: false
            },
            "1": null,
            "2": null,
            "3": null
        },
        deck: initialDeck,
        dealerSeat: -1,
        trumpSelectorSeat: -1,
        specialRiffleUsed: false,
        overhandShuffleCount: 0,
        hinduBoxShuffleCount: 0,
        lastShuffleAction: "",
        lastShuffleEvent: null,
        lastDealEvent: null,
        trumpSuit: "",
        kholDoActive: false,
        kholDoCards: [],
        kholDoTiedSuits: [],
        kholDoMessage: "",
        hands: { "0": [], "1": [], "2": [], "3": [] },
        turnSeat: -1,
        leadSuit: "",
        currentTrick: [],
        completedTricks: [],
        handNumber: 1,
        resolvingHandNumber: 0,
        scores: { A: 0, B: 0 },
        streakTeam: "",
        streakCount: 0,
        kotAchievedInGame: { A: false, B: false },
        lastRoundSummary: null,
        chatMessages: []
    };

    botSignaledShortSuitsCache = {};
    await set(ref(db, `cpl_online_arena/rooms/${code}`), newRoom);
    playLocalSound("shuffle");
    subscribeToOnlineRoom(code);
};

window.joinOnlineRoomByInput = function() {
    const codeInput = document.getElementById("join-room-code-input");
    const code = codeInput ? codeInput.value.trim().toUpperCase() : "";
    if (!code) {
        alert("⚠️ Please enter a valid 5-character Room Code.");
        return;
    }
    window.joinOnlineRoomByCode(code);
};

window.joinOnlineRoomByCode = async function(code) {
    unlockAudioEngine();
    if (!onlinePlayer.name) {
        window.openOnlineProfileModal();
        return;
    }
    const cleanCode = String(code).trim().toUpperCase();
    const roomRef = ref(db, `cpl_online_arena/rooms/${cleanCode}`);
    const snap = await get(roomRef);
    if (!snap.exists()) {
        alert(`❌ Room #${cleanCode} not found or has expired!`);
        return;
    }

    const rData = snap.val();
    const seats = rData.seats || {};
    let alreadySeated = false;
    for (let i = 0; i < 4; i++) {
        if (seats[i] && seats[i].id === onlinePlayer.id) {
            alreadySeated = true;
            break;
        }
    }

    if (!alreadySeated && rData.status === "lobby") {
        for (let i = 0; i < 4; i++) {
            if (!seats[i] || !seats[i].id) {
                await update(ref(db, `cpl_online_arena/rooms/${cleanCode}`), {
                    [`seats/${i}`]: {
                        id: onlinePlayer.id,
                        name: onlinePlayer.name,
                        avatar: onlinePlayer.avatar,
                        soundKey: onlinePlayer.soundKey,
                        customSound: onlinePlayer.customSound || "",
                        isBot: false
                    },
                    updatedAt: Date.now()
                });
                break;
            }
        }
    }

    playLocalSound("flip");
    subscribeToOnlineRoom(cleanCode);
};

function subscribeToOnlineRoom(code) {
    if (activeRoomUnsub) {
        activeRoomUnsub();
        activeRoomUnsub = null;
    }
    activeRoomCode = code;
    selectedHandCardCode = "";
    document.getElementById("btn-leave-room")?.classList.remove("hidden-view");

    const roomRef = ref(db, `cpl_online_arena/rooms/${code}`);
    activeRoomUnsub = onValue(roomRef, (snap) => {
        if (!snap.exists()) {
            if (activeRoomCode) {
                activeRoomCode = null;
                activeRoomData = null;
                document.getElementById("btn-leave-room")?.classList.add("hidden-view");
                initOnlineArenaView();
            }
            return;
        }
        activeRoomData = snap.val();
        renderActiveOnlineRoom();
    });
}

window.leaveOnlineRoom = async function() {
    unlockAudioEngine();
    clearInterval(countdownTimerInterval);
    clearTimeout(dealOffAnimTimeout);
    clearTimeout(trickClearTimeout);
    clearTimeout(trickFallbackWatchdog);
    clearTimeout(botActionTimeout);

    const codeToLeave = activeRoomCode;
    const roomSnap = activeRoomData;

    if (activeRoomUnsub) {
        activeRoomUnsub();
        activeRoomUnsub = null;
    }
    activeRoomCode = null;
    activeRoomData = null;
    selectedHandCardCode = "";
    document.getElementById("btn-leave-room")?.classList.add("hidden-view");

    if (codeToLeave && roomSnap) {
        const seats = roomSnap.seats || {};
        let remainingHumans = 0;
        const updates = {};
        const diffKey = roomSnap.botDifficulty || selectedBotDifficulty || "pro";

        for (let i = 0; i < 4; i++) {
            if (seats[i] && seats[i].id === onlinePlayer.id) {
                if (roomSnap.status === "lobby" || roomSnap.status === "countdown") {
                    updates[`seats/${i}`] = null;
                } else {
                    updates[`seats/${i}`] = {
                        id: `BOT-SUB-${i}`,
                        name: `${seats[i].name} (${diffKey.toUpperCase()} AI)`,
                        avatar: seats[i].avatar || "🤖",
                        soundKey: seats[i].soundKey || "royal",
                        isBot: true,
                        botDifficulty: diffKey
                    };
                }
            } else if (seats[i] && seats[i].id && !seats[i].isBot) {
                remainingHumans++;
            }
        }

        try {
            if (remainingHumans === 0) {
                await remove(ref(db, `cpl_online_arena/rooms/${codeToLeave}`));
            } else {
                updates["updatedAt"] = Date.now();
                if (roomSnap.hostId === onlinePlayer.id) {
                    const nextHumanSeat = [0, 1, 2, 3].find(idx => seats[idx] && seats[idx].id !== onlinePlayer.id && !seats[idx].isBot);
                    if (nextHumanSeat !== undefined) {
                        updates["hostId"] = seats[nextHumanSeat].id;
                    }
                }
                await update(ref(db, `cpl_online_arena/rooms/${codeToLeave}`), updates);
            }
        } catch (e) {
            console.warn("Room leave cleanup error:", e);
        }
    }

    initOnlineArenaView();
};

window.copyRoomCode = function() {
    if (!activeRoomCode) return;
    try {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(activeRoomCode).catch(() => {});
        }
    } catch (e) {}
    alert(`📋 Room Code #${activeRoomCode} copied! Share it with your 3 friends.`);
};

window.renameOnlineTeam = async function(teamKey) {
    if (!activeRoomCode || !activeRoomData) return;
    const currentName = teamKey === "A" ? (activeRoomData.teamA?.name || "Team A") : (activeRoomData.teamB?.name || "Team B");
    const newName = prompt(`Enter new name for Team ${teamKey}:`, currentName);
    if (!newName || !newName.trim()) return;
    const pathKey = teamKey === "A" ? "teamA/name" : "teamB/name";
    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
        [pathKey]: newName.trim(),
        updatedAt: Date.now()
    });
};

window.joinTeamSeat = async function(seatIdx) {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "lobby") return;
    const seats = activeRoomData.seats || {};
    const targetSeat = seats[seatIdx];

    if (targetSeat && targetSeat.id && targetSeat.id !== onlinePlayer.id && !targetSeat.isBot) {
        alert("That seat is already taken by another player!");
        return;
    }

    const updates = {};
    for (let i = 0; i < 4; i++) {
        if (seats[i] && seats[i].id === onlinePlayer.id) {
            updates[`seats/${i}`] = null;
        }
    }
    updates[`seats/${seatIdx}`] = {
        id: onlinePlayer.id,
        name: onlinePlayer.name,
        avatar: onlinePlayer.avatar,
        soundKey: onlinePlayer.soundKey,
        customSound: onlinePlayer.customSound || "",
        isBot: false
    };
    updates["updatedAt"] = Date.now();

    playLocalSound("cardslap");
    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), updates);
};

window.fillEmptySeatsWithBots = async function() {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData) return;
    const diffKey = activeRoomData.botDifficulty || selectedBotDifficulty || "pro";
    const botProfiles = buildBotSeatProfiles(diffKey);

    const seats = activeRoomData.seats || {};
    const updates = {};
    for (let i = 0; i < 4; i++) {
        if (!seats[i] || !seats[i].id) {
            updates[`seats/${i}`] = botProfiles[i];
        }
    }
    updates["botDifficulty"] = diffKey;
    updates["updatedAt"] = Date.now();
    playLocalSound("shuffle");
    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), updates);
};

window.removeBotsFromRoom = async function() {
    if (!activeRoomCode || !activeRoomData) return;
    const seats = activeRoomData.seats || {};
    const updates = {};
    for (let i = 0; i < 4; i++) {
        if (seats[i] && seats[i].isBot) {
            updates[`seats/${i}`] = null;
        }
    }
    updates["status"] = "lobby";
    updates["countdownStartAt"] = 0;
    updates["updatedAt"] = Date.now();
    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), updates);
};

window.hostStartCountdownNow = async function() {
    if (!activeRoomCode || !activeRoomData) return;
    const seats = activeRoomData.seats || {};
    const filled = [0, 1, 2, 3].every(i => seats[i] && seats[i].id);
    if (!filled) {
        alert("⚠️ All 4 seats (2 players on Team A and 2 players on Team B) must be filled first!");
        return;
    }
    clearInterval(countdownTimerInterval);
    launchFirstGameJackDealOff();
};

// ==============================================================
// 🎯 RENDER ACTIVE ROOM (LOBBY -> COUNTDOWN -> TABLE ARENA)
// ==============================================================
function getLocalSeatIndex() {
    if (!activeRoomData || !activeRoomData.seats) return 0;
    for (let i = 0; i < 4; i++) {
        if (activeRoomData.seats[i] && activeRoomData.seats[i].id === onlinePlayer.id) {
            return i;
        }
    }
    return 0;
}

function isRoomCoordinator() {
    if (!activeRoomData) return false;
    const seats = activeRoomData.seats || {};
    const hostStillSeated = [0, 1, 2, 3].some(i => seats[i] && !seats[i].isBot && seats[i].id === activeRoomData.hostId);
    if (hostStillSeated) {
        return activeRoomData.hostId === onlinePlayer.id;
    }
    for (let i = 0; i < 4; i++) {
        if (seats[i] && !seats[i].isBot) {
            return seats[i].id === onlinePlayer.id;
        }
    }
    return false;
}

function renderActiveOnlineRoom() {
    if (!activeRoomData) return;

    const profCard = document.getElementById("online-view-profile");
    const statsCard = document.getElementById("online-view-stats");
    const roomHub = document.getElementById("online-view-lobby");
    const lobbyCard = document.getElementById("online-view-room-teams");
    const arenaWrap = document.getElementById("online-view-arena");

    profCard?.classList.add("hidden-view");
    statsCard?.classList.add("hidden-view");
    roomHub?.classList.add("hidden-view");

    if (activeRoomData.status === "lobby" || activeRoomData.status === "countdown") {
        lobbyCard?.classList.remove("hidden-view");
        arenaWrap?.classList.add("hidden-view");
        renderOnlineTeamLobby();
    } else {
        lobbyCard?.classList.add("hidden-view");
        arenaWrap?.classList.remove("hidden-view");
        renderOnlineCircularTable();
    }
}

function renderOnlineTeamLobby() {
    const r = activeRoomData;
    const seats = r.seats || {};

    const codeLabel = document.getElementById("lobby-room-code");
    const titleLabel = document.getElementById("lobby-room-title");
    if (codeLabel) codeLabel.innerText = r.code;
    if (titleLabel) titleLabel.innerText = r.roomName || "4-Player Team Selection";

    const lobbyArenaSel = document.getElementById("lobby-arena-select");
    if (lobbyArenaSel && r.arenaKey && CPL_ARENAS[r.arenaKey]) {
        lobbyArenaSel.value = r.arenaKey;
    }
    const lobbyBotSel = document.getElementById("lobby-bot-diff-select");
    if (lobbyBotSel && r.botDifficulty && BOT_DIFFICULTY_META[r.botDifficulty]) {
        lobbyBotSel.value = r.botDifficulty;
    }

    const teamAEl = document.getElementById("lobby-teamA-name");
    const teamBEl = document.getElementById("lobby-teamB-name");
    if (teamAEl) teamAEl.innerText = r.teamA?.name || "Team Alpha";
    if (teamBEl) teamBEl.innerText = r.teamB?.name || "Team Bravo";

    const posLabels = ["Seat 1 — South (Team A)", "Seat 2 — West (Team B)", "Seat 3 — North (Team A Partner)", "Seat 4 — East (Team B Partner)"];
    const previewNames = ["S (Team A)", "W (Team B)", "N (Team A)", "E (Team B)"];

    for (let i = 0; i < 4; i++) {
        const slotEl = document.getElementById(`lobby-seat-${i}`);
        const cpEl = document.getElementById(`cp-seat-${i}`);
        const sData = seats[i];

        if (cpEl) {
            cpEl.innerText = sData && sData.id ? sData.name : previewNames[i];
        }
        if (!slotEl) continue;

        if (sData && sData.id) {
            const isMe = sData.id === onlinePlayer.id;
            slotEl.classList.add("seat-occupied");
            slotEl.innerHTML = `
                <div class="seat-player-info">
                    ${window.getLogoHTML(sData.avatar, "logo-sm")}
                    <div style="text-align:left;">
                        <div style="font-size:0.7rem; color:var(--text-gray);">${posLabels[i]}</div>
                        <div style="font-weight:800; color:${isMe ? "var(--accent-bright)" : "var(--text-main)"}; font-size:0.92rem;">
                            ${sData.name} ${isMe ? "(You)" : ""} ${sData.isBot ? "🤖" : ""}
                        </div>
                    </div>
                </div>
                <span class="seat-ready-pill seat-ready-yes">READY</span>
            `;
        } else {
            slotEl.classList.remove("seat-occupied");
            slotEl.innerHTML = `
                <div>
                    <div style="font-size:0.72rem; color:var(--text-gray);">${posLabels[i]}</div>
                    <div style="font-weight:700; color:var(--accent); font-size:0.88rem; margin-top:2px;">➕ Tap to Sit in This Seat</div>
                </div>
                <span class="btn-sm-edit">Sit</span>
            `;
        }
    }

    const all4Seated = [0, 1, 2, 3].every(i => seats[i] && seats[i].id);
    const countdownBanner = document.getElementById("room-countdown-banner");
    const countdownSecEl = document.getElementById("room-countdown-sec");
    const startNowBtn = document.getElementById("btn-force-start-room");

    if (all4Seated) {
        startNowBtn?.classList.remove("hidden-view");
        if (r.status === "lobby" && isRoomCoordinator()) {
            update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
                status: "countdown",
                countdownStartAt: Date.now(),
                updatedAt: Date.now()
            });
        }
    } else {
        startNowBtn?.classList.add("hidden-view");
        countdownBanner?.classList.add("hidden-view");
        clearInterval(countdownTimerInterval);
    }

    if (r.status === "countdown" && all4Seated) {
        countdownBanner?.classList.remove("hidden-view");
        clearInterval(countdownTimerInterval);
        countdownTimerInterval = setInterval(() => {
            if (!activeRoomData || activeRoomData.status !== "countdown") {
                clearInterval(countdownTimerInterval);
                return;
            }
            const elapsed = Math.floor((Date.now() - (activeRoomData.countdownStartAt || Date.now())) / 1000);
            const rem = Math.max(0, 5 - elapsed);
            if (countdownSecEl) countdownSecEl.innerText = String(rem);
            if (rem <= 0) {
                clearInterval(countdownTimerInterval);
                if (isRoomCoordinator()) {
                    launchFirstGameJackDealOff();
                }
            }
        }, 250);
    }
}

// ==============================================================
// 🎴 AUTOMATIC JACK ('J') DEAL-OFF (GAME 1) & SHUFFLE / DEAL FLOW
// ==============================================================
async function launchFirstGameJackDealOff() {
    if (!activeRoomCode || !activeRoomData) return;
    let rawDeck = normalizeArray(activeRoomData.deck);
    let deck = rawDeck.length === 52 ? rawDeck : createOrdered52CardDeck();

    const startSeat = Math.floor(Math.random() * 4);
    const trail = [];
    let jWinnerSeat = startSeat;

    for (let i = 0; i < deck.length; i++) {
        const seat = (startSeat + i) % 4;
        const cardCode = deck[i];
        const parsed = parseCardCode(cardCode);
        trail.push({ seat, card: cardCode });
        if (parsed.rank === "J") {
            jWinnerSeat = seat;
            break;
        }
    }

    const trumpSelectorSeat = (jWinnerSeat + 1) % 4;
    botSignaledShortSuitsCache = {};

    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
        status: "j_dealoff",
        deck: deck,
        jDealOffStartSeat: startSeat,
        jDealOffTrail: trail,
        dealerSeat: jWinnerSeat,
        trumpSelectorSeat: trumpSelectorSeat,
        specialRiffleUsed: false,
        overhandShuffleCount: 0,
        hinduBoxShuffleCount: 0,
        lastShuffleAction: "Jack (J) Deal-Off completed!",
        lastShuffleEvent: null,
        lastDealEvent: null,
        updatedAt: Date.now()
    });
}

window.advanceFromJackDealOff = async function() {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "j_dealoff") return;
    clearTimeout(dealOffAnimTimeout);
    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
        status: "shuffling",
        updatedAt: Date.now()
    });
};

// ==============================================================
// 🔀 REALISTIC LIVE-SYNCED DEALER SHUFFLES (VISIBLE TO ALL 4 PLAYERS)
// ==============================================================
function triggerLiveTableShuffleVisual(shufEvt, relMap) {
    if (!shufEvt || !shufEvt.id) return;
    playLocalSound("shuffle");

    const viz = document.getElementById("table-shuffle-visualizer");
    const pill = document.getElementById("live-shuffle-status-pill");
    const animLayer = document.getElementById("table-live-anim-layer");

    const animCls = shufEvt.type === "riffle" ? "anim-riffle" : (shufEvt.type === "box" ? "anim-box" : "anim-overhand");
    if (viz) {
        viz.classList.remove("anim-overhand", "anim-riffle", "anim-box");
        void viz.offsetWidth;
        viz.classList.add(animCls);
        setTimeout(() => {
            viz.classList.remove("anim-overhand", "anim-riffle", "anim-box");
        }, 1450);
    }

    if (pill) {
        pill.classList.add("shuffling-active");
        pill.innerText = shufEvt.label || `🔀 ${shufEvt.dealerName || "Dealer"} is shuffling the deck...`;
        setTimeout(() => {
            pill.classList.remove("shuffling-active");
        }, 1500);
    }

    // Also spawn visible shuffling packet animation on the felt table in front of the Dealer's seat
    if (animLayer && activeRoomData) {
        const dealerSeat = Number(activeRoomData.dealerSeat) || 0;
        const posKey = Object.keys(relMap || {}).find(k => relMap[k] === dealerSeat) || "south";
        const originOffsets = {
            north: { x: 0, y: -155 },
            south: { x: 0, y: 155 },
            west:  { x: -195, y: 0 },
            east:  { x: 195, y: 0 }
        };
        const orig = originOffsets[posKey] || { x: 0, y: 0 };

        for (let i = 0; i < 6; i++) {
            const cardEl = document.createElement("div");
            cardEl.className = "flying-deal-card";
            cardEl.innerText = i % 2 === 0 ? "♠" : "👑";
            const spreadX = orig.x + (i % 2 === 0 ? -36 : 36);
            const spreadY = orig.y + ((i - 2.5) * 8);
            cardEl.style.setProperty("--tx", `${spreadX}px`);
            cardEl.style.setProperty("--ty", `${spreadY}px`);
            cardEl.style.animationDuration = "0.52s";
            cardEl.style.animationDelay = `${i * 0.055}s`;
            animLayer.appendChild(cardEl);
            setTimeout(() => cardEl.remove(), 950);
        }
    }
}

function triggerLiveTableDealVisual(dealEvt, relMap) {
    if (!dealEvt || !dealEvt.id) return;
    playLocalSound("cardslap");

    const animLayer = document.getElementById("table-live-anim-layer");
    if (!animLayer) return;

    const targetVectors = {
        north: { x: 0, y: -185 },
        west:  { x: -230, y: 0 },
        east:  { x: 230, y: 0 },
        south: { x: 0, y: 185 }
    };

    if (dealEvt.type === "first5") {
        const trumpSeat = Number(dealEvt.trumpSeat) || 0;
        const posKey = Object.keys(relMap || {}).find(k => relMap[k] === trumpSeat) || "south";
        const vec = targetVectors[posKey] || { x: 0, y: 160 };
        for (let i = 0; i < 5; i++) {
            const cardEl = document.createElement("div");
            cardEl.className = "flying-deal-card";
            cardEl.innerText = "🂠";
            cardEl.style.setProperty("--tx", `${vec.x + (i - 2) * 14}px`);
            cardEl.style.setProperty("--ty", `${vec.y}px`);
            cardEl.style.animationDelay = `${i * 0.07}s`;
            animLayer.appendChild(cardEl);
            setTimeout(() => cardEl.remove(), 950);
        }
    } else {
        const dirs = ["north", "west", "east", "south"];
        dirs.forEach((d, dIdx) => {
            const vec = targetVectors[d];
            for (let c = 0; c < 2; c++) {
                const cardEl = document.createElement("div");
                cardEl.className = "flying-deal-card";
                cardEl.innerText = "👑";
                cardEl.style.setProperty("--tx", `${vec.x + (c === 0 ? -12 : 12)}px`);
                cardEl.style.setProperty("--ty", `${vec.y}px`);
                cardEl.style.animationDelay = `${(dIdx * 2 + c) * 0.055}s`;
                animLayer.appendChild(cardEl);
                setTimeout(() => cardEl.remove(), 980);
            }
        });
    }
}

window.performOverhandShuffle = async function() {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "shuffling") return;
    const mySeat = getLocalSeatIndex();
    if (activeRoomData.dealerSeat !== mySeat && !isRoomCoordinator()) return;

    let rawDeck = normalizeArray(activeRoomData.deck);
    let deck = rawDeck.length === 52 ? rawDeck : createOrdered52CardDeck();
    for (let p = 0; p < 2; p++) {
        const takeCount = 12 + Math.floor(Math.random() * 14);
        const startPos = Math.max(8, deck.length - takeCount - Math.floor(Math.random() * 8));
        const chunk = deck.splice(startPos, takeCount);
        deck = [...chunk, ...deck];
    }

    const newCount = (Number(activeRoomData.overhandShuffleCount) || 0) + 1;
    const dealerName = activeRoomData.seats?.[activeRoomData.dealerSeat]?.name || "Dealer";

    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
        deck: deck,
        overhandShuffleCount: newCount,
        lastShuffleAction: `🔄 ${dealerName} performed Overhand Cut Shuffle #${newCount} (bottom/middle packet cut to top).`,
        lastShuffleEvent: {
            id: Date.now() + Math.floor(Math.random() * 999),
            type: "overhand",
            dealerName: dealerName,
            label: `🔄 ${dealerName} is performing Overhand Cut Shuffle #${newCount}!`
        },
        updatedAt: Date.now()
    });
};

window.performHinduBoxShuffle = async function() {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "shuffling") return;
    const mySeat = getLocalSeatIndex();
    if (activeRoomData.dealerSeat !== mySeat && !isRoomCoordinator()) return;

    let rawDeck = normalizeArray(activeRoomData.deck);
    let deck = rawDeck.length === 52 ? rawDeck : createOrdered52CardDeck();

    const cut1 = 14 + Math.floor(Math.random() * 8);
    const cut2 = cut1 + 14 + Math.floor(Math.random() * 8);
    const topPacket = deck.slice(0, cut1);
    const midPacket = deck.slice(cut1, cut2);
    const botPacket = deck.slice(cut2);
    deck = [...midPacket, ...botPacket, ...topPacket];

    const newBoxCount = (Number(activeRoomData.hinduBoxShuffleCount) || 0) + 1;
    const dealerName = activeRoomData.seats?.[activeRoomData.dealerSeat]?.name || "Dealer";

    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
        deck: deck,
        hinduBoxShuffleCount: newBoxCount,
        lastShuffleAction: `🔀 ${dealerName} performed Hindu 3-Packet Box Cut #${newBoxCount}!`,
        lastShuffleEvent: {
            id: Date.now() + Math.floor(Math.random() * 999),
            type: "box",
            dealerName: dealerName,
            label: `🔀 ${dealerName} is performing Hindu 3-Packet Cut #${newBoxCount}!`
        },
        updatedAt: Date.now()
    });
};

window.performSpecialRiffleShuffle = async function() {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "shuffling") return;
    if (activeRoomData.specialRiffleUsed) {
        alert("⚠️ Special Riffle Interleave Shuffle can only be used ONCE per deal!");
        return;
    }

    let rawDeck = normalizeArray(activeRoomData.deck);
    let deck = rawDeck.length === 52 ? rawDeck : createOrdered52CardDeck();
    const half = Math.floor(deck.length / 2);
    const partA = deck.slice(0, half);
    const partB = deck.slice(half);
    const interleaved = [];
    const maxLen = Math.max(partA.length, partB.length);
    for (let i = 0; i < maxLen; i++) {
        if (i < partA.length) interleaved.push(partA[i]);
        if (i < partB.length) interleaved.push(partB[i]);
    }

    const dealerName = activeRoomData.seats?.[activeRoomData.dealerSeat]?.name || "Dealer";
    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
        deck: interleaved,
        specialRiffleUsed: true,
        lastShuffleAction: `✨ ${dealerName} used Special 26/26 Riffle Interleave Shuffle (1-on-1 Dovetail)!`,
        lastShuffleEvent: {
            id: Date.now() + Math.floor(Math.random() * 999),
            type: "riffle",
            dealerName: dealerName,
            label: `✨ ${dealerName} executed the 26/26 Special Riffle Interleave Shuffle!`
        },
        updatedAt: Date.now()
    });
};

// ==============================================================
// 🎴 5 - 4 - 4 DEALING & "KHOL DO" TRUMP SELECTION
// ==============================================================
window.dealerDealFirstFiveCards = async function() {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "shuffling") return;
    let rawDeck = normalizeArray(activeRoomData.deck);
    let deck = rawDeck.length === 52 ? rawDeck : createOrdered52CardDeck();

    const trumpSeat = Number(activeRoomData.trumpSelectorSeat) || 0;
    const first5 = deck.slice(0, 5);
    const hands = { "0": [], "1": [], "2": [], "3": [] };
    hands[String(trumpSeat)] = first5;

    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
        status: "trump_select",
        hands: hands,
        trumpSuit: "",
        kholDoActive: false,
        kholDoCards: [],
        kholDoTiedSuits: [],
        kholDoMessage: "",
        lastDealEvent: {
            id: Date.now() + Math.floor(Math.random() * 999),
            type: "first5",
            dealerSeat: Number(activeRoomData.dealerSeat) || 0,
            trumpSeat: trumpSeat
        },
        updatedAt: Date.now()
    });
};

function dealRemaining544CardsAndStartPlay(deck, trumpSeat) {
    const s1 = Number(trumpSeat) || 0;
    const s2 = (s1 + 1) % 4;
    const s3 = (s1 + 2) % 4;
    const s4 = (s1 + 3) % 4;

    const hands = { "0": [], "1": [], "2": [], "3": [] };
    hands[String(s1)].push(...deck.slice(0, 5));
    hands[String(s2)].push(...deck.slice(5, 10));
    hands[String(s3)].push(...deck.slice(10, 15));
    hands[String(s4)].push(...deck.slice(15, 20));

    hands[String(s1)].push(...deck.slice(20, 24));
    hands[String(s2)].push(...deck.slice(24, 28));
    hands[String(s3)].push(...deck.slice(28, 32));
    hands[String(s4)].push(...deck.slice(32, 36));

    hands[String(s1)].push(...deck.slice(36, 40));
    hands[String(s2)].push(...deck.slice(40, 44));
    hands[String(s3)].push(...deck.slice(44, 48));
    hands[String(s4)].push(...deck.slice(48, 52));

    return hands;
}

window.chooseTrumpSuit = async function(suitInput) {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "trump_select") return;

    const symbolMap = { "♠": "S", "♥": "H", "♣": "C", "♦": "D", "S": "S", "H": "H", "C": "C", "D": "D" };
    const suit = symbolMap[suitInput] || suitInput;
    if (!["S", "H", "C", "D"].includes(suit)) return;

    const tiedSuits = normalizeArray(activeRoomData.kholDoTiedSuits);
    if (tiedSuits.length > 0 && !tiedSuits.includes(suit)) {
        alert(`⚠️ In a 2–2 Khol Do tie, you can only select between the tied suits (${tiedSuits.map(s => SUIT_META[s].symbol + " " + SUIT_META[s].name).join(" or ")})!`);
        return;
    }

    let rawDeck = normalizeArray(activeRoomData.deck);
    const deck = rawDeck.length === 52 ? rawDeck : createOrdered52CardDeck();
    const trumpSeat = Number(activeRoomData.trumpSelectorSeat) || 0;
    const fullHands = dealRemaining544CardsAndStartPlay(deck, trumpSeat);
    const selectorName = activeRoomData.seats?.[trumpSeat]?.name || `Seat ${trumpSeat + 1}`;
    const suitInfo = SUIT_META[suit];
    botSignaledShortSuitsCache = {};

    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
        status: "playing",
        trumpSuit: suit,
        hands: fullHands,
        turnSeat: trumpSeat,
        leadSuit: "",
        currentTrick: [],
        completedTricks: [],
        handNumber: 1,
        resolvingHandNumber: 0,
        scores: { A: 0, B: 0 },
        streakTeam: "",
        streakCount: 0,
        kotAchievedInGame: { A: false, B: false },
        lastRoundSummary: null,
        lastDealEvent: {
            id: Date.now() + Math.floor(Math.random() * 999),
            type: "full544",
            dealerSeat: Number(activeRoomData.dealerSeat) || 0,
            trumpSeat: trumpSeat
        },
        kholDoMessage: activeRoomData.kholDoActive
            ? `${activeRoomData.kholDoMessage} → ${selectorName} selected ${suitInfo.symbol} ${suitInfo.name} as Trump!`
            : `${selectorName} selected ${suitInfo.symbol} ${suitInfo.name} as Trump!`,
        updatedAt: Date.now()
    });
};

window.triggerKholDo = async function() {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "trump_select") return;
    if (activeRoomData.kholDoActive) return;

    let rawDeck = normalizeArray(activeRoomData.deck);
    const deck = rawDeck.length === 52 ? rawDeck : createOrdered52CardDeck();
    const trumpSeat = Number(activeRoomData.trumpSelectorSeat) || 0;
    const next4Cards = deck.slice(20, 24);

    const counts = { S: 0, H: 0, C: 0, D: 0 };
    next4Cards.forEach(c => {
        const parsed = parseCardCode(c);
        counts[parsed.suit] = (counts[parsed.suit] || 0) + 1;
    });

    let maxCount = 0;
    Object.values(counts).forEach(v => { if (v > maxCount) maxCount = v; });
    const topSuits = Object.keys(counts).filter(s => counts[s] === maxCount);

    const selectorName = activeRoomData.seats?.[trumpSeat]?.name || "Trump Selector";
    playLocalSound("flip");

    if (topSuits.length === 1) {
        const autoSuit = topSuits[0];
        const suitInfo = SUIT_META[autoSuit];
        const fullHands = dealRemaining544CardsAndStartPlay(deck, trumpSeat);
        const msg = `🔓 KHOL DO! ${selectorName} opened next 4 cards — ${suitInfo.symbol} ${suitInfo.name} has majority (${maxCount} cards) and is automatically Trump!`;
        botSignaledShortSuitsCache = {};

        await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
            status: "playing",
            trumpSuit: autoSuit,
            kholDoActive: true,
            kholDoCards: next4Cards,
            kholDoTiedSuits: [],
            kholDoMessage: msg,
            hands: fullHands,
            turnSeat: trumpSeat,
            leadSuit: "",
            currentTrick: [],
            completedTricks: [],
            handNumber: 1,
            resolvingHandNumber: 0,
            scores: { A: 0, B: 0 },
            streakTeam: "",
            streakCount: 0,
            kotAchievedInGame: { A: false, B: false },
            lastRoundSummary: null,
            lastDealEvent: {
                id: Date.now() + Math.floor(Math.random() * 999),
                type: "full544",
                dealerSeat: Number(activeRoomData.dealerSeat) || 0,
                trumpSeat: trumpSeat
            },
            updatedAt: Date.now()
        });
    } else if (topSuits.length === 2 && maxCount === 2) {
        const msg = `🔓 KHOL DO 2–2 TIE! (${topSuits.map(s => `2 ${SUIT_META[s].symbol} ${SUIT_META[s].name}`).join(" & ")}) — ${selectorName} must choose between these 2 suits only!`;
        await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
            kholDoActive: true,
            kholDoCards: next4Cards,
            kholDoTiedSuits: topSuits,
            kholDoMessage: msg,
            updatedAt: Date.now()
        });
    } else {
        const msg = `🔓 KHOL DO 1–1–1–1 TIE! All 4 suits appeared — ${selectorName} can choose any suit as Trump!`;
        await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
            kholDoActive: true,
            kholDoCards: next4Cards,
            kholDoTiedSuits: ["S", "H", "C", "D"],
            kholDoMessage: msg,
            updatedAt: Date.now()
        });
    }
};

// ==============================================================
// ⚔️ TRICK PLAY ENGINE & TACTICAL BOT CHAT HINT EMISSION
// ==============================================================
function evaluateTrickWinner(trickCards, leadSuit, trumpSuit) {
    let winningEntry = trickCards[0];
    let winningParsed = parseCardCode(winningEntry.card);

    for (let i = 1; i < trickCards.length; i++) {
        const entry = trickCards[i];
        const parsed = parseCardCode(entry.card);

        const currentIsTrump = winningParsed.suit === trumpSuit;
        const challengerIsTrump = parsed.suit === trumpSuit;

        if (challengerIsTrump && !currentIsTrump) {
            winningEntry = entry;
            winningParsed = parsed;
        } else if (challengerIsTrump && currentIsTrump) {
            if (parsed.value > winningParsed.value) {
                winningEntry = entry;
                winningParsed = parsed;
            }
        } else if (!challengerIsTrump && !currentIsTrump) {
            if (parsed.suit === leadSuit && winningParsed.suit === leadSuit && parsed.value > winningParsed.value) {
                winningEntry = entry;
                winningParsed = parsed;
            }
        }
    }
    return Number(winningEntry.seat);
}

window.handleHandCardTap = function(cardCode) {
    unlockAudioEngine();
    if (!activeRoomData || activeRoomData.status !== "playing") return;
    if (selectedHandCardCode === cardCode) {
        selectedHandCardCode = "";
        window.playHandCard(cardCode);
    } else {
        selectedHandCardCode = cardCode;
        playLocalSound("flip");
        renderLocalPlayerHand(activeRoomData, getLocalSeatIndex());
    }
};

window.confirmThrowSelectedCard = function() {
    if (!selectedHandCardCode) return;
    const code = selectedHandCardCode;
    selectedHandCardCode = "";
    window.playHandCard(code);
};

window.cancelSelectedCardInHand = function() {
    selectedHandCardCode = "";
    if (activeRoomData) {
        renderLocalPlayerHand(activeRoomData, getLocalSeatIndex());
    }
};

// Helper to append a preset chat message from a Pro/Legend Bot without adding new presets
function buildBotPresetChatEntry(r, botSeat, presetText, suitContext = "", signalType = "") {
    if (!PRESET_CHAT_MESSAGES.includes(presetText)) return null;
    const botInfo = r.seats?.[botSeat];
    if (!botInfo) return null;
    return {
        id: Date.now() + Math.floor(Math.random() * 9999),
        seat: botSeat,
        senderId: botInfo.id,
        senderName: botInfo.name || `Seat ${botSeat + 1}`,
        team: (botSeat % 2 === 0) ? "A" : "B",
        text: presetText,
        suitContext: suitContext,
        signalType: signalType,
        handNumber: Number(r.handNumber) || 1,
        timestamp: Date.now()
    };
}

window.playHandCard = async function(cardCode, seatOverride = null) {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "playing") return;

    const actingSeat = seatOverride !== null ? Number(seatOverride) : getLocalSeatIndex();
    if (Number(activeRoomData.turnSeat) !== actingSeat) return;

    const currentTrick = normalizeArray(activeRoomData.currentTrick);
    if (currentTrick.length >= 4) return;
    if (currentTrick.some(t => Number(t.seat) === actingSeat)) return;

    const myHand = normalizeArray(activeRoomData.hands?.[actingSeat]);
    const cardIdx = myHand.indexOf(cardCode);
    if (cardIdx === -1) return;

    const playedParsed = parseCardCode(cardCode);
    let leadSuit = activeRoomData.leadSuit || "";

    if (currentTrick.length === 0 || !leadSuit) {
        leadSuit = playedParsed.suit;
    } else {
        const hasLeadSuit = myHand.some(c => parseCardCode(c).suit === leadSuit);
        if (hasLeadSuit && playedParsed.suit !== leadSuit) {
            if (seatOverride === null) {
                alert(`⚠️ You must follow the led suit (${SUIT_META[leadSuit].symbol} ${SUIT_META[leadSuit].name}) because you have it in your hand!`);
            }
            return;
        }
    }

    myHand.splice(cardIdx, 1);
    if (seatOverride === null) selectedHandCardCode = "";

    currentTrick.push({
        seat: actingSeat,
        card: cardCode,
        playerName: activeRoomData.seats?.[actingSeat]?.name || `Seat ${actingSeat + 1}`
    });

    // 🧠 PRO & LEGEND BOT CHAT SIGNALING (Strict 14 Presets Only)
    const msgs = normalizeArray(activeRoomData.chatMessages);
    const roomDiff = activeRoomData.botDifficulty || selectedBotDifficulty || "pro";
    const isAdvancedBots = (roomDiff === "pro" || roomDiff === "legend");

    if (isAdvancedBots) {
        const partnerSeat = (actingSeat + 2) % 4;
        const partnerInfo = activeRoomData.seats?.[partnerSeat];
        const actingInfo = activeRoomData.seats?.[actingSeat];

        // 1. If a player (human or bot) plays Ace (A) of leadSuit, and their Pro/Legend bot partner holds King (K) of leadSuit -> partner says "badhiya hai"!
        if (playedParsed.rank === "A" && playedParsed.suit === leadSuit && partnerInfo && partnerInfo.isBot) {
            const partnerHand = normalizeArray(activeRoomData.hands?.[partnerSeat]);
            const kingCode = `K_${leadSuit}`;
            if (partnerHand.includes(kingCode)) {
                const sigKey = `king_${leadSuit}_${partnerSeat}`;
                if (!botSignaledShortSuitsCache[sigKey]) {
                    botSignaledShortSuitsCache[sigKey] = true;
                    const entry = buildBotPresetChatEntry(activeRoomData, partnerSeat, "badhiya hai", leadSuit, "king_signal");
                    if (entry) msgs.push(entry);
                }
            }
        }

        // 2. If a Pro/Legend bot plays on a non-trump led suit and now has <= 1 card left of that suit -> bot says "aram se chalna ab" or "dhyan se thoda"
        if (actingInfo && actingInfo.isBot && leadSuit !== activeRoomData.trumpSuit) {
            const remainingInLeadSuit = myHand.filter(c => parseCardCode(c).suit === leadSuit).length;
            const shortKey = `short_${actingSeat}_${leadSuit}`;
            if (playedParsed.suit === leadSuit && remainingInLeadSuit === 1 && !botSignaledShortSuitsCache[shortKey]) {
                botSignaledShortSuitsCache[shortKey] = true;
                const hintPhrase = (actingSeat % 2 === 0) ? "aram se chalna ab" : "dhyan se thoda";
                const entry = buildBotPresetChatEntry(activeRoomData, actingSeat, hintPhrase, leadSuit, "short_suit");
                if (entry) msgs.push(entry);
            } else if (playedParsed.suit === activeRoomData.trumpSuit && leadSuit !== activeRoomData.trumpSuit) {
                const cutKey = `cut_${actingSeat}_${leadSuit}`;
                if (!botSignaledShortSuitsCache[cutKey]) {
                    botSignaledShortSuitsCache[cutKey] = true;
                    const entry = buildBotPresetChatEntry(activeRoomData, actingSeat, "bandh", leadSuit, "void_cut");
                    if (entry) msgs.push(entry);
                }
            }
        }
    }

    while (msgs.length > 35) msgs.shift();
    playLocalSound("cardslap");

    if (currentTrick.length < 4) {
        const nextSeat = (actingSeat + 1) % 4;
        await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
            [`hands/${actingSeat}`]: myHand,
            leadSuit: leadSuit,
            currentTrick: currentTrick,
            chatMessages: msgs,
            turnSeat: nextSeat,
            updatedAt: Date.now()
        });
    } else {
        await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
            [`hands/${actingSeat}`]: myHand,
            leadSuit: leadSuit,
            currentTrick: currentTrick,
            chatMessages: msgs,
            turnSeat: -1,
            trickCompletedAt: Date.now(),
            updatedAt: Date.now()
        });

        clearTimeout(trickClearTimeout);
        trickClearTimeout = setTimeout(() => {
            resolveCompletedTrick();
        }, 1150);
    }
};

window.forceResolveStuckTrick = function() {
    unlockAudioEngine();
    resolveCompletedTrick(true);
};

async function resolveCompletedTrick(forceManual = false) {
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "playing") return;
    if (isResolvingTrickLocally && !forceManual) return;

    const trickCards = normalizeArray(activeRoomData.currentTrick);
    if (trickCards.length < 4) return;

    const completedTricks = normalizeArray(activeRoomData.completedTricks);
    const handNumber = Number(activeRoomData.handNumber) || (completedTricks.length + 1);

    if (completedTricks.some(t => Number(t.handNumber) === handNumber)) return;
    if (!forceManual && Number(activeRoomData.resolvingHandNumber) === handNumber) return;

    isResolvingTrickLocally = true;
    try {
        await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
            resolvingHandNumber: handNumber
        });

        const leadSuit = activeRoomData.leadSuit || parseCardCode(trickCards[0].card).suit;
        const trumpSuit = activeRoomData.trumpSuit || "S";
        const winnerSeat = evaluateTrickWinner(trickCards, leadSuit, trumpSuit);
        const winningTeam = (winnerSeat % 2 === 0) ? "A" : "B";

        completedTricks.push({
            handNumber: handNumber,
            leadSuit: leadSuit,
            winnerSeat: winnerSeat,
            winningTeam: winningTeam,
            cards: trickCards
        });

        const scores = {
            A: completedTricks.filter(t => t.winningTeam === "A").length,
            B: completedTricks.filter(t => t.winningTeam === "B").length
        };

        const prevStreakTeam = activeRoomData.streakTeam || "";
        const prevStreakCount = Number(activeRoomData.streakCount) || 0;
        let streakTeam = prevStreakTeam;
        let streakCount = prevStreakCount;
        if (streakTeam === winningTeam) {
            streakCount += 1;
        } else {
            streakTeam = winningTeam;
            streakCount = 1;
        }

        const kotAchievedInGame = {
            A: Boolean(activeRoomData.kotAchievedInGame?.A),
            B: Boolean(activeRoomData.kotAchievedInGame?.B)
        };
        if (streakCount >= 7) {
            kotAchievedInGame[winningTeam] = true;
        }

        // Pro/Legend Bot KOT Streak Chat Reactions (using only existing 14 presets)
        const msgs = normalizeArray(activeRoomData.chatMessages);
        const roomDiff = activeRoomData.botDifficulty || selectedBotDifficulty || "pro";
        if (roomDiff === "pro" || roomDiff === "legend") {
            const winSeatInfo = activeRoomData.seats?.[winnerSeat];
            if (streakCount === 6 && winSeatInfo && winSeatInfo.isBot) {
                const entry = buildBotPresetChatEntry(activeRoomData, winnerSeat, "kot hai tumpe", "", "kot_threat");
                if (entry) msgs.push(entry);
            } else if (prevStreakCount >= 5 && prevStreakTeam && prevStreakTeam !== winningTeam && winSeatInfo && winSeatInfo.isBot) {
                const entry = buildBotPresetChatEntry(activeRoomData, winnerSeat, "kot nahi chad rahi", "", "kot_broken");
                if (entry) msgs.push(entry);
            }
        }
        while (msgs.length > 35) msgs.shift();

        if (completedTricks.length < 13) {
            await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
                completedTricks: completedTricks,
                currentTrick: [],
                leadSuit: "",
                turnSeat: winnerSeat,
                handNumber: completedTricks.length + 1,
                resolvingHandNumber: 0,
                scores: scores,
                streakTeam: streakTeam,
                streakCount: streakCount,
                kotAchievedInGame: kotAchievedInGame,
                chatMessages: msgs,
                updatedAt: Date.now()
            });
        } else {
            await finalizeOnlineTrumpGame(completedTricks, scores, kotAchievedInGame, false, null);
        }
    } catch (err) {
        console.warn("Trick resolution recovered:", err);
    } finally {
        isResolvingTrickLocally = false;
    }
}

function applyKotShameMarkUpdate(scoringTeam, teamAObj, teamBObj) {
    let kotOnA = Number(teamAObj.kotMarksOnThem) || 0;
    let kotOnB = Number(teamBObj.kotMarksOnThem) || 0;
    let kotEventMsg = "";
    let wasRemoved = false;

    if (scoringTeam === "A") {
        if (kotOnA > 0) {
            kotOnA -= 1;
            wasRemoved = true;
            kotEventMsg = `🔥 ${teamAObj.name} scored a KOT and REMOVED their existing KOT shame mark!`;
        } else {
            kotOnB += 1;
            kotEventMsg = `🚨 KOT SHAME! ${teamAObj.name} inflicted a KOT mark on ${teamBObj.name}!`;
        }
    } else if (scoringTeam === "B") {
        if (kotOnB > 0) {
            kotOnB -= 1;
            wasRemoved = true;
            kotEventMsg = `🔥 ${teamBObj.name} scored a KOT and REMOVED their existing KOT shame mark!`;
        } else {
            kotOnA += 1;
            kotEventMsg = `🚨 KOT SHAME! ${teamBObj.name} inflicted a KOT mark on ${teamAObj.name}!`;
        }
    }

    return { kotOnA, kotOnB, kotEventMsg, wasRemoved };
}

async function updateCareerStatsAfterOnlineGame(r, finalScores, winningTeam, kotAchievedInGame, kotWasRemoved) {
    const seats = r.seats || {};
    const trumpSeat = Number(r.trumpSelectorSeat);

    for (let s = 0; s < 4; s++) {
        const seatPlayer = seats[s];
        if (!seatPlayer || !seatPlayer.id || seatPlayer.isBot) continue;

        const pTeam = (s % 2 === 0) ? "A" : "B";
        const oppTeam = pTeam === "A" ? "B" : "A";
        const wonMatch = pTeam === winningTeam;
        const teamHands = pTeam === "A" ? (Number(finalScores.A) || 0) : (Number(finalScores.B) || 0);
        const gaveKot = Boolean(kotAchievedInGame[pTeam]);
        const sufferedKot = Boolean(kotAchievedInGame[oppTeam]);
        const choseTrump = s === trumpSeat;

        const existing = allOnlinePlayersRegistry[seatPlayer.id] || (seatPlayer.id === onlinePlayer.id ? onlinePlayer : {});
        const updatedProfile = {
            id: seatPlayer.id,
            name: seatPlayer.name || existing.name || "Player",
            avatar: seatPlayer.avatar || existing.avatar || "👑",
            soundKey: seatPlayer.soundKey || existing.soundKey || "royal",
            customSound: seatPlayer.customSound || existing.customSound || "",
            gamesPlayed: (Number(existing.gamesPlayed) || 0) + 1,
            gamesWon: (Number(existing.gamesWon) || 0) + (wonMatch ? 1 : 0),
            handsWon: (Number(existing.handsWon) || 0) + teamHands,
            kotsGiven: (Number(existing.kotsGiven) || 0) + (gaveKot ? 1 : 0),
            kotsRemoved: (Number(existing.kotsRemoved) || 0) + (gaveKot && kotWasRemoved ? 1 : 0),
            kotsReceived: (Number(existing.kotsReceived) || 0) + (sufferedKot ? 1 : 0),
            trumpChosenCount: (Number(existing.trumpChosenCount) || 0) + (choseTrump ? 1 : 0),
            trumpChosenAndWon: (Number(existing.trumpChosenAndWon) || 0) + (choseTrump && wonMatch ? 1 : 0),
            kholDoCount: (Number(existing.kholDoCount) || 0) + (choseTrump && r.kholDoActive ? 1 : 0),
            updatedAt: Date.now()
        };

        await set(ref(db, `cpl_online_arena/players/${seatPlayer.id}`), updatedProfile);

        if (seatPlayer.id === onlinePlayer.id) {
            onlinePlayer = { ...onlinePlayer, ...updatedProfile };
            try { localStorage.setItem("cpl_online_player_v1", JSON.stringify(onlinePlayer)); } catch (e) {}
            syncPlayerIdentityBar();
        }
    }
}

async function finalizeOnlineTrumpGame(completedTricks, finalScores, kotAchievedInGame, isSurrender = false, surrenderingTeam = null) {
    if (!activeRoomCode || !activeRoomData) return;

    const r = activeRoomData;
    const winningTeam = finalScores.A >= 7 ? "A" : "B";
    const losingTeam = winningTeam === "A" ? "B" : "A";

    const teamA = { ...(r.teamA || { name: "Team A", gamesWon: 0, kotMarksOnThem: 0 }) };
    const teamB = { ...(r.teamB || { name: "Team B", gamesWon: 0, kotMarksOnThem: 0 }) };

    if (winningTeam === "A") teamA.gamesWon = (Number(teamA.gamesWon) || 0) + 1;
    else teamB.gamesWon = (Number(teamB.gamesWon) || 0) + 1;

    let kotHeadline = "";
    let kotWasRemoved = false;
    if (kotAchievedInGame.A) {
        const res = applyKotShameMarkUpdate("A", teamA, teamB);
        teamA.kotMarksOnThem = res.kotOnA;
        teamB.kotMarksOnThem = res.kotOnB;
        kotHeadline = res.kotEventMsg;
        kotWasRemoved = res.wasRemoved;
    } else if (kotAchievedInGame.B) {
        const res = applyKotShameMarkUpdate("B", teamA, teamB);
        teamA.kotMarksOnThem = res.kotOnA;
        teamB.kotMarksOnThem = res.kotOnB;
        kotHeadline = res.kotEventMsg;
        kotWasRemoved = res.wasRemoved;
    }

    const teamACards = [];
    const teamBCards = [];
    normalizeArray(completedTricks).forEach(tr => {
        const codes = normalizeArray(tr.cards).map(c => c.card);
        if (tr.winningTeam === "A") teamACards.push(...codes);
        else teamBCards.push(...codes);
    });

    const unplayedCards = [];
    if (r.hands) {
        [0, 1, 2, 3].forEach(s => {
            const hArr = normalizeArray(r.hands[s]);
            unplayedCards.push(...hArr);
        });
    }

    let collectedDeck = [...teamACards, ...teamBCards, ...unplayedCards];
    if (collectedDeck.length !== 52) {
        const fullRef = createOrdered52CardDeck();
        const missing = fullRef.filter(c => !collectedDeck.includes(c));
        collectedDeck = [...new Set([...collectedDeck, ...missing])].slice(0, 52);
    }

    const prevDealer = Number(r.dealerSeat) || 0;
    const prevTrumpSelector = Number(r.trumpSelectorSeat) || ((prevDealer + 1) % 4);
    const trumpPickingTeam = (prevTrumpSelector % 2 === 0) ? "A" : "B";

    let nextDealerSeat = prevDealer;
    let nextTrumpSelectorSeat = prevTrumpSelector;
    let rotationExplanation = "";

    if (winningTeam === trumpPickingTeam) {
        nextDealerSeat = prevDealer;
        nextTrumpSelectorSeat = prevTrumpSelector;
        rotationExplanation = `Trump-selecting team (${winningTeam === "A" ? teamA.name : teamB.name}) WON! Same Dealer (${r.seats?.[nextDealerSeat]?.name || "Dealer"}) & same Trump Selector (${r.seats?.[nextTrumpSelectorSeat]?.name || "Selector"}) continue for the next game.`;
    } else {
        nextDealerSeat = prevTrumpSelector;
        nextTrumpSelectorSeat = (prevTrumpSelector + 1) % 4;
        rotationExplanation = `Trump-selecting team (${trumpPickingTeam === "A" ? teamA.name : teamB.name}) LOST! ${r.seats?.[nextDealerSeat]?.name || "Previous Trump Selector"} is now the Dealer, and ${r.seats?.[nextTrumpSelectorSeat]?.name || "Next Clockwise"} will choose Trump!`;
    }

    const winnerTeamName = winningTeam === "A" ? teamA.name : teamB.name;
    const loserTeamName = losingTeam === "A" ? teamA.name : teamB.name;

    const summary = {
        roundKey: `${r.code}_G${r.gameNumber || 1}`,
        winningTeam,
        winnerTeamName,
        loserTeamName,
        scores: finalScores,
        isKot: Boolean(kotAchievedInGame.A || kotAchievedInGame.B),
        isSurrender,
        surrenderingTeam,
        kotHeadline,
        nextDealerSeat,
        nextTrumpSelectorSeat,
        rotationExplanation
    };

    const rKey = summary.roundKey;
    if (lastRecordedStatsRoundKey !== rKey) {
        lastRecordedStatsRoundKey = rKey;
        await updateCareerStatsAfterOnlineGame(r, finalScores, winningTeam, kotAchievedInGame, kotWasRemoved);
    }

    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
        status: "round_end",
        teamA: teamA,
        teamB: teamB,
        deck: collectedDeck,
        completedTricks: completedTricks,
        currentTrick: [],
        resolvingHandNumber: 0,
        scores: finalScores,
        kotAchievedInGame: kotAchievedInGame,
        lastRoundSummary: summary,
        updatedAt: Date.now()
    });
}

// ==============================================================
// 🏳️ EARLY SURRENDER ("PATTE RAKH DETE HAI" -> 7-6 WITH KOT)
// ==============================================================
window.surrenderOnlineGameWithKot = async function() {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "playing") return;

    const mySeat = getLocalSeatIndex();
    const myTeam = (mySeat % 2 === 0) ? "A" : "B";
    const otherTeam = myTeam === "A" ? "B" : "A";
    const myTeamName = myTeam === "A" ? (activeRoomData.teamA?.name || "Team A") : (activeRoomData.teamB?.name || "Team B");
    const otherTeamName = otherTeam === "A" ? (activeRoomData.teamA?.name || "Team A") : (activeRoomData.teamB?.name || "Team B");

    if (!confirm(`🏳️ "Patte Rakh Dete Hai"\nAre you sure ${myTeamName} wants to surrender the cards?\n${otherTeamName} will win this game 7–6 WITH a KOT mark on ${myTeamName}!`)) {
        return;
    }

    await window.sendOnlineChatPreset("patte rakh dete hai");

    const finalScores = myTeam === "A" ? { A: 6, B: 7 } : { A: 7, B: 6 };
    const kotAchieved = myTeam === "A" ? { A: false, B: true } : { A: true, B: false };
    const completedTricks = normalizeArray(activeRoomData.completedTricks);

    playLocalSound("kot");
    await finalizeOnlineTrumpGame(completedTricks, finalScores, kotAchieved, true, myTeam);
};

window.startNextOnlineTrumpGame = async function() {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData || activeRoomData.status !== "round_end") return;

    const summary = activeRoomData.lastRoundSummary || {};
    const nextDealer = summary.nextDealerSeat !== undefined ? summary.nextDealerSeat : (activeRoomData.dealerSeat || 0);
    const nextSelector = summary.nextTrumpSelectorSeat !== undefined ? summary.nextTrumpSelectorSeat : ((nextDealer + 1) % 4);
    botSignaledShortSuitsCache = {};

    playLocalSound("shuffle");
    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
        status: "shuffling",
        gameNumber: (Number(activeRoomData.gameNumber) || 1) + 1,
        dealerSeat: nextDealer,
        trumpSelectorSeat: nextSelector,
        specialRiffleUsed: false,
        overhandShuffleCount: 0,
        hinduBoxShuffleCount: 0,
        lastShuffleAction: `Cards collected in played trick order from Game #${activeRoomData.gameNumber || 1}. Ready for Dealer shuffle!`,
        lastShuffleEvent: null,
        lastDealEvent: null,
        trumpSuit: "",
        kholDoActive: false,
        kholDoCards: [],
        kholDoTiedSuits: [],
        kholDoMessage: "",
        hands: { "0": [], "1": [], "2": [], "3": [] },
        turnSeat: -1,
        leadSuit: "",
        currentTrick: [],
        completedTricks: [],
        handNumber: 1,
        resolvingHandNumber: 0,
        scores: { A: 0, B: 0 },
        streakTeam: "",
        streakCount: 0,
        kotAchievedInGame: { A: false, B: false },
        lastRoundSummary: null,
        updatedAt: Date.now()
    });
};

// ==============================================================
// 💬 PSYCHOLOGICAL TEAM CHAT (14 PRESETS + TEAM HIGHLIGHT + HINTS)
// ==============================================================
function renderChatPresetsBar() {
    const bar = document.getElementById("chat-preset-buttons");
    if (!bar) return;
    bar.innerHTML = PRESET_CHAT_MESSAGES.map(msg => {
        const escaped = msg.replace(/'/g, "\\'");
        return `<button class="chat-preset-btn" onclick="sendOnlineChatPreset('${escaped}')">${msg}</button>`;
    }).join("");
}

window.sendOnlineChatPreset = async function(messageText) {
    unlockAudioEngine();
    if (!activeRoomCode || !activeRoomData) return;

    const mySeat = getLocalSeatIndex();
    if (activeRoomData.status === "trump_select" && Number(activeRoomData.trumpSelectorSeat) === mySeat) {
        alert("🔇 Your chat is locked while you are choosing Trump! You must choose Trump alone.");
        return;
    }
    if (activeRoomData.status === "j_dealoff" || activeRoomData.status === "shuffling") {
        alert("🔇 Chat opens after the cards are dealt!");
        return;
    }

    const myTeam = (mySeat % 2 === 0) ? "A" : "B";
    const msgs = normalizeArray(activeRoomData.chatMessages);

    // Capture current trick / suit context so Pro/Legend Bot teammates can decode your hint!
    const currentTrick = normalizeArray(activeRoomData.currentTrick);
    const completedTricks = normalizeArray(activeRoomData.completedTricks);
    let activeSuitContext = activeRoomData.leadSuit || "";
    let signalType = "";

    if (messageText === "badhiya hai") {
        // Check if teammate just played an Ace in currentTrick or the immediately preceding trick
        const partnerSeat = (mySeat + 2) % 4;
        const partnerAceInCurrent = currentTrick.find(t => Number(t.seat) === partnerSeat && parseCardCode(t.card).rank === "A");
        if (partnerAceInCurrent) {
            activeSuitContext = parseCardCode(partnerAceInCurrent.card).suit;
            signalType = "king_signal";
        } else if (completedTricks.length > 0) {
            const lastTr = completedTricks[completedTricks.length - 1];
            const partnerAceInLast = normalizeArray(lastTr.cards).find(t => Number(t.seat) === partnerSeat && parseCardCode(t.card).rank === "A");
            if (partnerAceInLast) {
                activeSuitContext = parseCardCode(partnerAceInLast.card).suit;
                signalType = "king_signal";
            }
        }
    } else if (messageText === "aram se chalna ab" || messageText === "dhyan se thoda" || messageText === "bandh") {
        if (!activeSuitContext && completedTricks.length > 0) {
            activeSuitContext = completedTricks[completedTricks.length - 1].leadSuit || "";
        }
        signalType = messageText === "bandh" ? "void_cut" : "short_suit";
    } else if (messageText === "ek bana le" || messageText === "bas ek chahiye bhai") {
        signalType = "urgent_win";
    }

    msgs.push({
        id: Date.now() + Math.floor(Math.random() * 999),
        seat: mySeat,
        senderId: onlinePlayer.id,
        senderName: onlinePlayer.name || `Player ${mySeat + 1}`,
        team: myTeam,
        text: messageText,
        suitContext: activeSuitContext,
        signalType: signalType,
        handNumber: Number(activeRoomData.handNumber) || 1,
        timestamp: Date.now()
    });

    while (msgs.length > 35) msgs.shift();
    playLocalSound("flip");
    await update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
        chatMessages: msgs,
        updatedAt: Date.now()
    });
};

// ==============================================================
// 🗂️ WON-HANDS INSPECTOR MODAL (VIEW TRICKS IN ORDER PLAYED)
// ==============================================================
window.openWonHandsModal = function(teamKey = "A") {
    unlockAudioEngine();
    activeWonHandsTab = teamKey === "B" ? "B" : "A";
    history.pushState({ modal: "won-hands" }, "");
    document.getElementById("won-hands-modal")?.classList.remove("hidden-view");
    window.switchWonHandsTab(activeWonHandsTab);
};

window.closeWonHandsModal = function() {
    document.getElementById("won-hands-modal")?.classList.add("hidden-view");
};

window.switchWonHandsTab = function(teamKey) {
    activeWonHandsTab = teamKey === "B" ? "B" : "A";
    const tabA = document.getElementById("wh-tab-A");
    const tabB = document.getElementById("wh-tab-B");
    if (tabA) tabA.classList.toggle("active", activeWonHandsTab === "A");
    if (tabB) tabB.classList.toggle("active", activeWonHandsTab === "B");

    const listEl = document.getElementById("won-hands-list");
    if (!listEl || !activeRoomData) return;

    const teamName = activeWonHandsTab === "A" ? (activeRoomData.teamA?.name || "Team A") : (activeRoomData.teamB?.name || "Team B");
    const tricks = normalizeArray(activeRoomData.completedTricks).filter(t => t && t.winningTeam === activeWonHandsTab);

    if (tricks.length === 0) {
        listEl.innerHTML = `<p style="color:var(--text-gray); text-align:center; padding:25px;">${teamName} has not won any hands in this game yet.</p>`;
        return;
    }

    listEl.innerHTML = tricks.map((tr, idx) => {
        const winnerName = activeRoomData.seats?.[tr.winnerSeat]?.name || `Seat ${tr.winnerSeat + 1}`;
        const cardsHtml = normalizeArray(tr.cards).map((cEntry, orderIdx) => {
            return `
                <div class="won-trick-card-item">
                    <div class="won-trick-order">#${orderIdx + 1} ${cEntry.playerName}</div>
                    ${renderPlayingCardHTML(cEntry.card, "pc-mini")}
                </div>
            `;
        }).join("");

        return `
            <div class="won-trick-row">
                <div>
                    <div style="color:var(--accent-bright); font-weight:800; font-size:0.9rem;">Won Hand #${idx + 1} (Game Hand ${tr.handNumber})</div>
                    <div style="color:var(--text-gray); font-size:0.78rem;">Won by <b>${winnerName}</b> • Led: ${SUIT_META[tr.leadSuit]?.symbol || ""}</div>
                </div>
                <div class="won-trick-cards">${cardsHtml}</div>
            </div>
        `;
    }).join("");
};

// ==============================================================
// 🧠 TACTICAL CARD-TRACKING & CHAT HINT INFERENCE ENGINE
// ==============================================================
function analyzeGameTacticalMemory(r) {
    const playedCards = new Set();
    const voidSuits = {
        0: { S: false, H: false, C: false, D: false },
        1: { S: false, H: false, C: false, D: false },
        2: { S: false, H: false, C: false, D: false },
        3: { S: false, H: false, C: false, D: false }
    };
    const kingHintBySuit = {}; // suit -> { holderSeat, senderName }
    const shortSuitBySeat = {
        0: { S: false, H: false, C: false, D: false },
        1: { S: false, H: false, C: false, D: false },
        2: { S: false, H: false, C: false, D: false },
        3: { S: false, H: false, C: false, D: false }
    };
    const urgentWinByTeam = { A: false, B: false };

    const completedTricks = normalizeArray(r.completedTricks);
    const currentTrick = normalizeArray(r.currentTrick);

    // 1. Scan completed tricks for played cards & void suits (player played off-suit on a led suit)
    completedTricks.forEach(tr => {
        const lSuit = tr.leadSuit;
        normalizeArray(tr.cards).forEach(entry => {
            playedCards.add(entry.card);
            const p = parseCardCode(entry.card);
            if (lSuit && p.suit !== lSuit && voidSuits[entry.seat]) {
                voidSuits[entry.seat][lSuit] = true;
            }
        });
    });

    // 2. Scan active trick on table
    const curLead = r.leadSuit || (currentTrick[0] ? parseCardCode(currentTrick[0].card).suit : "");
    currentTrick.forEach(entry => {
        playedCards.add(entry.card);
        const p = parseCardCode(entry.card);
        if (curLead && p.suit !== curLead && voidSuits[entry.seat]) {
            voidSuits[entry.seat][curLead] = true;
        }
    });

    // 3. Scan chat messages for CPL Tactical Hints
    const msgs = normalizeArray(r.chatMessages);
    msgs.forEach(m => {
        const seat = Number(m.seat);
        if (isNaN(seat) || seat < 0 || seat > 3) return;
        const suit = m.suitContext || "";

        if (m.text === "badhiya hai" && suit && ["S", "H", "C", "D"].includes(suit)) {
            if (!playedCards.has(`K_${suit}`)) {
                kingHintBySuit[suit] = {
                    holderSeat: seat,
                    senderName: m.senderName || `Seat ${seat + 1}`
                };
            }
        } else if ((m.text === "aram se chalna ab" || m.text === "dhyan se thoda") && suit && ["S", "H", "C", "D"].includes(suit)) {
            shortSuitBySeat[seat][suit] = true;
        } else if (m.text === "bandh" && suit && ["S", "H", "C", "D"].includes(suit)) {
            voidSuits[seat][suit] = true;
        } else if (m.text === "ek bana le" || m.text === "bas ek chahiye bhai") {
            if (m.team === "A" || m.team === "B") urgentWinByTeam[m.team] = true;
        }
    });

    const highestRemainingInSuit = (suit) => {
        const ranksDesc = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
        for (const rk of ranksDesc) {
            if (!playedCards.has(`${rk}_${suit}`)) {
                return RANK_ORDER[rk] || 14;
            }
        }
        return 0;
    };

    return {
        playedCards,
        voidSuits,
        kingHintBySuit,
        shortSuitBySeat,
        urgentWinByTeam,
        highestRemainingInSuit
    };
}

function renderTacticalIntelPanel(r, mySeat, memory) {
    const listEl = document.getElementById("tactical-intel-list");
    const modeEl = document.getElementById("tactical-intel-mode");
    if (!listEl || !r) return;

    const bMeta = BOT_DIFFICULTY_META[r.botDifficulty || selectedBotDifficulty || "pro"] || BOT_DIFFICULTY_META.pro;
    if (modeEl) modeEl.innerText = bMeta.shortLabel.toUpperCase();

    const partnerSeat = (mySeat + 2) % 4;
    const notes = [];

    // 1. King Hints ("badhiya hai")
    Object.keys(memory.kingHintBySuit).forEach(suit => {
        const info = memory.kingHintBySuit[suit];
        const sm = SUIT_META[suit];
        const isPartner = Number(info.holderSeat) === partnerSeat;
        const isMe = Number(info.holderSeat) === mySeat;
        if (isPartner) {
            notes.push(`<span class="intel-tag-good">👑 Partner said "badhiya hai" on A${sm.symbol} → Partner holds K${sm.symbol}!</span>`);
        } else if (isMe) {
            notes.push(`<span class="intel-tag-good">👑 You signaled "badhiya hai" → Partner knows you hold K${sm.symbol}!</span>`);
        } else {
            notes.push(`<span class="intel-tag-warn">⚠️ ${info.senderName} signaled "badhiya hai" → holds K${sm.symbol}!</span>`);
        }
    });

    // 2. Partner Void Suits (finished in suit -> can cut with Trump!)
    const partnerVoids = ["S", "H", "C", "D"].filter(s => s !== r.trumpSuit && memory.voidSuits[partnerSeat]?.[s]);
    if (partnerVoids.length > 0) {
        const syms = partnerVoids.map(s => SUIT_META[s].symbol).join(", ");
        notes.push(`<span class="intel-tag-good">✂️ Partner is VOID in ${syms} → Lead ${syms} so Partner cuts with Trump!</span>`);
    }

    // 3. Partner Short Suits ("aram se chalna ab" / "dhyan se thoda")
    const partnerShorts = ["S", "H", "C", "D"].filter(s => !memory.voidSuits[partnerSeat]?.[s] && memory.shortSuitBySeat[partnerSeat]?.[s]);
    if (partnerShorts.length > 0) {
        const syms = partnerShorts.map(s => SUIT_META[s].symbol).join(", ");
        notes.push(`<span class="intel-tag-warn">💡 Partner signaled few cards left in ${syms}!</span>`);
    }

    // 4. Opponent Voids
    [1, 3].forEach(offset => {
        const oppSeat = (mySeat + offset) % 4;
        const oppName = r.seats?.[oppSeat]?.name || `Seat ${oppSeat + 1}`;
        const oppVoids = ["S", "H", "C", "D"].filter(s => memory.voidSuits[oppSeat]?.[s]);
        if (oppVoids.length > 0) {
            notes.push(`<span>🛡️ ${oppName} is void in ${oppVoids.map(s => SUIT_META[s].symbol).join(", ")}</span>`);
        }
    });

    if (notes.length === 0) {
        listEl.innerHTML = `
            <span>• Say <b>"badhiya hai"</b> on Partner's Ace = You hold King!</span>
            <span>• Say <b>"aram se chalna ab"</b> = Few cards left in suit!</span>
        `;
    } else {
        listEl.innerHTML = notes.join("");
    }
}

// ==============================================================
// 🎨 RENDER CIRCULAR 4-PLAYER TABLE ARENA & WATCHDOG AUTOMATION
// ==============================================================
function renderOnlineCircularTable() {
    const r = activeRoomData;
    if (!r) return;

    const mySeat = getLocalSeatIndex();
    const relMap = {
        south: mySeat,
        west: (mySeat + 1) % 4,
        north: (mySeat + 2) % 4,
        east: (mySeat + 3) % 4
    };

    // Apply Arena Theme on Felt Table & HUD
    const arenaKey = (r.arenaKey && CPL_ARENAS[r.arenaKey]) ? r.arenaKey : selectedArenaKey;
    const arenaMeta = CPL_ARENAS[arenaKey] || CPL_ARENAS.vegas;
    const botDiffKey = (r.botDifficulty && BOT_DIFFICULTY_META[r.botDifficulty]) ? r.botDifficulty : selectedBotDifficulty;
    const botMeta = BOT_DIFFICULTY_META[botDiffKey] || BOT_DIFFICULTY_META.pro;

    const feltEl = document.getElementById("trump-table-felt");
    if (feltEl) {
        Object.keys(CPL_ARENAS).forEach(k => feltEl.classList.remove(`arena-${k}`));
        feltEl.classList.add(`arena-${arenaKey}`);
    }
    const watermarkEl = document.getElementById("felt-center-watermark");
    if (watermarkEl) {
        watermarkEl.innerHTML = arenaMeta.watermark;
    }
    const hudArenaBadge = document.getElementById("hud-arena-badge");
    if (hudArenaBadge) {
        hudArenaBadge.innerText = `${arenaMeta.icon} ${arenaMeta.name}`;
    }
    const hudBotBadge = document.getElementById("hud-bot-diff-badge");
    if (hudBotBadge) {
        hudBotBadge.innerText = botMeta.shortLabel;
    }

    // Trigger Live Synced Shuffle / Deal Animations if new event arrived from Firebase
    if (r.lastShuffleEvent && r.lastShuffleEvent.id && r.lastShuffleEvent.id !== lastSeenShuffleEventId) {
        lastSeenShuffleEventId = r.lastShuffleEvent.id;
        triggerLiveTableShuffleVisual(r.lastShuffleEvent, relMap);
    }
    if (r.lastDealEvent && r.lastDealEvent.id && r.lastDealEvent.id !== lastSeenDealEventId) {
        lastSeenDealEventId = r.lastDealEvent.id;
        triggerLiveTableDealVisual(r.lastDealEvent, relMap);
    }

    // 1. Top Scoreboard & KOT Shame Badges
    const tANameEl = document.getElementById("hud-teamA-name");
    const tBNameEl = document.getElementById("hud-teamB-name");
    const tATricksEl = document.getElementById("hud-teamA-tricks");
    const tBTricksEl = document.getElementById("hud-teamB-tricks");
    const tAWinsEl = document.getElementById("hud-teamA-wins");
    const tBWinsEl = document.getElementById("hud-teamB-wins");
    const tAStreakEl = document.getElementById("hud-teamA-streak");
    const tBStreakEl = document.getElementById("hud-teamB-streak");

    if (tANameEl) tANameEl.innerText = r.teamA?.name || "Team A";
    if (tBNameEl) tBNameEl.innerText = r.teamB?.name || "Team B";
    if (tATricksEl) tATricksEl.innerText = `${r.scores?.A || 0} / 13`;
    if (tBTricksEl) tBTricksEl.innerText = `${r.scores?.B || 0} / 13`;
    if (tAWinsEl) tAWinsEl.innerText = String(r.teamA?.gamesWon || 0);
    if (tBWinsEl) tBWinsEl.innerText = String(r.teamB?.gamesWon || 0);
    if (tAStreakEl) tAStreakEl.innerText = `${r.streakTeam === "A" ? r.streakCount : 0}🔥`;
    if (tBStreakEl) tBStreakEl.innerText = `${r.streakTeam === "B" ? r.streakCount : 0}🔥`;

    const kotBadgeA = document.getElementById("hud-teamA-shame");
    const kotBadgeB = document.getElementById("hud-teamB-shame");
    const kotCountA = Number(r.teamA?.kotMarksOnThem) || 0;
    const kotCountB = Number(r.teamB?.kotMarksOnThem) || 0;

    if (kotBadgeA) {
        kotBadgeA.classList.toggle("hidden-view", kotCountA <= 0);
        kotBadgeA.innerText = `🚨 KOT SHAME (${kotCountA})`;
    }
    if (kotBadgeB) {
        kotBadgeB.classList.toggle("hidden-view", kotCountB <= 0);
        kotBadgeB.innerText = `🚨 KOT SHAME (${kotCountB})`;
    }

    const roomCodeEl = document.getElementById("hud-room-code");
    const gameNumEl = document.getElementById("hud-game-num");
    if (roomCodeEl) roomCodeEl.innerText = r.code || "CPL00";
    if (gameNumEl) gameNumEl.innerText = String(r.gameNumber || 1);

    const trumpSuitEl = document.getElementById("hud-trump-suit");
    if (trumpSuitEl) {
        if (r.trumpSuit && SUIT_META[r.trumpSuit]) {
            const sm = SUIT_META[r.trumpSuit];
            trumpSuitEl.innerHTML = `<span style="color:${sm.isRed ? "var(--suit-red)" : "var(--accent-bright)"};">${sm.symbol} ${sm.name}</span>`;
        } else {
            trumpSuitEl.innerText = "❓ Choosing...";
        }
    }

    const completedTricks = normalizeArray(r.completedTricks);
    const wonACount = completedTricks.filter(t => t && t.winningTeam === "A").length;
    const wonBCount = completedTricks.filter(t => t && t.winningTeam === "B").length;
    const countAEl = document.getElementById("btn-count-tricks-A");
    const countBEl = document.getElementById("btn-count-tricks-B");
    if (countAEl) countAEl.innerText = String(wonACount);
    if (countBEl) countBEl.innerText = String(wonBCount);

    // Update On-Table Physical Won-Hands Card Stacks (#table-won-pile-a & #table-won-pile-b)
    const wpLabelA = document.getElementById("wp-label-a");
    const wpLabelB = document.getElementById("wp-label-b");
    const wpCountA = document.getElementById("wp-count-a");
    const wpCountB = document.getElementById("wp-count-b");
    const wpStackA = document.getElementById("won-pile-stack-a");
    const wpStackB = document.getElementById("won-pile-stack-b");

    if (wpLabelA) wpLabelA.innerText = r.teamA?.name || "Team A";
    if (wpLabelB) wpLabelB.innerText = r.teamB?.name || "Team B";
    if (wpCountA) wpCountA.innerText = String(wonACount);
    if (wpCountB) wpCountB.innerText = String(wonBCount);

    if (wpStackA) {
        const layersA = Math.min(5, wonACount);
        let stackHtmlA = "";
        for (let i = 0; i < layersA; i++) {
            stackHtmlA += `<div class="won-pile-card-layer" style="top:${2 - i * 2}px; left:${2 + i * 1.5}px;">♠</div>`;
        }
        wpStackA.innerHTML = stackHtmlA;
    }
    if (wpStackB) {
        const layersB = Math.min(5, wonBCount);
        let stackHtmlB = "";
        for (let i = 0; i < layersB; i++) {
            stackHtmlB += `<div class="won-pile-card-layer" style="top:${2 - i * 2}px; left:${2 + i * 1.5}px;">👑</div>`;
        }
        wpStackB.innerHTML = stackHtmlB;
    }

    // 2. Render 4 Circular Seats (South, West, North, East)
    Object.keys(relMap).forEach(pos => {
        const seatIdx = relMap[pos];
        const sInfo = r.seats?.[seatIdx] || { name: `Seat ${seatIdx + 1}`, avatar: "🛡️" };
        const isDealer = Number(r.dealerSeat) === seatIdx;
        const isSelector = Number(r.trumpSelectorSeat) === seatIdx;
        const isTurn = r.status === "playing" && Number(r.turnSeat) === seatIdx;
        const cardCount = normalizeArray(r.hands?.[seatIdx]).length;

        const avatarEl = document.getElementById(`seat-${pos}-avatar`);
        const nameEl = document.getElementById(`seat-${pos}-name`);
        const roleEl = document.getElementById(`seat-${pos}-role`);
        const cardsCountEl = document.getElementById(`seat-${pos}-cards-count`);
        const seatBox = document.getElementById(`table-seat-${pos}`);

        if (avatarEl) avatarEl.innerHTML = window.getLogoHTML(sInfo.avatar, "logo-sm");
        if (nameEl) nameEl.innerText = sInfo.name;
        if (roleEl) {
            if (isDealer && isSelector) {
                roleEl.innerText = "DEALER & TRUMP";
                roleEl.classList.remove("hidden-view");
            } else if (isDealer) {
                roleEl.innerText = "DEALER";
                roleEl.classList.remove("hidden-view");
            } else if (isSelector) {
                roleEl.innerText = "TRUMP PICKER";
                roleEl.classList.remove("hidden-view");
            } else {
                roleEl.classList.add("hidden-view");
            }
        }
        if (cardsCountEl) {
            cardsCountEl.innerText = pos === "south" ? `${cardCount} Cards` : `${cardCount} 🂠`;
        }
        if (seatBox) {
            seatBox.classList.toggle("active-turn-seat", isTurn);
        }
    });

    // 3. On-Table & Sidebar Khol Do Revealed 4 Cards
    const sbKholDoBanner = document.getElementById("sidebar-kholdo-banner");
    const sbKholDoCards = document.getElementById("sidebar-kholdo-cards");
    const tblKholDoTray = document.getElementById("table-kholdo-tray");
    const tblKholDoCards = document.getElementById("table-kholdo-cards-row");
    const tkSelectorName = document.getElementById("tk-selector-name");

    const kholDoCardsArr = normalizeArray(r.kholDoCards);
    if (r.kholDoActive && kholDoCardsArr.length > 0) {
        sbKholDoBanner?.classList.remove("hidden-view");
        tblKholDoTray?.classList.remove("hidden-view");
        if (tkSelectorName) {
            tkSelectorName.innerText = r.seats?.[r.trumpSelectorSeat]?.name || "Selector";
        }
        if (sbKholDoCards) {
            sbKholDoCards.innerHTML = kholDoCardsArr.map(c => {
                const p = parseCardCode(c);
                return `<span style="background:#fff; color:${p.colorClass === "red-card" ? "#E11D48" : "#111"}; padding:1px 6px; border-radius:4px; font-weight:900; font-size:0.74rem;">${p.rank}${p.symbol}</span>`;
            }).join("");
        }
        if (tblKholDoCards) {
            tblKholDoCards.innerHTML = kholDoCardsArr.map(c => renderPlayingCardHTML(c, "pc-mini", "", "", parseCardCode(c).suit === r.trumpSuit)).join("");
        }
    } else {
        sbKholDoBanner?.classList.add("hidden-view");
        tblKholDoTray?.classList.add("hidden-view");
    }

    // 4. Center Trick Cards (South, West, North, East slots)
    ["south", "west", "north", "east"].forEach(pos => {
        const slot = document.getElementById(`trick-slot-${pos}`);
        if (slot) slot.innerHTML = "";
    });
    const currentTrickArr = normalizeArray(r.currentTrick);
    currentTrickArr.forEach(entry => {
        const posKey = Object.keys(relMap).find(k => relMap[k] === Number(entry.seat));
        const slot = document.getElementById(`trick-slot-${posKey}`);
        if (slot) {
            const parsed = parseCardCode(entry.card);
            slot.innerHTML = renderPlayingCardHTML(entry.card, "", "", entry.playerName, parsed.suit === r.trumpSuit);
        }
    });

    const trickHandCounter = document.getElementById("trick-hand-counter");
    const trickLeadSuit = document.getElementById("trick-lead-suit");
    if (trickHandCounter) trickHandCounter.innerText = `HAND ${Math.min(13, r.handNumber || 1)} / 13`;
    if (trickLeadSuit) {
        trickLeadSuit.innerText = r.leadSuit && SUIT_META[r.leadSuit]
            ? `Lead: ${SUIT_META[r.leadSuit].symbol}`
            : "Lead: Any";
    }

    // 5. Phase Overlays
    renderPhaseOverlays(r, mySeat, relMap);

    // 6. Render Local Player's Hand
    renderLocalPlayerHand(r, mySeat);

    // 7. Render Tactical Intel & Psychological Chat
    const tacticalMemory = analyzeGameTacticalMemory(r);
    renderTacticalIntelPanel(r, mySeat, tacticalMemory);
    renderOnlineChatPanel(r, mySeat, relMap);

    // 8. Bot Automation & Multi-Client Trick Watchdog
    if (isRoomCoordinator()) {
        scheduleBotActionIfNeeded(r, tacticalMemory);
    }

    if (r.status === "playing" && (Number(r.turnSeat) === -1 || currentTrickArr.length >= 4)) {
        clearTimeout(trickFallbackWatchdog);
        const delayMs = isRoomCoordinator() ? 1150 : 2300;
        trickFallbackWatchdog = setTimeout(() => {
            if (activeRoomData && activeRoomData.status === "playing" && normalizeArray(activeRoomData.currentTrick).length >= 4) {
                resolveCompletedTrick(true);
            }
        }, delayMs);
    } else {
        clearTimeout(trickFallbackWatchdog);
    }
}

function renderPhaseOverlays(r, mySeat, relMap) {
    const jOverlay = document.getElementById("stage-jack-dealoff");
    const shuffOverlay = document.getElementById("stage-dealer-shuffle");
    const trumpOverlay = document.getElementById("stage-trump-selection");
    const playOverlay = document.getElementById("stage-trick-play");
    const endOverlay = document.getElementById("stage-game-over");
    const turnBanner = document.getElementById("hud-turn-banner");

    jOverlay?.classList.add("hidden-view");
    shuffOverlay?.classList.add("hidden-view");
    trumpOverlay?.classList.add("hidden-view");
    playOverlay?.classList.add("hidden-view");
    endOverlay?.classList.add("hidden-view");

    if (r.status === "j_dealoff") {
        jOverlay?.classList.remove("hidden-view");
        if (turnBanner) turnBanner.innerText = "🎴 Automatic Jack (J) Deal-Off in progress...";

        const trail = normalizeArray(r.jDealOffTrail);
        const latestBySeat = {};
        trail.forEach(item => { if (item) latestBySeat[item.seat] = item.card; });

        ["north", "west", "east", "south"].forEach(pos => {
            const seatIdx = relMap[pos];
            const el = document.getElementById(`jack-card-${pos}`);
            if (!el) return;
            const code = latestBySeat[seatIdx];
            if (code) {
                const p = parseCardCode(code);
                el.className = `mini-playing-card ${p.colorClass === "red-card" ? "red-card" : ""}`;
                el.innerText = `${p.rank}${p.symbol}`;
            } else {
                el.className = "mini-playing-card";
                el.innerText = "?";
            }
        });

        const dealerName = r.seats?.[r.dealerSeat]?.name || "Dealer";
        const selectorName = r.seats?.[r.trumpSelectorSeat]?.name || "Trump Selector";
        const statusEl = document.getElementById("jack-deal-status");
        if (statusEl) {
            statusEl.innerHTML = `🎯 <b>JACK (J) LANDED IN FRONT OF ${dealerName.toUpperCase()}!</b><br>${dealerName} is the Dealer • ${selectorName} (next clockwise) will choose Trump!`;
        }

        clearTimeout(dealOffAnimTimeout);
        const dealWaitMs = isRoomCoordinator() ? 3200 : 4800;
        dealOffAnimTimeout = setTimeout(() => {
            if (activeRoomData && activeRoomData.status === "j_dealoff") {
                update(ref(db, `cpl_online_arena/rooms/${activeRoomCode}`), {
                    status: "shuffling",
                    updatedAt: Date.now()
                });
            }
        }, dealWaitMs);
    } else if (r.status === "shuffling") {
        shuffOverlay?.classList.remove("hidden-view");
        const dealerName = r.seats?.[r.dealerSeat]?.name || "Dealer";
        const selectorName = r.seats?.[r.trumpSelectorSeat]?.name || "Trump Selector";
        const isMyDeal = Number(r.dealerSeat) === mySeat;

        if (turnBanner) turnBanner.innerText = isMyDeal ? "🎴 Your turn to shuffle & deal!" : `🎴 ${dealerName} is shuffling the deck...`;

        const titleEl = document.getElementById("shuffle-stage-title");
        const descEl = document.getElementById("shuffle-dealer-desc");
        const clumpEl = document.getElementById("deck-clump-readout");
        const cutCountEl = document.getElementById("deck-cut-count");
        const boxCountEl = document.getElementById("deck-box-count");
        const riffleUsedEl = document.getElementById("deck-riffle-used");
        const dealerCtrlBox = document.getElementById("dealer-shuffle-controls");
        const nonDealerWait = document.getElementById("non-dealer-shuffle-wait");
        const riffleBtn = document.getElementById("btn-special-riffle");
        const pillEl = document.getElementById("live-shuffle-status-pill");

        if (titleEl) titleEl.innerText = isMyDeal ? "🎴 YOU ARE THE DEALER — SHUFFLE THE DECK" : `🎴 ${dealerName.toUpperCase()} IS SHUFFLING LIVE`;
        if (descEl) descEl.innerText = r.lastShuffleAction || `All 52 cards are preserved in their exact collected order. Shuffle the deck below and deal the first 5 cards to ${selectorName}!`;
        if (clumpEl) clumpEl.innerText = computeDeckSuitClumpiness(r.deck);
        if (cutCountEl) cutCountEl.innerText = String(r.overhandShuffleCount || 0);
        if (boxCountEl) boxCountEl.innerText = String(r.hinduBoxShuffleCount || 0);
        if (riffleUsedEl) riffleUsedEl.innerText = r.specialRiffleUsed ? "1 / 1" : "0 / 1";
        if (pillEl && !pillEl.classList.contains("shuffling-active")) {
            pillEl.innerText = r.lastShuffleEvent?.label || `🎴 ${dealerName} holds the 52-card stack`;
        }

        if (isMyDeal) {
            dealerCtrlBox?.classList.remove("hidden-view");
            nonDealerWait?.classList.add("hidden-view");
            if (riffleBtn) {
                riffleBtn.disabled = Boolean(r.specialRiffleUsed);
                riffleBtn.innerText = r.specialRiffleUsed ? "✅ Special Riffle Used (1/1)" : "✨ Special Riffle Interleave Shuffle (26/26 Dovetail • Max 1 Time)";
            }
        } else {
            dealerCtrlBox?.classList.add("hidden-view");
            nonDealerWait?.classList.remove("hidden-view");
            if (nonDealerWait) nonDealerWait.innerText = `Watching ${dealerName} (Dealer) shuffle the collected 52-card stack live before dealing 5 cards to ${selectorName}...`;
        }
    } else if (r.status === "trump_select") {
        trumpOverlay?.classList.remove("hidden-view");
        const selectorName = r.seats?.[r.trumpSelectorSeat]?.name || "Trump Selector";
        const isMyPick = Number(r.trumpSelectorSeat) === mySeat;

        if (turnBanner) turnBanner.innerText = isMyPick ? "👑 Pick Trump from your first 5 cards (or Khol Do)!" : `👑 ${selectorName} is choosing Trump...`;

        const titleEl = document.getElementById("trump-stage-title");
        const descEl = document.getElementById("trump-stage-desc");
        const kholDoBox = document.getElementById("kholdo-reveal-box");
        const kholDoRow = document.getElementById("kholdo-cards-row");
        const kholDoMsgEl = document.getElementById("kholdo-outcome-msg");
        const selectorControls = document.getElementById("trump-selector-controls");
        const kholDoBtn = document.getElementById("btn-khol-do");
        const suitGrid = document.getElementById("trump-suit-buttons");

        if (titleEl) titleEl.innerText = isMyPick ? "👑 CHOOSE TRUMP FROM YOUR FIRST 5 CARDS" : `👑 ${selectorName.toUpperCase()} IS CHOOSING TRUMP...`;
        if (descEl) {
            descEl.innerText = isMyPick
                ? "Your chat is locked while choosing Trump. Pick a suit below or tap 'Khol Do' to flip your next 4 cards face-up!"
                : `${selectorName}'s chat is muted while they inspect their first 5 cards alone.`;
        }

        const kholDoCardsArr = normalizeArray(r.kholDoCards);
        if (r.kholDoActive && kholDoCardsArr.length > 0) {
            kholDoBox?.classList.remove("hidden-view");
            if (kholDoRow) kholDoRow.innerHTML = kholDoCardsArr.map(c => renderPlayingCardHTML(c, "pc-mini")).join("");
            if (kholDoMsgEl) kholDoMsgEl.innerText = r.kholDoMessage || "";
        } else {
            kholDoBox?.classList.add("hidden-view");
        }

        if (isMyPick) {
            selectorControls?.classList.remove("hidden-view");
            if (kholDoBtn) {
                kholDoBtn.disabled = Boolean(r.kholDoActive);
                kholDoBtn.style.opacity = r.kholDoActive ? "0.4" : "1";
            }
            const tiedSuits = normalizeArray(r.kholDoTiedSuits);
            if (suitGrid) {
                suitGrid.querySelectorAll(".suit-pick-btn").forEach(btn => {
                    const sc = btn.getAttribute("data-suit") || "";
                    const allowed = tiedSuits.length === 0 || tiedSuits.includes(sc);
                    btn.disabled = !allowed;
                });
            }
        } else {
            selectorControls?.classList.add("hidden-view");
        }
    } else if (r.status === "playing") {
        playOverlay?.classList.remove("hidden-view");
        if (turnBanner) {
            if (Number(r.turnSeat) === -1 || normalizeArray(r.currentTrick).length >= 4) {
                turnBanner.innerHTML = `✨ Evaluating Hand Winner... <button class="btn-sm-edit" style="margin-left:8px; padding:2px 8px; font-size:0.7rem;" onclick="forceResolveStuckTrick()">⚡ Next Hand</button>`;
            } else if (Number(r.turnSeat) === mySeat) {
                const leadText = r.leadSuit ? `Follow ${SUIT_META[r.leadSuit].symbol} ${SUIT_META[r.leadSuit].name}` : "Lead any card";
                turnBanner.innerHTML = `<span style="color:var(--accent-bright);">⚡ YOUR TURN TO PLAY! (${leadText})</span>`;
            } else {
                const turnName = r.seats?.[r.turnSeat]?.name || `Seat ${Number(r.turnSeat) + 1}`;
                turnBanner.innerText = `⏳ Waiting for ${turnName} to play...`;
            }
        }
    } else if (r.status === "round_end") {
        endOverlay?.classList.remove("hidden-view");
        const sum = r.lastRoundSummary || {};
        const titleEl = document.getElementById("gameover-headline");
        const subEl = document.getElementById("gameover-sub");
        const rotEl = document.getElementById("gameover-rotation-info");

        if (turnBanner) turnBanner.innerText = `🏁 Game #${r.gameNumber || 1} Complete!`;
        if (titleEl) {
            titleEl.innerText = sum.isKot
                ? `🚨 KOT VICTORY — ${sum.winnerTeamName || "WINNER"}! 🚨`
                : `🏆 ${sum.winnerTeamName || "WINNER"} WINS THE GAME!`;
        }
        if (subEl) {
            const scoreStr = `${r.teamA?.name || "Team A"}: ${sum.scores?.A ?? 0} Hands — ${r.teamB?.name || "Team B"}: ${sum.scores?.B ?? 0} Hands`;
            const kotExtra = sum.kotHeadline ? `\n${sum.kotHeadline}` : "";
            subEl.innerText = scoreStr + kotExtra;
        }
        if (rotEl) {
            rotEl.innerText = sum.rotationExplanation || "";
        }
    }
}

function renderLocalPlayerHand(r, mySeat) {
    const handRow = document.getElementById("my-hand-cards");
    const countEl = document.getElementById("my-hand-count");
    const hintEl = document.getElementById("my-hand-hint");
    const teamBadge = document.getElementById("my-seat-team-badge");
    const actionBar = document.getElementById("selected-card-action-bar");
    const actionLbl = document.getElementById("selected-card-label");
    if (!handRow) return;

    handRow.classList.toggle("fan-grip-mode", fanGripEnabled);

    const myTeam = (mySeat % 2 === 0) ? "A" : "B";
    if (teamBadge) {
        teamBadge.className = `team-tag-pill ${myTeam === "A" ? "team-a-pill" : "team-b-pill"}`;
        teamBadge.innerText = myTeam === "A" ? (r.teamA?.name || "Team A") : (r.teamB?.name || "Team B");
    }

    const myCards = normalizeArray(r.hands?.[mySeat]);
    if (countEl) countEl.innerText = String(myCards.length);

    if (myCards.length === 0) {
        actionBar?.classList.add("hidden-view");
        handRow.innerHTML = `<div style="color:var(--text-gray); font-size:0.85rem; padding:18px;">Cards will appear here once dealt...</div>`;
        return;
    }

    const suitOrder = { S: 0, H: 1, D: 2, C: 3 };
    myCards.sort((a, b) => {
        const pa = parseCardCode(a);
        const pb = parseCardCode(b);
        if (suitOrder[pa.suit] !== suitOrder[pb.suit]) return suitOrder[pa.suit] - suitOrder[pb.suit];
        return pb.value - pa.value;
    });

    const currentTrickArr = normalizeArray(r.currentTrick);
    const isMyTurn = r.status === "playing" && Number(r.turnSeat) === mySeat && currentTrickArr.length < 4;
    const leadSuit = r.leadSuit || "";
    const hasLeadSuit = leadSuit ? myCards.some(c => parseCardCode(c).suit === leadSuit) : false;

    if (!isMyTurn || !myCards.includes(selectedHandCardCode)) {
        selectedHandCardCode = "";
    }

    if (selectedHandCardCode && isMyTurn) {
        const selP = parseCardCode(selectedHandCardCode);
        actionBar?.classList.remove("hidden-view");
        if (actionLbl) {
            actionLbl.innerHTML = `Pulled Up: <b>${selP.rank}${selP.symbol} (${selP.suitName})</b> — Tap again or click Throw!`;
        }
    } else {
        actionBar?.classList.add("hidden-view");
    }

    if (hintEl) {
        if (r.status === "trump_select" && Number(r.trumpSelectorSeat) === mySeat) {
            hintEl.innerText = "Inspect your first 5 cards below and choose Trump above!";
        } else if (isMyTurn) {
            if (!leadSuit) hintEl.innerText = "⚡ Your lead! Tap a card to pull it up, then tap again (or click Throw) to play.";
            else if (hasLeadSuit) hintEl.innerText = `⚡ Must follow ${SUIT_META[leadSuit].symbol} ${SUIT_META[leadSuit].name} (highlighted in green).`;
            else hintEl.innerText = `⚡ Void in ${SUIT_META[leadSuit].symbol}! Cut with lowest winning Trump (${SUIT_META[r.trumpSuit]?.symbol || ""}) or discard.`;
        } else {
            hintEl.innerText = "Cards are sorted by suit & rank. Valid playable cards lift up & glow green on your turn.";
        }
    }

    let prevSuit = "";
    const total = myCards.length;
    const mid = (total - 1) / 2;

    handRow.innerHTML = myCards.map((code, idx) => {
        const parsed = parseCardCode(code);
        const canPlayThis = isMyTurn && (!leadSuit || !hasLeadSuit || parsed.suit === leadSuit);
        const isNewSuitGroup = idx > 0 && parsed.suit !== prevSuit;
        prevSuit = parsed.suit;

        const isSelected = selectedHandCardCode === code;
        const offset = idx - mid;
        const rotDeg = fanGripEnabled ? (offset * 2.6).toFixed(2) : "0";
        const arcY = fanGripEnabled ? (Math.abs(offset) * Math.abs(offset) * 0.55).toFixed(1) : "0";
        const fanStyle = `--fan-rot:${rotDeg}deg; --fan-y:${arcY}px; z-index:${10 + idx};`;

        const extraCls = [
            isMyTurn ? (canPlayThis ? "playable-card" : "locked-card") : "",
            isNewSuitGroup ? "suit-group-gap" : "",
            isSelected ? "card-selected-in-hand" : ""
        ].filter(Boolean).join(" ");

        const clickHandler = canPlayThis ? `handleHandCardTap('${code}')` : "";
        return renderPlayingCardHTML(code, extraCls, clickHandler, "", parsed.suit === r.trumpSuit, fanStyle);
    }).join("");
}

function renderOnlineChatPanel(r, mySeat, relMap) {
    const lockBadge = document.getElementById("chat-lock-status");
    const logBox = document.getElementById("online-chat-feed");
    const presetsBar = document.getElementById("chat-preset-buttons");
    const surrenderBar = document.getElementById("surrender-box");

    const isSelectorMuted = r.status === "trump_select" && Number(r.trumpSelectorSeat) === mySeat;
    const isPreDeal = r.status === "j_dealoff" || r.status === "shuffling";

    if (lockBadge) {
        if (isSelectorMuted) {
            lockBadge.innerText = "🔇 MUTED (PICKING TRUMP)";
            lockBadge.style.background = "var(--suit-red)";
            lockBadge.style.color = "#fff";
        } else if (isPreDeal) {
            lockBadge.innerText = "⏳ OPENS AFTER DEAL";
            lockBadge.style.background = "#333";
            lockBadge.style.color = "#ccc";
        } else {
            lockBadge.innerText = "🟢 OPEN TO ALL 4";
            lockBadge.style.background = "var(--accent)";
            lockBadge.style.color = "#000";
        }
    }

    if (presetsBar) {
        presetsBar.querySelectorAll(".chat-preset-btn").forEach(btn => {
            btn.disabled = isSelectorMuted || isPreDeal;
        });
    }

    if (surrenderBar) {
        surrenderBar.classList.toggle("hidden-view", r.status !== "playing");
    }

    if (!logBox) return;
    const msgs = normalizeArray(r.chatMessages);
    if (msgs.length === 0) {
        logBox.innerHTML = `<div style="color:var(--text-gray); font-size:0.8rem; text-align:center; padding:12px;">No messages yet. Use the 14 preset buttons below to signal your partner &amp; play mind games!</div>`;
        return;
    }

    logBox.innerHTML = msgs.map(m => {
        const teamCls = m.team === "A" ? "chat-team-A" : "chat-team-B";
        const teamName = m.team === "A" ? (r.teamA?.name || "Team A") : (r.teamB?.name || "Team B");
        return `
            <div class="chat-msg-row ${teamCls}">
                <div class="chat-msg-sender">
                    <span>${m.senderName}</span>
                    <span>${teamName}</span>
                </div>
                <div class="chat-msg-text">“${m.text}”</div>
            </div>
        `;
    }).join("");

    const newest = msgs[msgs.length - 1];
    if (newest && newest.id !== lastRenderedChatId) {
        lastRenderedChatId = newest.id;
        logBox.scrollTop = logBox.scrollHeight;

        const posKey = Object.keys(relMap).find(k => relMap[k] === Number(newest.seat));
        const bubbleEl = document.getElementById(`seat-${posKey}-bubble`);
        if (bubbleEl) {
            bubbleEl.className = `seat-chat-bubble ${newest.team === "A" ? "bubble-team-a" : "bubble-team-b"}`;
            bubbleEl.innerText = `“${newest.text}”`;
            bubbleEl.classList.remove("hidden-view");
            setTimeout(() => {
                bubbleEl.classList.add("hidden-view");
            }, 3800);
        }
    }
}

// ==============================================================
// 🤖 8-BALL POOL MULTI-TIER BOT AI (NOOB -> AMATEUR -> PRO -> LEGEND)
// ==============================================================
function chooseBotTrumpAction(r, botSeat, difficulty) {
    const botCards = normalizeArray(r.hands?.[botSeat]);
    const tied = normalizeArray(r.kholDoTiedSuits);
    const allowedSuits = tied.length > 0 ? tied : ["S", "H", "C", "D"];

    const suitMetrics = {};
    ["S", "H", "C", "D"].forEach(s => {
        suitMetrics[s] = { count: 0, honorPoints: 0, maxRank: 0 };
    });

    botCards.forEach(code => {
        const p = parseCardCode(code);
        suitMetrics[p.suit].count += 1;
        if (p.value >= 11) suitMetrics[p.suit].honorPoints += (p.value - 9);
        if (p.value > suitMetrics[p.suit].maxRank) suitMetrics[p.suit].maxRank = p.value;
    });

    if (difficulty === "noob") {
        // Noob picks randomly among allowed suits or naive count
        const shuffled = [...allowedSuits].sort(() => Math.random() - 0.5);
        shuffled.sort((a, b) => suitMetrics[b].count - suitMetrics[a].count);
        return { action: "pick", suit: shuffled[0] };
    }

    // Pro & Legend: if Khol Do is not yet active and first 5 cards have no suit with >= 3 cards or strong honors, trigger Khol Do!
    if ((difficulty === "pro" || difficulty === "legend") && !r.kholDoActive && tied.length === 0) {
        const bestPreSuit = [...allowedSuits].sort((a, b) => {
            const scoreB = suitMetrics[b].count * 4 + suitMetrics[b].honorPoints;
            const scoreA = suitMetrics[a].count * 4 + suitMetrics[a].honorPoints;
            return scoreB - scoreA;
        })[0];
        if (suitMetrics[bestPreSuit].count <= 2 && suitMetrics[bestPreSuit].honorPoints < 4) {
            return { action: "kholdo" };
        }
    }

    allowedSuits.sort((a, b) => {
        const scoreB = suitMetrics[b].count * 4.5 + suitMetrics[b].honorPoints * 1.6 + (suitMetrics[b].maxRank / 14);
        const scoreA = suitMetrics[a].count * 4.5 + suitMetrics[a].honorPoints * 1.6 + (suitMetrics[a].maxRank / 14);
        return scoreB - scoreA;
    });

    return { action: "pick", suit: allowedSuits[0] };
}

function chooseBotCardToPlay(r, botSeat, memory) {
    const botHand = normalizeArray(r.hands?.[botSeat]);
    if (botHand.length === 0) return null;
    if (botHand.length === 1) return botHand[0];

    const seatObj = r.seats?.[botSeat] || {};
    const difficulty = seatObj.botDifficulty || r.botDifficulty || selectedBotDifficulty || "pro";
    const trumpSuit = r.trumpSuit || "S";
    const leadSuit = r.leadSuit || "";
    const currentTrick = normalizeArray(r.currentTrick);
    const partnerSeat = (botSeat + 2) % 4;
    const rightOppSeat = (botSeat + 1) % 4;
    const leftOppSeat = (botSeat + 3) % 4;

    const legalCards = leadSuit
        ? botHand.filter(c => parseCardCode(c).suit === leadSuit)
        : [...botHand];
    const hasLeadSuit = legalCards.length > 0 && Boolean(leadSuit);

    const sortAsc = (arr) => [...arr].sort((a, b) => parseCardCode(a).value - parseCardCode(b).value);
    const sortDesc = (arr) => [...arr].sort((a, b) => parseCardCode(b).value - parseCardCode(a).value);

    // --------------------------------------------------------------
    // 🟢 LEVEL 1: NOOB BOT (Impulsive / Wastes High Cards / No Memory)
    // --------------------------------------------------------------
    if (difficulty === "noob") {
        const pool = hasLeadSuit ? legalCards : botHand;
        if (Math.random() < 0.65) {
            return sortDesc(pool)[0];
        }
        return pool[Math.floor(Math.random() * pool.length)];
    }

    // --------------------------------------------------------------
    // CASE 1: BOT IS LEADING THE TRICK (currentTrick.length === 0)
    // --------------------------------------------------------------
    if (currentTrick.length === 0) {
        const nonTrumpCards = botHand.filter(c => parseCardCode(c).suit !== trumpSuit);
        const trumpCards = botHand.filter(c => parseCardCode(c).suit === trumpSuit);

        if (difficulty === "pro" || difficulty === "legend") {
            // 1A. Partner signaled "badhiya hai" on our Ace -> Partner holds King of that suit! Lead low card of that suit!
            for (const suit of ["S", "H", "C", "D"]) {
                if (suit === trumpSuit) continue;
                const hint = memory.kingHintBySuit[suit];
                if (hint && Number(hint.holderSeat) === partnerSeat && !memory.playedCards.has(`K_${suit}`)) {
                    const mySuitCards = sortAsc(nonTrumpCards.filter(c => parseCardCode(c).suit === suit));
                    if (mySuitCards.length > 0) {
                        return mySuitCards[0];
                    }
                }
            }

            // 1B. Partner is known VOID in a non-trump suit (played another suit on it earlier or said "bandh")
            // Lead our lowest card of that suit so Partner can cut with a low Trump!
            if (!memory.voidSuits[partnerSeat]?.[trumpSuit]) {
                for (const suit of ["S", "H", "C", "D"]) {
                    if (suit === trumpSuit) continue;
                    const partnerIsVoid = memory.voidSuits[partnerSeat]?.[suit];
                    if (partnerIsVoid) {
                        const mySuitCards = sortAsc(nonTrumpCards.filter(c => parseCardCode(c).suit === suit && parseCardCode(c).value < 14));
                        if (mySuitCards.length > 0) {
                            return mySuitCards[0];
                        }
                    }
                }
            }

            // 1C. Cash guaranteed Boss Cards (Non-Trump Aces, or highest remaining card in Legend mode when opponents aren't void)
            const bossLeads = sortDesc(nonTrumpCards).filter(code => {
                const p = parseCardCode(code);
                const oppVoid = memory.voidSuits[rightOppSeat]?.[p.suit] || memory.voidSuits[leftOppSeat]?.[p.suit];
                if (oppVoid) return false;
                if (p.rank === "A") return true;
                if (difficulty === "legend" && p.value >= memory.highestRemainingInSuit(p.suit)) return true;
                return false;
            });
            if (bossLeads.length > 0) {
                return bossLeads[0];
            }

            // 1D. Lead a low card from a safe non-trump suit to save high cards (K, Q, J) for later
            if (nonTrumpCards.length > 0) {
                const safeLow = sortAsc(nonTrumpCards).filter(code => {
                    const p = parseCardCode(code);
                    return !memory.shortSuitBySeat[partnerSeat]?.[p.suit];
                });
                return (safeLow.length > 0 ? safeLow : sortAsc(nonTrumpCards))[0];
            }

            return sortAsc(trumpCards)[0];
        }

        // Amateur Lead: Cash Aces first, else lowest non-trump
        const aces = nonTrumpCards.filter(c => parseCardCode(c).rank === "A");
        if (aces.length > 0) return aces[0];
        return (nonTrumpCards.length > 0 ? sortAsc(nonTrumpCards) : sortAsc(trumpCards))[0];
    }

    // Determine who is currently winning the trick on the table right now
    const currentWinnerSeat = evaluateTrickWinner(currentTrick, leadSuit, trumpSuit);
    const winningEntry = currentTrick.find(t => Number(t.seat) === currentWinnerSeat) || currentTrick[0];
    const winningParsed = parseCardCode(winningEntry.card);
    const partnerIsWinning = currentWinnerSeat === partnerSeat;
    const isLastToPlay = currentTrick.length === 3;
    const anyTrumpInTrick = currentTrick.some(t => parseCardCode(t.card).suit === trumpSuit);

    // --------------------------------------------------------------
    // CASE 2: BOT MUST FOLLOW LED SUIT (hasLeadSuit === true)
    // --------------------------------------------------------------
    if (hasLeadSuit) {
        const ascLegal = sortAsc(legalCards);
        const descLegal = sortDesc(legalCards);
        const lowestCard = ascLegal[0];
        const highestCard = descLegal[0];
        const highestParsed = parseCardCode(highestCard);

        // RULE A: If someone played an Ace (partner OR opponent) or partner is winning strongly -> PLAY LOWEST CARD to save high cards!
        if (partnerIsWinning) {
            const partnerCardIsAce = winningParsed.rank === "A" && winningParsed.suit === leadSuit;
            const partnerCardIsBoss = (difficulty === "pro" || difficulty === "legend") &&
                winningParsed.suit === leadSuit &&
                winningParsed.value >= memory.highestRemainingInSuit(leadSuit);
            const partnerTrumped = winningParsed.suit === trumpSuit && leadSuit !== trumpSuit;

            if (partnerCardIsAce || partnerCardIsBoss || partnerTrumped || isLastToPlay) {
                // Save K, Q, J, 10 for future hands!
                return lowestCard;
            }
        }

        // RULE B: If an opponent played the Ace of leadSuit (or trumped leadSuit, or holds a higher card than our best)
        // -> We cannot beat them in leadSuit, so play our LOWEST card to protect K, Q, J!
        if (!partnerIsWinning) {
            const oppTrumped = winningParsed.suit === trumpSuit && leadSuit !== trumpSuit;
            const weCannotBeatWinner = highestParsed.value <= winningParsed.value;
            if (oppTrumped || weCannotBeatWinner) {
                return lowestCard;
            }

            // We CAN beat the opponent's card in leadSuit!
            if (isLastToPlay && (difficulty === "pro" || difficulty === "legend")) {
                // 4th seat finesse: play the lowest card in leadSuit that beats winningParsed.value
                const cheapestWinner = ascLegal.find(c => parseCardCode(c).value > winningParsed.value);
                if (cheapestWinner) return cheapestWinner;
            }

            // In 2nd or 3rd seat, play our Ace / highest boss card if we have it; otherwise duck if our highest card isn't the boss
            if (highestParsed.rank === "A" || (difficulty === "legend" && highestParsed.value >= memory.highestRemainingInSuit(leadSuit))) {
                return highestCard;
            }
            return (difficulty === "pro" || difficulty === "legend") ? lowestCard : highestCard;
        }

        // Partner is currently leading with a medium card in 2nd seat and 4th seat opponent is still left to act
        if (highestParsed.rank === "A" || (difficulty === "legend" && highestParsed.value >= memory.highestRemainingInSuit(leadSuit))) {
            return highestCard;
        }
        return lowestCard;
    }

    // --------------------------------------------------------------
    // CASE 3: BOT IS VOID IN LED SUIT (Cards of leadSuit are finished!)
    // "so they can use trump to win the hand and we always use trump of less rank to win"
    // --------------------------------------------------------------
    const myTrumpsAsc = sortAsc(botHand.filter(c => parseCardCode(c).suit === trumpSuit));
    const myNonTrumpsAsc = sortAsc(botHand.filter(c => parseCardCode(c).suit !== trumpSuit));

    // Check if Partner is already safely winning the hand (don't waste a Trump over-cutting Partner!)
    if (partnerIsWinning) {
        const partnerPlayedAce = winningParsed.rank === "A" && winningParsed.suit === leadSuit;
        const partnerPlayedBoss = winningParsed.suit === leadSuit && winningParsed.value >= memory.highestRemainingInSuit(leadSuit);
        const partnerTrumped = winningParsed.suit === trumpSuit;
        const fourthSeatOppVoid = !isLastToPlay && memory.voidSuits[rightOppSeat]?.[leadSuit];

        if (isLastToPlay || partnerTrumped || ((partnerPlayedAce || partnerPlayedBoss) && !fourthSeatOppVoid)) {
            // Partner has this hand locked! Discard our lowest worthless non-trump card
            return myNonTrumpsAsc.length > 0 ? myNonTrumpsAsc[0] : myTrumpsAsc[0];
        }
    }

    // Opponent is winning (or Partner's card is vulnerable to 4th seat) -> Cut with LOWEST WINNING TRUMP!
    if (myTrumpsAsc.length > 0) {
        const highestTrumpInTrick = anyTrumpInTrick
            ? Math.max(...currentTrick.filter(t => parseCardCode(t.card).suit === trumpSuit).map(t => parseCardCode(t.card).value))
            : 0;

        const winningTrumpsAsc = myTrumpsAsc.filter(c => parseCardCode(c).value > highestTrumpInTrick);
        if (winningTrumpsAsc.length > 0) {
            // ALWAYS pick the lowest rank Trump that wins the hand!
            return winningTrumpsAsc[0];
        }
    }

    // Cannot win with Trump (no trumps or opponent played a higher trump) -> Discard lowest non-trump card
    return myNonTrumpsAsc.length > 0 ? myNonTrumpsAsc[0] : myTrumpsAsc[0];
}

function scheduleBotActionIfNeeded(r, memory = null) {
    clearTimeout(botActionTimeout);
    if (!r || !r.seats) return;

    if (r.status === "shuffling") {
        const dealer = r.seats[r.dealerSeat];
        if (dealer && dealer.isBot) {
            botActionTimeout = setTimeout(async () => {
                if (!activeRoomData || activeRoomData.status !== "shuffling") return;
                await window.performOverhandShuffle();
                setTimeout(async () => {
                    if (!activeRoomData || activeRoomData.status !== "shuffling") return;
                    if (!activeRoomData.specialRiffleUsed) {
                        await window.performSpecialRiffleShuffle();
                    }
                    setTimeout(() => {
                        if (activeRoomData && activeRoomData.status === "shuffling") {
                            window.dealerDealFirstFiveCards();
                        }
                    }, 950);
                }, 900);
            }, 950);
        }
    } else if (r.status === "trump_select") {
        const selector = r.seats[r.trumpSelectorSeat];
        if (selector && selector.isBot) {
            botActionTimeout = setTimeout(() => {
                if (!activeRoomData || activeRoomData.status !== "trump_select") return;
                const diff = selector.botDifficulty || activeRoomData.botDifficulty || selectedBotDifficulty || "pro";
                const decision = chooseBotTrumpAction(activeRoomData, r.trumpSelectorSeat, diff);
                if (decision.action === "kholdo") {
                    window.triggerKholDo();
                } else {
                    window.chooseTrumpSuit(decision.suit);
                }
            }, 1150);
        }
    } else if (r.status === "playing" && Number(r.turnSeat) >= 0) {
        const currentPlayer = r.seats[r.turnSeat];
        const currentTrickArr = normalizeArray(r.currentTrick);
        if (currentPlayer && currentPlayer.isBot && currentTrickArr.length < 4) {
            botActionTimeout = setTimeout(() => {
                if (!activeRoomData || activeRoomData.status !== "playing" || Number(activeRoomData.turnSeat) !== Number(r.turnSeat)) return;
                const mem = memory || analyzeGameTacticalMemory(activeRoomData);
                const chosenCard = chooseBotCardToPlay(activeRoomData, Number(r.turnSeat), mem);
                if (chosenCard) {
                    window.playHandCard(chosenCard, Number(r.turnSeat));
                }
            }, 820);
        }
    }
}
