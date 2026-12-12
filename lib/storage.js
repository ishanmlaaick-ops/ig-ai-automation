import fs from "fs";
import path from "path";

const ROOT_DIR = process.cwd();
const CONFIG_DIR = path.join(ROOT_DIR, "config");
const DATA_DIR = path.join(ROOT_DIR, "data");
const TMP_DIR = "/tmp/ig-ai-data";

const DEFAULT_STATE = {
  masterEnabled: true,
  triggers: {
    comments: true,
    mentions: true,
    dms: true,
    newVideoAlerts: true,
  },
  logs: [],
  collabLeads: [],
  superfans: {},
  activeUsers24h: {},
  rateLimits: {},
  processedEvents: [],
};

/**
 * Resolve writable directory for runtime state/config updates.
 * Falls back to /tmp/ig-ai-data on read-only serverless filesystems (e.g. Vercel).
 */
function getWritablePath(subDir, filename) {
  const localDir = path.join(ROOT_DIR, subDir);
  try {
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    const testFile = path.join(localDir, ".write_test");
    fs.writeFileSync(testFile, "1");
    fs.unlinkSync(testFile);
    return path.join(localDir, filename);
  } catch {
    const fallbackDir = path.join(TMP_DIR, subDir);
    if (!fs.existsSync(fallbackDir)) {
      fs.mkdirSync(fallbackDir, { recursive: true });
    }
    return path.join(fallbackDir, filename);
  }
}

function readJsonFile(subDir, filename, fallback) {
  const tmpPath = path.join(TMP_DIR, subDir, filename);
  const localPath = path.join(ROOT_DIR, subDir, filename);

  for (const candidate of [tmpPath, localPath]) {
    try {
      if (fs.existsSync(candidate)) {
        const raw = fs.readFileSync(candidate, "utf-8");
        return JSON.parse(raw);
      }
    } catch {
      // Try next candidate or fallback
    }
  }
  return structuredClone(fallback);
}

function writeJsonFile(subDir, filename, data) {
  const targetPath = getWritablePath(subDir, filename);
  fs.writeFileSync(targetPath, JSON.stringify(data, null, 2), "utf-8");
  return data;
}

export function getState() {
  const state = readJsonFile("data", "state.json", DEFAULT_STATE);
  return {
    ...DEFAULT_STATE,
    ...state,
    triggers: {
      ...DEFAULT_STATE.triggers,
      ...(state.triggers || {}),
    },
  };
}

export function saveState(state) {
  return writeJsonFile("data", "state.json", state);
}

export function updateSettings(patch) {
  const state = getState();
  if (typeof patch.masterEnabled === "boolean") {
    state.masterEnabled = patch.masterEnabled;
  }
  if (patch.triggers && typeof patch.triggers === "object") {
    state.triggers = { ...state.triggers, ...patch.triggers };
  }
  return saveState(state);
}

export function getCreatorBrain() {
  return readJsonFile("config", "creator_brain.json", {});
}

export function saveCreatorBrain(brain) {
  return writeJsonFile("config", "creator_brain.json", brain);
}

export function getKeywordFunnels() {
  return readJsonFile("config", "keyword_funnels.json", { funnels: [] });
}

export function saveKeywordFunnels(funnelsData) {
  return writeJsonFile("config", "keyword_funnels.json", funnelsData);
}

export function getQueue() {
  return readJsonFile("data", "queue.json", []);
}

export function saveQueue(queue) {
  return writeJsonFile("data", "queue.json", queue);
}

/**
 * Prevent duplicate webhook processing and infinite self-reply loops.
 */
export function isDuplicateOrSelf({ eventId, senderId }) {
  const igUserId = process.env.IG_USER_ID;
  if (igUserId && senderId && String(senderId) === String(igUserId)) {
    return true;
  }
  if (!eventId) return false;
  const state = getState();
  if (state.processedEvents.includes(eventId)) {
    return true;
  }
  state.processedEvents = [eventId, ...state.processedEvents].slice(0, 250);
  saveState(state);
  return false;
}

/**
 * Enforce max 3 replies per user per hour to stay within Meta's 200 calls/hr limit.
 */
export function checkAndIncrementRateLimit(userId, maxPerHour = 3) {
  if (!userId) return true;
  const state = getState();
  const now = Date.now();
  const oneHourAgo = now - 60 * 60 * 1000;
  const timestamps = (state.rateLimits[userId] || []).filter((ts) => ts > oneHourAgo);

  if (timestamps.length >= maxPerHour) {
    state.rateLimits[userId] = timestamps;
    saveState(state);
    return false;
  }

  timestamps.push(now);
  state.rateLimits[userId] = timestamps;
  saveState(state);
  return true;
}

/**
 * Detect bot spam, promo scams, and toxic/hate comments without arguing.
 */
export function isSpamOrToxic(text) {
  if (!text || typeof text !== "string") return false;
  const lower = text.toLowerCase();
  const spamPatterns = [
    /promote\s+it\s+on/i,
    /dm\s+for\s+promo/i,
    /send\s+pic\s+to/i,
    /crypto\s+investment/i,
    /guaranteed\s+returns/i,
    /whatsapp\s+me\s+at/i,
    /sugar\s+daddy/i,
    /follow\s+for\s+follow/i,
    /f4f/i,
    /check\s+my\s+bio\s+for\s+free/i,
  ];
  const toxicPatterns = [
    /\b(idiot|stupid|scammer|fraud|fake\s+account|chutiya|mc|bc|bhenchod|madarchod)\b/i,
  ];
  return (
    spamPatterns.some((rx) => rx.test(lower)) ||
    toxicPatterns.some((rx) => rx.test(lower))
  );
}

/**
 * Detect brand sponsorship / collaboration inquiries.
 */
export function isBrandCollabInquiry(text) {
  if (!text || typeof text !== "string") return false;
  const lower = text.toLowerCase();
  const collabKeywords = [
    "collab",
    "collaboration",
    "sponsor",
    "sponsorship",
    "brand deal",
    "paid promotion",
    "promotion",
    "partnership",
    "campaign",
    "deliverables",
    "rate card",
    "media kit",
    "pr package",
    "marketing team",
  ];
  return collabKeywords.some((kw) => lower.includes(kw));
}

export function appendLog(entry) {
  const state = getState();
  const logItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  state.logs = [logItem, ...state.logs].slice(0, 120);
  saveState(state);
  return logItem;
}

export function addCollabLead(lead) {
  const state = getState();
  const item = {
    id: `collab-${Date.now()}`,
    tag: "HIGH_PRIORITY_COLLAB",
    timestamp: new Date().toISOString(),
    status: "new",
    ...lead,
  };
  state.collabLeads = [item, ...state.collabLeads].slice(0, 50);
  saveState(state);
  return item;
}

export function trackSuperfan({ userId, username, interactionType }) {
  if (!userId && !username) return;
  const key = String(userId || username);
  const state = getState();
  const existing = state.superfans[key] || {
    userId: key,
    username: username || key,
    comments: 0,
    mentions: 0,
    dms: 0,
    score: 0,
    lastSeen: null,
  };

  if (username) existing.username = username;
  if (interactionType === "comment") {
    existing.comments += 1;
    existing.score += 2;
  } else if (interactionType === "mention") {
    existing.mentions += 1;
    existing.score += 5;
  } else if (interactionType === "dm") {
    existing.dms += 1;
    existing.score += 3;
  }
  existing.lastSeen = new Date().toISOString();
  state.superfans[key] = existing;
  saveState(state);
}

export function recordActiveUser24h({ userId, username, source, optedInNotify = false }) {
  if (!userId) return;
  const state = getState();
  const existing = state.activeUsers24h[userId] || {};
  state.activeUsers24h[userId] = {
    userId,
    username: username || existing.username || userId,
    source: source || existing.source || "interaction",
    lastInteractionAt: new Date().toISOString(),
    optedInNotify: Boolean(existing.optedInNotify || optedInNotify),
  };
  saveState(state);
}

export function getEligibleNotifyUsers() {
  const state = getState();
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return Object.values(state.activeUsers24h || {}).filter((u) => {
    const lastMs = u.lastInteractionAt ? new Date(u.lastInteractionAt).getTime() : 0;
    return lastMs >= cutoff || u.optedInNotify === true;
  });
}

export function getTopSuperfans(limit = 10) {
  const state = getState();
  return Object.values(state.superfans || {})
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function getConfigPathsInfo() {
  return { configDir: CONFIG_DIR, dataDir: DATA_DIR, tmpDir: TMP_DIR };
}
