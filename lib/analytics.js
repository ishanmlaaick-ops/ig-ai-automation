import { getAccountInsights, getRecentMediaWithInsights } from "./instagram.js";
import { getTopSuperfans } from "./storage.js";

/**
 * Build Weekly Reach Scorecard & recent media summary from official Instagram Insights API.
 */
export async function buildInsightsSummary() {
  let accountData = { profile: null, insights: [] };
  let recentMedia = [];
  let apiWarning = null;

  try {
    accountData = await getAccountInsights();
    recentMedia = await getRecentMediaWithInsights(10);
  } catch (err) {
    apiWarning = err.message;
  }

  const totalReach = recentMedia.reduce((acc, m) => acc + (m.reach || 0), 0);
  const totalPlays = recentMedia.reduce((acc, m) => acc + (m.plays || 0), 0);
  const totalShares = recentMedia.reduce((acc, m) => acc + (m.shares || 0), 0);
  const totalSaved = recentMedia.reduce((acc, m) => acc + (m.saved || 0), 0);
  const totalLikes = recentMedia.reduce((acc, m) => acc + (m.likes || 0), 0);
  const totalComments = recentMedia.reduce((acc, m) => acc + (m.comments || 0), 0);

  const scorecard = {
    followersCount: accountData.profile?.followers_count ?? 0,
    mediaCount: accountData.profile?.media_count ?? recentMedia.length,
    totalReach,
    totalPlays,
    totalShares,
    totalSaved,
    totalLikes,
    totalComments,
    avgEngagementRate:
      totalReach > 0
        ? Number(
            (
              ((totalLikes + totalComments + totalShares + totalSaved) /
                totalReach) *
              100
            ).toFixed(2)
          )
        : 0,
  };

  return {
    scorecard,
    recentMedia,
    superfans: getTopSuperfans(10),
    apiWarning,
  };
}
