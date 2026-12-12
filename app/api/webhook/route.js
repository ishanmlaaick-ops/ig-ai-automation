import crypto from "crypto";
import { after, NextResponse } from "next/server";
import {
  addCollabLead,
  appendLog,
  checkAndIncrementRateLimit,
  getCreatorBrain,
  getKeywordFunnels,
  getState,
  isBrandCollabInquiry,
  isDuplicateOrSelf,
  isSpamOrToxic,
  recordActiveUser24h,
  trackSuperfan,
} from "@/lib/storage";
import {
  getMediaDetails,
  replyToComment,
  replyToMention,
  sendDirectMessage,
  sendPrivateReply,
} from "@/lib/instagram";
import {
  generateCommentReply,
  generateDMReply,
  generateMentionReply,
} from "@/lib/gemini";
import { sendCollabWebhookAlert } from "@/lib/notify";

function verifyMetaSignature(rawBody, signatureHeader) {
  const appSecret = process.env.META_APP_SECRET;
  if (!appSecret) return false;
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;

  const expectedHash = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex");
  const expectedSig = `sha256=${expectedHash}`;

  const a = Buffer.from(signatureHeader, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Meta Webhook Verification (GET)
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (
    mode === "subscribe" &&
    token &&
    token === process.env.META_VERIFY_TOKEN
  ) {
    return new NextResponse(challenge || "", { status: 200 });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

/**
 * Meta Webhook Event Receiver (POST)
 */
export async function POST(request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyMetaSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Return 200 OK immediately, process events asynchronously via Next.js after()
  after(async () => {
    try {
      await processWebhookPayload(payload);
    } catch (err) {
      appendLog({
        type: "webhook_error",
        status: "error",
        error: err.message,
      });
    }
  });

  return NextResponse.json({ received: true }, { status: 200 });
}

async function processWebhookPayload(payload) {
  const state = getState();
  if (!state.masterEnabled) return;

  const igUserId = process.env.IG_USER_ID;
  const entries = payload.entry || [];
  for (const entry of entries) {
    // Only process events for the configured IG_USER_ID (@yuki_akumai)
    if (igUserId && entry.id && String(entry.id) !== String(igUserId)) {
      continue;
    }
    // 1. Direct Messages & Story Mentions via Messaging Webhook
    for (const msgEvent of entry.messaging || []) {
      await handleMessagingEvent(msgEvent);
    }

    // 2. Comments & Mentions via Changes Webhook
    for (const change of entry.changes || []) {
      if (change.field === "comments") {
        await handleCommentEvent(change.value);
      } else if (change.field === "mentions") {
        await handleMentionEvent(change.value);
      }
    }
  }
}

async function handleCommentEvent(value) {
  const state = getState();
  if (!state.triggers.comments || !value) return;

  const commentId = value.id;
  const text = value.text || "";
  const mediaId = value.media?.id;
  const senderId = value.from?.id;
  const username = value.from?.username || senderId || "viewer";

  if (isDuplicateOrSelf({ eventId: `comment-${commentId}`, senderId })) return;

  if (isSpamOrToxic(text)) {
    appendLog({
      type: "comment_filtered",
      username,
      text,
      status: "ignored_spam_or_toxic",
    });
    return;
  }

  trackSuperfan({ userId: senderId, username, interactionType: "comment" });

  // Check if user opted in with NOTIFY or interacted within 24h
  const upperText = text.trim().toUpperCase();
  const optedInNotify = upperText.includes("NOTIFY");
  recordActiveUser24h({
    userId: senderId,
    username,
    source: "comment",
    optedInNotify,
  });

  if (!checkAndIncrementRateLimit(senderId, 3)) {
    appendLog({
      type: "comment_rate_limited",
      username,
      text,
      status: "skipped_rate_limit",
    });
    return;
  }

  const creatorBrain = getCreatorBrain();

  // Brand Collab Detection
  if (isBrandCollabInquiry(text)) {
    const collabReply =
      creatorBrain.collab_info?.auto_reply_message ||
      "Thanks for reaching out! Please DM or email our team with your campaign details.";
    await replyToComment(commentId, collabReply);
    const lead = addCollabLead({
      source: "comment",
      userId: senderId,
      username,
      mediaId,
      message: text,
      reply: collabReply,
    });
    await sendCollabWebhookAlert(lead);
    appendLog({
      type: "collab_comment",
      username,
      text,
      reply: collabReply,
      tag: "HIGH_PRIORITY_COLLAB",
      status: "replied",
    });
    return;
  }

  // Keyword Funnel Check (LINK, APP, TUTORIAL, NOTIFY, etc.)
  const { funnels = [] } = getKeywordFunnels();
  const matchedFunnel = funnels.find(
    (f) => f.keyword && upperText.includes(f.keyword.toUpperCase())
  );

  if (matchedFunnel) {
    await replyToComment(commentId, matchedFunnel.public_reply);
    await sendPrivateReply(commentId, matchedFunnel.dm_message);
    appendLog({
      type: "keyword_funnel",
      keyword: matchedFunnel.keyword,
      username,
      text,
      reply: `${matchedFunnel.public_reply} | DM: ${matchedFunnel.dm_message}`,
      status: "sent",
    });
    return;
  }

  // Context-Aware Gemini Comment Reply
  const media = await getMediaDetails(mediaId);
  const aiReply = await generateCommentReply({
    commentText: text,
    username,
    postCaption: media?.caption || "",
    creatorBrain,
  });

  if (aiReply) {
    await replyToComment(commentId, aiReply);
    appendLog({
      type: "comment_reply",
      username,
      mediaId,
      text,
      reply: aiReply,
      status: "replied",
    });
  }
}

async function handleMentionEvent(value) {
  const state = getState();
  if (!state.triggers.mentions || !value) return;

  const mediaId = value.media_id;
  const commentId = value.comment_id;
  const senderId = value.sender_id || value.from?.id;
  const username = value.from?.username || senderId || "fan";
  const text = value.text || "";
  const isStory = Boolean(value.story_id || value.media_type === "STORIES");

  if (
    isDuplicateOrSelf({
      eventId: `mention-${mediaId || ""}-${commentId || Date.now()}`,
      senderId,
    })
  ) {
    return;
  }

  trackSuperfan({ userId: senderId, username, interactionType: "mention" });
  recordActiveUser24h({ userId: senderId, username, source: "mention" });

  if (!checkAndIncrementRateLimit(senderId, 3)) return;

  const creatorBrain = getCreatorBrain();
  const replyText = await generateMentionReply({
    mentionText: text,
    username,
    isStory,
    creatorBrain,
  });

  if (isStory && senderId) {
    await sendDirectMessage(senderId, replyText);
  } else if (mediaId) {
    await replyToMention({ mediaId, commentId, message: replyText });
  }

  appendLog({
    type: isStory ? "story_mention" : "post_mention",
    username,
    text,
    reply: replyText,
    status: "replied",
  });
}

async function handleMessagingEvent(msgEvent) {
  const state = getState();
  const message = msgEvent.message;
  if (!message || message.is_echo) return;

  const senderId = msgEvent.sender?.id;
  const messageId = message.mid;
  const text = message.text || "";

  if (isDuplicateOrSelf({ eventId: `dm-${messageId}`, senderId })) return;

  // Story Mention delivered inside messaging webhook attachments
  const storyMentionAttachment = (message.attachments || []).find(
    (att) => att.type === "story_mention"
  );
  if (storyMentionAttachment) {
    if (!state.triggers.mentions) return;
    trackSuperfan({ userId: senderId, username: senderId, interactionType: "mention" });
    recordActiveUser24h({ userId: senderId, username: senderId, source: "story_mention" });
    if (!checkAndIncrementRateLimit(senderId, 3)) return;

    const replyText = await generateMentionReply({
      mentionText: "Mentioned you in their Story",
      username: senderId,
      isStory: true,
      creatorBrain: getCreatorBrain(),
    });
    await sendDirectMessage(senderId, replyText);
    appendLog({
      type: "story_mention_dm",
      username: senderId,
      text: "[Story Mention]",
      reply: replyText,
      status: "replied",
    });
    return;
  }

  if (!state.triggers.dms || !text) return;

  if (isSpamOrToxic(text)) {
    appendLog({
      type: "dm_filtered",
      username: senderId,
      text,
      status: "ignored_spam_or_toxic",
    });
    return;
  }

  trackSuperfan({ userId: senderId, username: senderId, interactionType: "dm" });
  const optedInNotify = text.trim().toUpperCase().includes("NOTIFY");
  recordActiveUser24h({
    userId: senderId,
    username: senderId,
    source: "dm",
    optedInNotify,
  });

  if (!checkAndIncrementRateLimit(senderId, 3)) return;

  const creatorBrain = getCreatorBrain();

  if (isBrandCollabInquiry(text)) {
    const collabReply =
      creatorBrain.collab_info?.auto_reply_message ||
      "Thanks for reaching out regarding a collaboration! Please share your brand details, deliverables, and budget.";
    await sendDirectMessage(senderId, collabReply);
    const lead = addCollabLead({
      source: "dm",
      userId: senderId,
      username: senderId,
      message: text,
      reply: collabReply,
    });
    await sendCollabWebhookAlert(lead);
    appendLog({
      type: "collab_dm",
      username: senderId,
      text,
      reply: collabReply,
      tag: "HIGH_PRIORITY_COLLAB",
      status: "replied",
    });
    return;
  }

  const aiReply = await generateDMReply({
    messageText: text,
    username: senderId,
    creatorBrain,
  });

  if (aiReply) {
    await sendDirectMessage(senderId, aiReply);
    appendLog({
      type: "dm_reply",
      username: senderId,
      text,
      reply: aiReply,
      status: "replied",
    });
  }
}
