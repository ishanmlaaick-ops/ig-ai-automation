import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-3.5-flash-lite";

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY in environment variables");
  }
  return new GoogleGenAI({ apiKey });
}

async function askGemini(prompt, { json = false } = {}) {
  const ai = getClient();
  const config = json ? { responseMimeType: "application/json" } : undefined;
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config,
  });
  const text = (response.text || "").trim();
  if (!json) return text;
  try {
    return JSON.parse(text);
  } catch {
    const cleaned = text.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    return JSON.parse(cleaned);
  }
}

export async function generateCommentReply({
  commentText,
  username,
  postCaption,
  creatorBrain,
}) {
  const prompt = `You are the AI assistant for Instagram creator "${creatorBrain.creator_name || "Creator"}" (${creatorBrain.niche || "Education, Finance & Tutorials"}).

Creator Knowledge Base:
${JSON.stringify(creatorBrain, null, 2)}

Post/Reel Caption:
"${postCaption || "No caption available"}"

Viewer (@${username || "viewer"}) commented:
"${commentText}"

Instructions:
1. AUTO-MATCH the viewer's language and script naturally (Hindi in Devanagari, Hinglish in Roman script, Bangla, or English — whichever the viewer used).
2. Keep the reply short, warm, authentic, and 1-2 lines max (under 180 characters) with 0-2 light emojis.
3. Use the Post Caption and Creator Knowledge Base accurately. Never invent links, prices, or promises not in the knowledge base.
4. Do NOT sound robotic or overly formal. Reply directly as the creator.`;

  return askGemini(prompt);
}

export async function generateDMReply({ messageText, username, creatorBrain }) {
  const prompt = `You are the 24-hour DM assistant for Instagram creator "${creatorBrain.creator_name || "Creator"}" (${creatorBrain.niche || "Education, Finance & Tutorials"}).

Creator Knowledge Base (use ONLY these facts, links, tools, FAQs, and collab details — never guess or invent anything):
${JSON.stringify(creatorBrain, null, 2)}

Viewer (@${username || "viewer"}) sent DM:
"${messageText}"

Instructions:
1. AUTO-MATCH the viewer's language (Hindi, Hinglish, Bangla, or English) naturally.
2. Answer clearly and concisely in 1-3 short sentences.
3. If they ask for a link, tool, or FAQ covered in Creator Knowledge Base, share the exact detail/link.
4. If they ask something not in the knowledge base, politely say you'll check and get back to them without making up facts.`;

  return askGemini(prompt);
}

export async function generateMentionReply({
  mentionText,
  username,
  isStory,
  creatorBrain,
}) {
  const prompt = `You are replying on behalf of Instagram creator "${creatorBrain.creator_name || "Creator"}" (${creatorBrain.niche || "Education, Finance & Tutorials"}).

Creator Tone: ${creatorBrain.tone || "Auto-match viewer language, warm and authentic"}
Event Type: ${isStory ? "Public Story Tag/Mention (send a warm thank-you DM)" : "Post/Comment @mention"}
From: @${username || "creator_fan"}
Text/Context: "${mentionText || "Tagged you!"}"

Instructions:
1. AUTO-MATCH their language if text is present; otherwise default to friendly Hinglish/English.
2. Keep it genuine, appreciative, and 1-2 short lines.
3. Return ONLY the reply text.`;

  return askGemini(prompt);
}

export async function generateNewVideoAlertDM({
  username,
  postCaption,
  mediaType,
  creatorBrain,
}) {
  const prompt = `Write a short, friendly, personalized Instagram DM from creator "${creatorBrain.creator_name || "Creator"}" to @${username || "friend"} letting them know a new ${mediaType || "Reel"} just dropped!

New Post Caption:
"${postCaption || "New Education & Finance breakdown is live!"}"

Instructions:
- Friendly Hinglish/English creator vibe, 1-2 short lines max.
- Mention the topic from the caption naturally so it doesn't feel like spam.
- Return ONLY the DM text.`;

  return askGemini(prompt);
}

export async function generateViralCaptionAndHook({
  topic,
  mediaType,
  creatorBrain,
}) {
  const prompt = `You are a viral Instagram growth strategist for an "${creatorBrain.niche || "Education, Finance & Tutorials"}" creator.

Creator Profile:
${JSON.stringify({ name: creatorBrain.creator_name, niche: creatorBrain.niche, bio: creatorBrain.bio_summary }, null, 2)}

Media Type: ${mediaType || "REELS"}
Video/Post Topic: "${topic}"

Generate a JSON object with:
{
  "hook": "3-second scroll-stopping opening hook line (Hinglish/English)",
  "caption": "High-retention Instagram caption with line breaks, value bullets, CTA to comment a keyword like LINK/TUTORIAL, and 5-7 targeted SEO hashtags",
  "seoKeywords": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5"],
  "firstComment": "Engaging discussion-starter first comment to boost early comments right after publishing"
}`;

  return askGemini(prompt, { json: true });
}

export async function generateSevenDayPlan({ insightsSummary, creatorBrain }) {
  const prompt = `You are an expert Instagram Algorithm & Growth Strategist. Analyze this creator's live Instagram Insights and generate an actionable 7-Day Algorithm-Beating Video Plan in Hinglish.

Creator Brain:
${JSON.stringify(creatorBrain, null, 2)}

Live Instagram Insights & Recent Media Performance:
${JSON.stringify(insightsSummary, null, 2)}

Return a JSON object with this exact structure:
{
  "bestPostingTimes": ["e.g. 7:30 PM IST", "e.g. 12:30 PM IST"],
  "performanceDiagnosis": "2-3 sentences in Hinglish analyzing what is working (saves/shares/plays) and specific fixes for low-performing posts",
  "days": [
    {
      "day": "Day 1",
      "concept": "Viral Reel/Post title in Hinglish",
      "format": "Reel / Carousel",
      "openingHook": "Exact 3-second opening hook",
      "shortScript": "3-4 bullet script / talking points in Hinglish",
      "cta": "Comment keyword or save/share CTA"
    }
  ]
}
Ensure "days" has exactly 7 items (Day 1 to Day 7) tailored to ${creatorBrain.niche || "Education, Finance & Tutorials"}.`;

  return askGemini(prompt, { json: true });
}
