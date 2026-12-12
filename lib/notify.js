import {
  appendLog,
  getCreatorBrain,
  getEligibleNotifyUsers,
  getState,
} from "./storage.js";
import { sendDirectMessage } from "./instagram.js";
import { generateNewVideoAlertDM } from "./gemini.js";

/**
 * Safe New-Video Alert System:
 * Sends personalized Gemini AI DMs ONLY to users who interacted within the last 24h
 * or opted in via the "NOTIFY" keyword funnel.
 */
export async function notifyEligibleUsers({ postCaption, mediaType, mediaId }) {
  const state = getState();
  if (!state.masterEnabled || !state.triggers.newVideoAlerts) {
    return { sent: 0, skipped: "New-Video Alerts disabled" };
  }

  const eligible = getEligibleNotifyUsers();
  if (eligible.length === 0) {
    return { sent: 0, skipped: "No 24h-active or NOTIFY opt-in users" };
  }

  const creatorBrain = getCreatorBrain();
  let sent = 0;
  const errors = [];

  for (const user of eligible.slice(0, 25)) {
    try {
      const dmText = await generateNewVideoAlertDM({
        username: user.username,
        postCaption,
        mediaType,
        creatorBrain,
      });
      await sendDirectMessage(user.userId, dmText);
      sent += 1;
      appendLog({
        type: "new_video_alert",
        userId: user.userId,
        username: user.username,
        mediaId,
        reply: dmText,
        status: "sent",
      });
    } catch (err) {
      errors.push({ userId: user.userId, error: err.message });
    }
  }

  return { sent, eligibleCount: eligible.length, errors };
}

/**
 * Optional webhook alert (Discord / Telegram / custom URL) for HIGH_PRIORITY_COLLAB leads.
 */
export async function sendCollabWebhookAlert(lead) {
  const webhookUrl = process.env.ALERT_WEBHOOK_URL;
  if (!webhookUrl) return { sent: false, reason: "ALERT_WEBHOOK_URL not set" };

  try {
    const text = `🚨 **HIGH_PRIORITY_COLLAB** on Instagram!\n• From: @${lead.username || lead.userId}\n• Source: ${lead.source}\n• Message: "${lead.message}"\n• Auto-Reply Sent: "${lead.reply}"`;

    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: text,
        text,
      }),
    });
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err.message };
  }
}
