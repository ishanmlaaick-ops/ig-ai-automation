# All-in-One Official Instagram AI Automation & Creator Growth Suite

Built with **Next.js (App Router)**, **Meta's Official Instagram Graph API**, and **Google Gemini API (`@google/genai`, `gemini-2.5-flash`)**, optimized for free 24/7 hosting on **Vercel**.

---

## Features

1. **Official Webhook Security (`/api/webhook`)**
   - `GET`: Handles Meta webhook verification (`hub.mode === "subscribe"`, `hub.verify_token`, `hub.challenge`).
   - `POST`: Verifies `X-Hub-Signature-256` HMAC-SHA256 using `META_APP_SECRET`, responds `200 OK` immediately, and processes events asynchronously via Next.js `after()`.
2. **Context-Aware AI Comment, Mention & DM Engine (`lib/gemini.js`, `lib/instagram.js`)**
   - Auto-matches the viewer's language (**Hindi, Hinglish, Bangla, or English**) naturally.
   - Fetches post/Reel captions before replying to comments.
   - **Comment-to-DM Keyword Funnels** (`config/keyword_funnels.json`): Detects `LINK`, `APP`, `TUTORIAL`, `NOTIFY`, replies publicly, and sends the resource via Meta's official Private Replies API (`comment_id`).
   - **Story & Post Mentions**: Sends warm thank-you DMs for Story tags and contextual replies for `@mentions`.
   - **24-Hour DM Assistant**: Answers DMs using `config/creator_brain.json` (Education, Finance & Tutorials profile) without guessing facts.
3. **AI Auto-Publisher & First-Comment Booster (`/api/publish`, `/api/cron/publish`)**
   - Publishes `REELS`, `IMAGE`, `CAROUSEL`, and `STORIES` from public media URLs.
   - Generates viral hook captions + SEO keywords + engaging **First Comment** posted immediately after upload.
   - `vercel.json` runs `/api/cron/publish` every 15 minutes to auto-publish scheduled posts in `data/queue.json`.
4. **Safe New-Video Alert System (`lib/notify.js`)**
   - Strictly follows Meta's 24-hour messaging window: only notifies users who interacted in the last 24 hours or opted in via `"NOTIFY"`.
5. **AI Reach & 7-Day Video Strategist Planner (`/api/planner`)**
   - Pulls official Instagram Insights (`reach`, `plays`, `shares`, `saved`, `likes`, `comments`) and generates a **7-Day Algorithm-Beating Video Plan** in Hinglish.
6. **Brand Collab Detector, Superfan Tracker & Safety Guardrails (`lib/storage.js`)**
   - Flags sponsorship inquiries as `HIGH_PRIORITY_COLLAB` in the Dashboard (and optionally pings `ALERT_WEBHOOK_URL`).
   - Tracks repeat commenters and Story mentioners in a **Top Superfans Leaderboard**.
   - Enforces self-loop protection (`IG_USER_ID`), spam/hate filtering, and a 3 replies/user/hour rate limit.
7. **Dark-Mode Mobile Admin Dashboard (`/`)**
   - Protected by `ADMIN_PASSWORD` with 4 tabs: **Control & Logs**, **AI Auto-Publisher**, **AI Reach & Planner**, and **Creator Brain & Funnels**.

---

## Meta Developer Portal Setup

1. Create an app at [Meta for Developers](https://developers.facebook.com/) (Type: **Business**).
2. Add **Instagram** (Instagram Graph API) product.
3. Ensure your Instagram account is a **Professional (Creator or Business)** account linked to a Facebook Page.
4. Request/enable these **official permissions**:
   - `instagram_basic`
   - `instagram_manage_comments`
   - `instagram_manage_messages`
   - `instagram_content_publish`
   - `instagram_manage_insights`
5. Under **Webhooks → Instagram**, set:
   - **Callback URL**: `https://your-vercel-app.vercel.app/api/webhook`
   - **Verify Token**: Exact value of `META_VERIFY_TOKEN`
   - Subscribe to fields: `comments`, `mentions`, `messages`.

---

## Local Setup & Build

```bash
cp .env.example .env
# Fill in your keys in .env

npm install
npm run build
npm run start
```

---

## Free 24/7 Vercel Deployment

1. Push this folder to a private GitHub repository.
2. Import the repository in [Vercel](https://vercel.com/).
3. Add all variables from `.env.example` under **Project Settings → Environment Variables**.
4. Deploy! Vercel will automatically configure the `/api/cron/publish` schedule from `vercel.json`.
