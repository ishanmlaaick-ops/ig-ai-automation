#!/usr/bin/env node
// Auto-replies to new comments on recent posts (last 3 days), skipping our
// own comments, spam/toxic text, and any comment that already has our reply.
// Runs 24/7 from the GitHub Actions workflow.

import fs from "node:fs";

const TOKEN = process.env.IG_ACCESS_TOKEN;
const IG_USER_ID = process.env.IG_USER_ID || "17841445868125781";
const ME = "yuki_akumai";
const BASE = "https://graph.facebook.com/v21.0";
const MAX_REPLIES_PER_RUN = 25;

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

const SPAM = [
  /promote\s+it/i, /dm\s+for\s+promo/i, /send\s+pic/i, /crypto\s+investment/i,
  /guaranteed\s+returns/i, /whatsapp\s+me/i, /sugar\s+daddy/i, /follow\s+for\s+follow/i,
  /f4f/i, /check\s+my\s+(bio|page)/i, /free\s+followers/i, /loan\s+approved/i,
];
const TOXIC = [/\b(idiot|stupid|scammer|fraud|chutiya|mc|bc|bhenchod|madarchod)\b/i];

function isSpamOrToxic(text) {
  if (!text) return true;
  const t = String(text).toLowerCase();
  return SPAM.some((rx) => rx.test(t)) || TOXIC.some((rx) => rx.test(t));
}

const THANKS = [
  "Thank you! 🙏❤️",
  "Shukriya! Aapka support means a lot ❤️",
  "Thanks bhai! 🔥 Aise hi support karte raho 💪",
  "Pyaar ke liye shukriya ❤️",
  "Thank you! Save & share kar dena 🙌",
  "Shukriya! 💪 Ye motivation aage bhi milti rahegi 🔥",
];

function pickReply(comment) {
  const t = (comment.text || "").toLowerCase();
  const seed = [...String(comment.id)].reduce((a, c) => a + c.charCodeAt(0), 0);
  if (/monday|kal se|next week|tomorrow se/.test(t)) {
    return "Haha Monday ka wada yaad rakhna! 😄 Aaj hi 5-minute rule se shuru karo — kal se nahi 💪";
  }
  if (t.includes("?") || /kaise|how|what|why|kya/.test(t)) {
    return "Great question! Iska detail agli post mein aa raha hai — follow karke rakhna 🔥";
  }
  if (/part\s*2|part2/.test(t)) {
    return "Part 2 aa raha hai! 🔥 Aapka support hi isse possible banata hai ❤️";
  }
  return THANKS[seed % THANKS.length];
}

async function main() {
  const media = await graph(
    `/${IG_USER_ID}/media?fields=id,timestamp&limit=25`
  );
  const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
  const recent = media.data.filter(
    (m) => new Date(m.timestamp).getTime() >= cutoff
  );

  let replied = 0;
  const log = [];

  for (const m of recent) {
    if (replied >= MAX_REPLIES_PER_RUN) break;
    let comments;
    try {
      comments = await graph(
        `/${m.id}/comments?fields=id,text,username,timestamp,replies{username}&limit=100`
      );
    } catch {
      continue;
    }
    for (const c of comments.data) {
      if (replied >= MAX_REPLIES_PER_RUN) break;
      if (c.username === ME) continue;
      const hasOurReply = (c.replies?.data || []).some((r) => r.username === ME);
      if (hasOurReply) continue;
      if (isSpamOrToxic(c.text)) continue;
      // only reply to comments younger than 48h
      if (c.timestamp && Date.now() - new Date(c.timestamp).getTime() > 48 * 3600 * 1000) continue;

      try {
        await graph(`/${c.id}/replies`, "POST", { message: pickReply(c) });
        replied++;
        log.push({ media: m.id, comment: c.id, user: c.username });
        await sleep(1200);
      } catch (e) {
        console.warn(`reply failed for ${c.id}: ${e.message}`);
      }
    }
  }

  const out = { ok: true, replied, log };
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error("FATAL:", e.message);
  process.exit(1);
});