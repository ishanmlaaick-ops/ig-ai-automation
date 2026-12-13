import {
  createMediaContainer,
  getContainerStatus,
  postFirstComment,
  publishMediaContainer,
} from "./instagram.js";
import { notifyEligibleUsers } from "./notify.js";
import { appendLog } from "./storage.js";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForContainerReady(containerId, maxAttempts = 10, delayMs = 3000) {
  for (let i = 0; i < maxAttempts; i++) {
    const status = await getContainerStatus(containerId);
    if (status.status_code === "FINISHED") {
      return true;
    }
    if (status.status_code === "ERROR" || status.status_code === "EXPIRED") {
      throw new Error(`Media container failed with status: ${status.status_code}`);
    }
    await sleep(delayMs);
  }
  throw new Error("Media container processing timed out before publishing");
}

/**
 * Publish a post (REELS, IMAGE, STORIES, or CAROUSEL) to Instagram via Graph API,
 * post the engaging First Comment, and trigger Safe New-Video Alerts.
 */
export async function publishInstagramPost({
  mediaType = "REELS",
  mediaUrl,
  mediaUrls = [],
  caption = "",
  firstComment = "",
  isTrialReel = false,
  trialStrategy = "SS_PERFORMANCE",
}) {
  let creationId;

  if (mediaType === "CAROUSEL") {
    const urls = mediaUrls.length > 0 ? mediaUrls : (mediaUrl || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (urls.length < 2) {
      throw new Error("Carousel requires at least 2 media URLs");
    }
    const childIds = [];
    for (const url of urls) {
      const child = await createMediaContainer({
        mediaType: "IMAGE",
        mediaUrl: url,
        isCarouselItem: true,
      });
      await waitForContainerReady(child.id, 6, 2000);
      childIds.push(child.id);
    }
    const carouselContainer = await createMediaContainer({
      mediaType: "CAROUSEL",
      children: childIds,
      caption,
    });
    await waitForContainerReady(carouselContainer.id, 6, 2000);
    creationId = carouselContainer.id;
  } else {
    if (!mediaUrl) {
      throw new Error("mediaUrl is required");
    }
    const container = await createMediaContainer({
      mediaType,
      mediaUrl,
      caption,
      isTrialReel,
      trialStrategy,
    });
    await waitForContainerReady(container.id, 10, 3000);
    creationId = container.id;
  }

  const published = await publishMediaContainer(creationId);
  const publishedMediaId = published.id;

  let firstCommentResult = null;
  if (firstComment && mediaType !== "STORIES") {
    try {
      firstCommentResult = await postFirstComment(publishedMediaId, firstComment);
    } catch (err) {
      firstCommentResult = { error: err.message };
    }
  }

  const notifyResult = await notifyEligibleUsers({
    postCaption: caption,
    mediaType,
    mediaId: publishedMediaId,
  });

  appendLog({
    type: "auto_publish",
    mediaType,
    mediaId: publishedMediaId,
    caption: caption.slice(0, 120),
    firstComment: firstComment || null,
    notifiedCount: notifyResult.sent || 0,
    status: "published",
  });

  return {
    publishedMediaId,
    firstCommentResult,
    notifyResult,
  };
}
