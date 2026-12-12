import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/auth";
import {
  getCreatorBrain,
  getKeywordFunnels,
  getQueue,
  getState,
  getTopSuperfans,
  saveCreatorBrain,
  saveKeywordFunnels,
  saveQueue,
  saveState,
  updateSettings,
} from "@/lib/storage";

export async function GET(request) {
  const auth = verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  const state = getState();
  return NextResponse.json({
    settings: {
      masterEnabled: state.masterEnabled,
      triggers: state.triggers,
    },
    logs: state.logs,
    collabLeads: state.collabLeads,
    superfans: getTopSuperfans(10),
    queue: getQueue(),
    creatorBrain: getCreatorBrain(),
    keywordFunnels: getKeywordFunnels(),
    envStatus: {
      igConfigured: Boolean(process.env.IG_ACCESS_TOKEN && process.env.IG_USER_ID),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      webhookSecretConfigured: Boolean(
        process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN
      ),
      alertWebhookConfigured: Boolean(process.env.ALERT_WEBHOOK_URL),
    },
  });
}

export async function POST(request) {
  const auth = verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { action } = body;

  if (action === "verify_auth") {
    return NextResponse.json({ ok: true });
  }

  if (action === "toggle_settings") {
    const updated = updateSettings({
      masterEnabled: body.masterEnabled,
      triggers: body.triggers,
    });
    return NextResponse.json({
      ok: true,
      settings: {
        masterEnabled: updated.masterEnabled,
        triggers: updated.triggers,
      },
    });
  }

  if (action === "save_brain") {
    if (!body.creatorBrain || typeof body.creatorBrain !== "object") {
      return NextResponse.json({ error: "Invalid creatorBrain" }, { status: 400 });
    }
    const saved = saveCreatorBrain(body.creatorBrain);
    return NextResponse.json({ ok: true, creatorBrain: saved });
  }

  if (action === "save_funnels") {
    if (!body.keywordFunnels || !Array.isArray(body.keywordFunnels.funnels)) {
      return NextResponse.json({ error: "Invalid keywordFunnels" }, { status: 400 });
    }
    const saved = saveKeywordFunnels(body.keywordFunnels);
    return NextResponse.json({ ok: true, keywordFunnels: saved });
  }

  if (action === "delete_queue_item") {
    const queue = getQueue().filter((item) => item.id !== body.id);
    saveQueue(queue);
    return NextResponse.json({ ok: true, queue });
  }

  if (action === "clear_logs") {
    const state = getState();
    state.logs = [];
    saveState(state);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
