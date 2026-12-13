function getGraphBase(token) {
  return token && token.startsWith("IGAA")
    ? "https://graph.instagram.com/v21.0"
    : "https://graph.facebook.com/v21.0";
}

function getCreds() {
  const token = process.env.IG_ACCESS_TOKEN;
  const igUserId = process.env.IG_USER_ID;
  if (!token || !igUserId) {
    throw new Error("Missing IG_ACCESS_TOKEN or IG_USER_ID in environment variables");
  }
  return { token, igUserId };
}

async function graphFetch(endpoint, options = {}) {
  const { token } = getCreds();
  const base = getGraphBase(token);
  const separator = endpoint.includes("?") ? "&" : "?";
  const url = `${base}${endpoint}${separator}access_token=${encodeURIComponent(token)}`;

  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const errMsg = data?.error?.message || `Instagram API error (${res.status})`;
    throw new Error(errMsg);
  }
  return data;
}

export async function getMediaDetails(mediaId) {
  if (!mediaId) return null;
  try {
    return await graphFetch(
      `/${mediaId}?fields=id,caption,media_type,media_url,permalink,timestamp`
    );
  } catch {
    return null;
  }
}

export async function replyToComment(commentId, message) {
  return graphFetch(`/${commentId}/replies`, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

/**
 * Meta Official Private Replies API: sends a DM triggered by a comment_id.
 */
export async function sendPrivateReply(commentId, message) {
  const { igUserId } = getCreds();
  return graphFetch(`/${igUserId}/messages`, {
    method: "POST",
    body: JSON.stringify({
      recipient: { comment_id: commentId },
      message: { text: message },
    }),
  });
}

/**
 * Send a standard DM within the 24-hour messaging window.
 */
export async function sendDirectMessage(recipientId, message) {
  const { igUserId } = getCreds();
  return graphFetch(`/${igUserId}/messages`, {
    method: "POST",
    body: JSON.stringify({
      recipient: { id: recipientId },
      message: { text: message },
    }),
  });
}

/**
 * Reply to a post/comment @mention via Instagram Mentions API.
 */
export async function replyToMention({ mediaId, commentId, message }) {
  const { igUserId } = getCreds();
  return graphFetch(`/${igUserId}/mentions`, {
    method: "POST",
    body: JSON.stringify({
      media_id: mediaId,
      ...(commentId ? { comment_id: commentId } : {}),
      message,
    }),
  });
}

export async function postFirstComment(mediaId, message) {
  return graphFetch(`/${mediaId}/comments`, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

/**
 * Create a media container for REELS, IMAGE, STORIES, or CAROUSEL_ITEM.
 */
export async function createMediaContainer({
  mediaType = "REELS",
  mediaUrl,
  caption = "",
  isCarouselItem = false,
  children = [],
  isTrialReel = false,
  trialStrategy = "SS_PERFORMANCE",
}) {
  const { igUserId } = getCreds();
  const payload = {};

  if (mediaType === "CAROUSEL") {
    payload.media_type = "CAROUSEL";
    payload.children = children.join(",");
    if (caption) payload.caption = caption;
  } else if (mediaType === "REELS") {
    payload.media_type = "REELS";
    payload.video_url = mediaUrl;
    if (caption) payload.caption = caption;
    if (isTrialReel) {
      payload.trial_params = {
        graduation_strategy: trialStrategy || "SS_PERFORMANCE",
      };
    }
  } else if (mediaType === "STORIES") {
    payload.media_type = "STORIES";
    const isVideo = /\.(mp4|mov|m4v)(\?|$)/i.test(mediaUrl || "");
    if (isVideo) {
      payload.video_url = mediaUrl;
    } else {
      payload.image_url = mediaUrl;
    }
  } else {
    // IMAGE
    payload.image_url = mediaUrl;
    if (isCarouselItem) {
      payload.is_carousel_item = true;
    } else if (caption) {
      payload.caption = caption;
    }
  }

  return graphFetch(`/${igUserId}/media`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getContainerStatus(containerId) {
  return graphFetch(`/${containerId}?fields=status_code,status`);
}

export async function publishMediaContainer(creationId) {
  const { igUserId } = getCreds();
  return graphFetch(`/${igUserId}/media_publish`, {
    method: "POST",
    body: JSON.stringify({ creation_id: creationId }),
  });
}

/**
 * Pull account-level insights for the last 7 days.
 */
export async function getAccountInsights() {
  const { igUserId } = getCreds();
  try {
    const profile = await graphFetch(
      `/${igUserId}?fields=id,username,followers_count,media_count`
    );
    let insights = [];
    try {
      const res = await graphFetch(
        `/${igUserId}/insights?metric=reach,profile_views,accounts_engaged&period=day`
      );
      insights = res.data || [];
    } catch {
      // Some accounts with <100 followers or missing metrics may return partial insights
    }
    return { profile, insights };
  } catch (err) {
    return { profile: null, insights: [], error: err.message };
  }
}

/**
 * Pull recent media and per-media insights (reach, plays, shares, saved, likes, comments).
 */
export async function getRecentMediaWithInsights(limit = 12) {
  const { igUserId } = getCreds();
  const list = await graphFetch(
    `/${igUserId}/media?fields=id,caption,media_type,media_product_type,timestamp,like_count,comments_count,permalink&limit=${limit}`
  );
  const items = list.data || [];

  const enriched = await Promise.all(
    items.map(async (item) => {
      const metrics =
        item.media_product_type === "REELS"
          ? "reach,plays,shares,saved,likes,comments"
          : "reach,shares,saved,likes,comments";
      let insightMap = {};
      try {
        const ins = await graphFetch(`/${item.id}/insights?metric=${metrics}`);
        for (const m of ins.data || []) {
          insightMap[m.name] = m.values?.[0]?.value ?? 0;
        }
      } catch {
        // Fallback to basic counts if media insight is unavailable
      }
      return {
        id: item.id,
        caption: item.caption || "",
        media_type: item.media_product_type || item.media_type,
        timestamp: item.timestamp,
        permalink: item.permalink,
        likes: insightMap.likes ?? item.like_count ?? 0,
        comments: insightMap.comments ?? item.comments_count ?? 0,
        reach: insightMap.reach ?? 0,
        plays: insightMap.plays ?? 0,
        shares: insightMap.shares ?? 0,
        saved: insightMap.saved ?? 0,
      };
    })
  );

  return enriched;
}
