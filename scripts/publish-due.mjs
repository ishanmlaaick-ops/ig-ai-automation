#!/usr/bin/env node
// Publishes any due (pending) items from data/queue.json to Instagram,
// then rewrites queue.json with the new statuses.
// Used by .github/workflows/publish-cron.yml (runs 24/7 on GitHub, no Vercel needed).

import fs from "node:fs";
import path from "node:path";

const TOKEN = process.env.IG_ACCESS_TOKEN;
const IG_USER_ID = process.env.IG_USER_ID || "17841445868125781";
const ROOT = process.cwd();
const QUEUE_PATH = path.join(ROOT, "data", "queue.json");
const BASE = TOKEN && TOKEN.startsWith("IGAA")
  ? "https://graph.instagram.com/v21.0"
  : "https://graph.facebook.com/v21.0";

const MAX_ATTEMPTS = 5;

if (!TOKEN) {
  console.error("IG_ACCESS_TOKEN is not set");
  process.exit(1);
}
async function graph(endpoint, method = "GET", body) {
  const sep = endpoint.includes("?") ? "&" : "?";
  const url = `${BASE}${endpoint}${sep}access_token=${encodeURIComponent(TOKEN)}`;
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    throw new Error(data?.error?.message || `HTTP ${res.status}`);
  }
  return data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitReady(id, tries = 20, delayMs = 3000) {
  for (let i = 0; i < tries; i++) {
    const s = await graph(`/${id}?fields=status_code`);
    if (s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") {
      throw new Error(`container ${id} status ${s.status_code}`);
    }
    await sleep(delayMs);
  }
  throw new Error(`container ${id} timed out`);
}

async function postFirstComment(mediaId, text) {
  if (!text) return null;
  try {
    const c = await graph(`/${mediaId}/comments`, "POST", { message: text });
    return c.id || null;
  } catch (e) {
    console.warn(`first comment failed for ${mediaId}: ${e.message}`);
    return null;
  }
}

async function publish(item) {
  const type = item.mediaType || "IMAGE";

  if (type === "CAROUSEL") {
    const urls = (item.mediaUrls && item.mediaUrls.length
      ? item.mediaUrls
      : (item.mediaUrl || "").split(",").map((s) => s.trim()).filter(Boolean));
    if (urls.length < 2) throw new Error("Carousel needs at least 2 URLs");
    const children = [];
    for (const url of urls) {
      const child = await graph(`/${IG_USER_ID}/media`, "POST", {
        image_url: url,
        is_carousel_item: true,
      });
      await waitReady(child.id, 6, 2000);
      children.push(child.id);
    }
    const container = await graph(`/${IG_USER_ID}/media`, "POST", {
      media_type: "CAROUSEL",
      children: children.join(","),
      caption: item.caption || "",
    });
    await waitReady(container.id, 6, 2000);
    const pub = await graph(`/${IG_USER_ID}/media_publish`, "POST", {
      creation_id: container.id,
    });
    await postFirstComment(pub.id, item.firstComment);
    return { mediaId: pub.id };
  }

  if (type === "STORIES") {
    const isVideo = /\.(mp4|mov)(\?|$)/i.test(item.mediaUrl || "");
    const payload = isVideo
      ? { media_type: "STORIES", video_url: item.mediaUrl }
      : { media_type: "STORIES", image_url: item.mediaUrl };
    const container = await graph(`/${IG_USER_ID}/media`, "POST", payload);
    await waitReady(container.id);
    const pub = await graph(`/${IG_USER_ID}/media_publish`, "POST", {
      creation_id: container.id,
    });
    return { mediaId: pub.id };
  }

  if (type === "REELS" || /\.(mp4|mov)(\?|$)/i.test(item.mediaUrl || "")) {
    const payload = {
      media_type: "REELS",
      video_url: item.mediaUrl,
      caption: item.caption || "",
    };
    if (item.isTrialReel) {
      payload.trial_params = {
        graduation_strategy: item.trialStrategy || "SS_PERFORMANCE",
      };
    }
    const container = await graph(`/${IG_USER_ID}/media`, "POST", payload);
    await waitReady(container.id, 90, 10000);
    const pub = await graph(`/${IG_USER_ID}/media_publish`, "POST", {
      creation_id: container.id,
    });
    await postFirstComment(pub.id, item.firstComment);
    let isSharedToFeed = null;
    try {
      const info = await graph(`/${pub.id}?fields=id,is_shared_to_feed,permalink`);
      isSharedToFeed = info.is_shared_to_feed ?? null;
    } catch {
      // Optional verification field
    }
    return {
      mediaId: pub.id,
      isTrialReel: Boolean(item.isTrialReel),
      isSharedToFeed,
    };
  }

  // Default: single image
  const container = await graph(`/${IG_USER_ID}/media`, "POST", {
    image_url: item.mediaUrl,
    caption: item.caption || "",
  });
  await waitReady(container.id, 10, 3000);
  const pub = await graph(`/${IG_USER_ID}/media_publish`, "POST", {
    creation_id: container.id,
  });

  // First comment
  await postFirstComment(pub.id, item.firstComment);
  return { mediaId: pub.id };
}

async function main() {
  const queue = JSON.parse(fs.readFileSync(QUEUE_PATH, "utf8"));
  const now = Date.now();
  const windowStart = now - 23 * 60 * 60 * 1000;
  const results = [];
  let changed = false;

  for (const item of queue) {
    if (item.status !== "pending") continue;
    const dueMs = new Date(item.scheduledAt).getTime();
    if (Number.isNaN(dueMs)) continue;
    if (dueMs > now || dueMs < windowStart) continue;

    if (process.env.DRY_RUN === "1") {
      results.push({
        id: item.id,
        due: item.scheduledAt,
        would: item.mediaType,
        isTrialReel: Boolean(item.isTrialReel),
        trialStrategy: item.trialStrategy || null,
      });
      continue;
    }

    try {
      const out = await publish(item);
      item.status = "published";
      item.publishedMediaId = out.mediaId;
      item.publishedAt = new Date().toISOString();
      if (item.isTrialReel) {
        item.publishedAsTrialReel = out.isSharedToFeed === false;
        item.isSharedToFeed = out.isSharedToFeed;
      }
      delete item.lastError;
      changed = true;
      results.push({
        id: item.id,
        status: "published",
        mediaId: out.mediaId,
        isTrialReel: Boolean(item.isTrialReel),
        isSharedToFeed: out.isSharedToFeed ?? null,
      });
    } catch (err) {
      item.attempts = (item.attempts || 0) + 1;
      item.lastError = err.message;
      item.lastAttemptAt = new Date().toISOString();
      if (item.attempts >= MAX_ATTEMPTS) item.status = "failed";
      changed = true;
      results.push({ id: item.id, status: item.status, error: err.message });
    }
  }

  if (changed) {
    fs.writeFileSync(QUEUE_PATH, JSON.stringify(queue, null, 2) + "\n", "utf8");
  }
  console.log(JSON.stringify({ ok: true, processed: results.length, results }, null, 2));
}

main().catch((e) => {
  console.error("FATAL:", e.message);
  process.exit(1);
});