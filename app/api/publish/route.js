import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/auth";
import { generateViralCaptionAndHook } from "@/lib/gemini";
import { publishInstagramPost } from "@/lib/publisher";
import { getCreatorBrain, getQueue, saveQueue } from "@/lib/storage";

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

  if (action === "generate_caption") {
    try {
      const result = await generateViralCaptionAndHook({
        topic: body.topic || "Education & Personal Finance tips",
        mediaType: body.mediaType || "REELS",
        creatorBrain: getCreatorBrain(),
      });
      return NextResponse.json({ ok: true, generated: result });
    } catch (err) {
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
  }

  if (action === "publish_now") {
    try {
      const result = await publishInstagramPost({
        mediaType: body.mediaType || "REELS",
        mediaUrl: body.mediaUrl,
        mediaUrls: body.mediaUrls || [],
        caption: body.caption || "",
        firstComment: body.firstComment || "",
      });
      return NextResponse.json({ ok: true, result });
    } catch (err) {
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
  }

  if (action === "schedule") {
    if (!body.mediaUrl && !(body.mediaUrls || []).length) {
      return NextResponse.json(
        { error: "mediaUrl is required to schedule a post" },
        { status: 400 }
      );
    }
    const queue = getQueue();
    const item = {
      id: `post-${Date.now()}`,
      mediaType: body.mediaType || "REELS",
      mediaUrl: body.mediaUrl || "",
      mediaUrls: body.mediaUrls || [],
      caption: body.caption || "",
      firstComment: body.firstComment || "",
      scheduledAt: body.scheduledAt || new Date().toISOString(),
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    const updated = [item, ...queue];
    saveQueue(updated);
    return NextResponse.json({ ok: true, queue: updated, item });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
