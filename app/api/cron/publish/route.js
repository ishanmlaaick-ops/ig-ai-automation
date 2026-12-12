import { NextResponse } from "next/server";
import { publishInstagramPost } from "@/lib/publisher";
import { getQueue, saveQueue } from "@/lib/storage";

export async function GET(request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization") || "";
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const queue = getQueue();
  const now = Date.now();
  const twentyThreeHoursAgo = now - 23 * 60 * 60 * 1000;
  const results = [];

  for (const item of queue) {
    if (item.status !== "pending") continue;
    const dueMs = new Date(item.scheduledAt).getTime();
    if (Number.isNaN(dueMs) || dueMs > now || dueMs < twentyThreeHoursAgo) continue;

    try {
      const published = await publishInstagramPost({
        mediaType: item.mediaType,
        mediaUrl: item.mediaUrl,
        mediaUrls: item.mediaUrls,
        caption: item.caption,
        firstComment: item.firstComment,
      });
      item.status = "published";
      item.publishedMediaId = published.publishedMediaId;
      item.publishedAt = new Date().toISOString();
      results.push({ id: item.id, status: "published", mediaId: published.publishedMediaId });
    } catch (err) {
      item.status = "failed";
      item.error = err.message;
      results.push({ id: item.id, status: "failed", error: err.message });
    }
  }

  saveQueue(queue);
  return NextResponse.json({ ok: true, processed: results.length, results });
}
