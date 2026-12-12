"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Award,
  Brain,
  CalendarClock,
  CheckCircle2,
  Flame,
  Lock,
  LogOut,
  MessageSquare,
  Power,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";

const cardStyle = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: "14px",
  padding: "16px",
  marginBottom: "14px",
};

const btnPrimary = {
  background: "linear-gradient(135deg, var(--accent), var(--accent-2))",
  color: "#fff",
};

const btnSecondary = {
  background: "var(--surface-2)",
  border: "1px solid var(--border)",
  color: "var(--text)",
};

export default function DashboardPage() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [authError, setAuthError] = useState("");
  const [activeTab, setActiveTab] = useState("control");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState("");

  // Dashboard state
  const [settings, setSettings] = useState({
    masterEnabled: true,
    triggers: { comments: true, mentions: true, dms: true, newVideoAlerts: true },
  });
  const [logs, setLogs] = useState([]);
  const [collabLeads, setCollabLeads] = useState([]);
  const [superfans, setSuperfans] = useState([]);
  const [queue, setQueue] = useState([]);
  const [envStatus, setEnvStatus] = useState({});

  // Publisher state
  const [mediaType, setMediaType] = useState("REELS");
  const [mediaUrl, setMediaUrl] = useState("");
  const [topic, setTopic] = useState("");
  const [caption, setCaption] = useState("");
  const [firstComment, setFirstComment] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [pubBusy, setPubBusy] = useState(false);

  // Planner state
  const [scorecard, setScorecard] = useState(null);
  const [apiWarning, setApiWarning] = useState("");
  const [plan, setPlan] = useState(null);
  const [planBusy, setPlanBusy] = useState(false);

  // Brain & Funnels state
  const [brainText, setBrainText] = useState("");
  const [funnelsText, setFunnelsText] = useState("");

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const apiFetch = useCallback(
    async (url, options = {}, overridePassword) => {
      const pwd = overridePassword ?? password;
      const res = await fetch(url, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": pwd,
          ...(options.headers || {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data;
    },
    [password]
  );

  const loadDashboard = useCallback(
    async (pwd) => {
      setLoading(true);
      try {
        const data = await apiFetch("/api/admin", {}, pwd);
        setSettings(data.settings);
        setLogs(data.logs || []);
        setCollabLeads(data.collabLeads || []);
        setSuperfans(data.superfans || []);
        setQueue(data.queue || []);
        setEnvStatus(data.envStatus || {});
        setBrainText(JSON.stringify(data.creatorBrain || {}, null, 2));
        setFunnelsText(JSON.stringify(data.keywordFunnels || { funnels: [] }, null, 2));
        setAuthed(true);
        setAuthError("");
      } catch (err) {
        setAuthError(err.message);
        setAuthed(false);
      } finally {
        setLoading(false);
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("ig_admin_pwd") : "";
    if (saved) {
      setPassword(saved);
      loadDashboard(saved);
    }
  }, [loadDashboard]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!password) return;
    localStorage.setItem("ig_admin_pwd", password);
    await loadDashboard(password);
  };

  const handleLogout = () => {
    localStorage.removeItem("ig_admin_pwd");
    setAuthed(false);
    setPassword("");
  };

  const toggleSetting = async (patch) => {
    try {
      const data = await apiFetch("/api/admin", {
        method: "POST",
        body: JSON.stringify({ action: "toggle_settings", ...patch }),
      });
      setSettings(data.settings);
      showToast("Settings updated");
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleClearLogs = async () => {
    try {
      await apiFetch("/api/admin", {
        method: "POST",
        body: JSON.stringify({ action: "clear_logs" }),
      });
      setLogs([]);
      showToast("Logs cleared");
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleGenerateCaption = async () => {
    if (!topic.trim()) return showToast("Enter a video topic first");
    setPubBusy(true);
    try {
      const data = await apiFetch("/api/publish", {
        method: "POST",
        body: JSON.stringify({
          action: "generate_caption",
          topic,
          mediaType,
        }),
      });
      const gen = data.generated || {};
      const fullCaption = gen.hook
        ? `${gen.hook}\n\n${gen.caption || ""}`
        : gen.caption || "";
      setCaption(fullCaption);
      setFirstComment(gen.firstComment || "");
      showToast("Viral caption & first comment generated!");
    } catch (err) {
      showToast(err.message);
    } finally {
      setPubBusy(false);
    }
  };

  const handlePublish = async (mode) => {
    if (!mediaUrl.trim()) return showToast("Paste a public media URL first");
    setPubBusy(true);
    try {
      if (mode === "now") {
        await apiFetch("/api/publish", {
          method: "POST",
          body: JSON.stringify({
            action: "publish_now",
            mediaType,
            mediaUrl,
            caption,
            firstComment,
          }),
        });
        showToast("Published to Instagram + First Comment posted!");
      } else {
        const data = await apiFetch("/api/publish", {
          method: "POST",
          body: JSON.stringify({
            action: "schedule",
            mediaType,
            mediaUrl,
            caption,
            firstComment,
            scheduledAt: scheduledAt || new Date().toISOString(),
          }),
        });
        setQueue(data.queue || []);
        showToast("Added to Auto-Publish Queue!");
      }
      loadDashboard();
    } catch (err) {
      showToast(err.message);
    } finally {
      setPubBusy(false);
    }
  };

  const handleDeleteQueueItem = async (id) => {
    try {
      const data = await apiFetch("/api/admin", {
        method: "POST",
        body: JSON.stringify({ action: "delete_queue_item", id }),
      });
      setQueue(data.queue || []);
      showToast("Removed from queue");
    } catch (err) {
      showToast(err.message);
    }
  };

  const loadInsightsOnly = async () => {
    setPlanBusy(true);
    try {
      const data = await apiFetch("/api/planner");
      setScorecard(data.scorecard);
      setSuperfans(data.superfans || []);
      setApiWarning(data.apiWarning || "");
    } catch (err) {
      showToast(err.message);
    } finally {
      setPlanBusy(false);
    }
  };

  const handleGeneratePlan = async () => {
    setPlanBusy(true);
    try {
      const data = await apiFetch("/api/planner", { method: "POST" });
      setPlan(data.plan);
      setScorecard(data.summary?.scorecard || null);
      setSuperfans(data.summary?.superfans || []);
      setApiWarning(data.summary?.apiWarning || "");
      showToast("7-Day Video Plan ready!");
    } catch (err) {
      showToast(err.message);
    } finally {
      setPlanBusy(false);
    }
  };

  const handleSaveBrain = async () => {
    try {
      const parsed = JSON.parse(brainText);
      await apiFetch("/api/admin", {
        method: "POST",
        body: JSON.stringify({ action: "save_brain", creatorBrain: parsed }),
      });
      showToast("creator_brain.json saved!");
    } catch (err) {
      showToast(`JSON Error: ${err.message}`);
    }
  };

  const handleSaveFunnels = async () => {
    try {
      const parsed = JSON.parse(funnelsText);
      await apiFetch("/api/admin", {
        method: "POST",
        body: JSON.stringify({ action: "save_funnels", keywordFunnels: parsed }),
      });
      showToast("keyword_funnels.json saved!");
    } catch (err) {
      showToast(`JSON Error: ${err.message}`);
    }
  };

  if (!authed) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px",
        }}
      >
        <form onSubmit={handleLogin} style={{ ...cardStyle, maxWidth: "380px", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
            <Lock size={20} color="var(--accent)" />
            <h1 style={{ fontSize: "18px" }}>IG AI Automation Suite</h1>
          </div>
          <p style={{ color: "var(--muted)", fontSize: "13px", marginBottom: "14px" }}>
            Enter your <code>ADMIN_PASSWORD</code> to unlock the 24/7 Creator Control Center.
          </p>
          <input
            type="password"
            placeholder="Admin Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{ marginBottom: "12px" }}
          />
          {authError && (
            <p style={{ color: "var(--red)", fontSize: "13px", marginBottom: "10px" }}>
              {authError}
            </p>
          )}
          <button type="submit" style={{ ...btnPrimary, width: "100%" }} disabled={loading}>
            {loading ? "Checking..." : "Unlock Dashboard"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <div style={{ maxWidth: "780px", margin: "0 auto", padding: "14px 14px 80px" }}>
      {/* Header */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "14px",
        }}
      >
        <div>
          <h1 style={{ fontSize: "18px", fontWeight: 700 }}>IG AI Suite 24/7</h1>
          <p style={{ fontSize: "12px", color: "var(--muted)" }}>
            Official Graph API • Gemini 2.5 Flash
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button onClick={() => loadDashboard()} style={btnSecondary} title="Refresh">
            <RefreshCw size={16} />
          </button>
          <button onClick={handleLogout} style={btnSecondary} title="Logout">
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: "74px",
            left: "50%",
            transform: "translateX(-50%)",
            background: "var(--surface-2)",
            border: "1px solid var(--accent)",
            padding: "10px 16px",
            borderRadius: "999px",
            fontSize: "13px",
            zIndex: 50,
          }}
        >
          {toast}
        </div>
      )}

      {/* TAB 1: LIVE CONTROL & LOGS */}
      {activeTab === "control" && (
        <section>
          <div style={cardStyle}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "12px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Power
                  size={18}
                  color={settings.masterEnabled ? "var(--green)" : "var(--red)"}
                />
                <strong>Master Automation</strong>
              </div>
              <button
                onClick={() =>
                  toggleSetting({ masterEnabled: !settings.masterEnabled })
                }
                style={{
                  background: settings.masterEnabled ? "var(--green)" : "var(--surface-2)",
                  color: settings.masterEnabled ? "#000" : "var(--text)",
                  padding: "6px 14px",
                  fontSize: "13px",
                }}
              >
                {settings.masterEnabled ? "ON" : "OFF"}
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              {[
                { key: "comments", label: "Comments & Funnels" },
                { key: "mentions", label: "Story & Post Mentions" },
                { key: "dms", label: "24h DM Assistant" },
                { key: "newVideoAlerts", label: "New-Video Alerts" },
              ].map((t) => {
                const active = settings.triggers?.[t.key];
                return (
                  <button
                    key={t.key}
                    onClick={() =>
                      toggleSetting({ triggers: { [t.key]: !active } })
                    }
                    style={{
                      ...btnSecondary,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: "12px",
                      borderColor: active ? "var(--accent)" : "var(--border)",
                    }}
                  >
                    <span>{t.label}</span>
                    <span style={{ color: active ? "var(--green)" : "var(--muted)" }}>
                      {active ? "ON" : "OFF"}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Env Readiness Pills */}
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "6px",
                marginTop: "12px",
                fontSize: "11px",
              }}
            >
              {[
                { label: "IG API", ok: envStatus.igConfigured },
                { label: "Gemini AI", ok: envStatus.geminiConfigured },
                { label: "Meta Webhook", ok: envStatus.webhookSecretConfigured },
                { label: "Collab Alert URL", ok: envStatus.alertWebhookConfigured },
              ].map((b) => (
                <span
                  key={b.label}
                  style={{
                    padding: "3px 8px",
                    borderRadius: "999px",
                    background: "var(--bg)",
                    border: `1px solid ${b.ok ? "var(--green)" : "var(--border)"}`,
                    color: b.ok ? "var(--green)" : "var(--muted)",
                  }}
                >
                  {b.ok ? "●" : "○"} {b.label}
                </span>
              ))}
            </div>
          </div>

          {/* Highlighted Brand Collab Leads */}
          <div style={{ ...cardStyle, borderColor: "var(--amber)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
              <Flame size={18} color="var(--amber)" />
              <strong>Brand Collab Leads ({collabLeads.length})</strong>
            </div>
            {collabLeads.length === 0 ? (
              <p style={{ fontSize: "13px", color: "var(--muted)" }}>
                No sponsorship or collab inquiries detected yet.
              </p>
            ) : (
              collabLeads.slice(0, 8).map((lead) => (
                <div
                  key={lead.id}
                  style={{
                    background: "var(--bg)",
                    border: "1px solid var(--border)",
                    borderRadius: "10px",
                    padding: "10px",
                    marginBottom: "8px",
                    fontSize: "13px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                    <span style={{ color: "var(--amber)", fontWeight: 700 }}>
                      HIGH_PRIORITY_COLLAB • @{lead.username}
                    </span>
                    <span style={{ color: "var(--muted)", fontSize: "11px" }}>
                      {lead.source}
                    </span>
                  </div>
                  <p style={{ marginBottom: "4px" }}>"{lead.message}"</p>
                  <p style={{ color: "var(--muted)", fontSize: "12px" }}>
                    Auto-replied: {lead.reply}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Recent AI Reply Logs */}
          <div style={cardStyle}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "10px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Activity size={18} color="var(--accent)" />
                <strong>Recent Activity Logs ({logs.length})</strong>
              </div>
              {logs.length > 0 && (
                <button
                  onClick={handleClearLogs}
                  style={{ ...btnSecondary, padding: "4px 10px", fontSize: "12px" }}
                >
                  Clear
                </button>
              )}
            </div>

            {logs.length === 0 ? (
              <p style={{ fontSize: "13px", color: "var(--muted)" }}>
                Waiting for webhook events (comments, DMs, mentions)...
              </p>
            ) : (
              logs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  style={{
                    background: "var(--bg)",
                    border: "1px solid var(--border)",
                    borderRadius: "10px",
                    padding: "10px",
                    marginBottom: "8px",
                    fontSize: "12px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                    <span style={{ color: "var(--accent)", fontWeight: 600 }}>
                      {log.type} {log.username ? `• @${log.username}` : ""}
                    </span>
                    <span style={{ color: "var(--muted)" }}>
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  {log.text && <p style={{ marginBottom: "3px" }}>In: {log.text}</p>}
                  {log.reply && <p style={{ color: "var(--green)" }}>Out: {log.reply}</p>}
                  {log.error && <p style={{ color: "var(--red)" }}>Err: {log.error}</p>}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB 2: AI AUTO-PUBLISHER */}
      {activeTab === "publisher" && (
        <section>
          <div style={cardStyle}>
            <h2 style={{ fontSize: "16px", marginBottom: "12px" }}>AI Auto-Publisher</h2>

            <label style={{ fontSize: "12px", color: "var(--muted)" }}>Media Type</label>
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value)}
              style={{ marginBottom: "10px", marginTop: "4px" }}
            >
              <option value="REELS">Reel (Video URL)</option>
              <option value="IMAGE">Single Image</option>
              <option value="CAROUSEL">Carousel (Comma-separated Image URLs)</option>
              <option value="STORIES">Story (Image/Video URL)</option>
            </select>

            <label style={{ fontSize: "12px", color: "var(--muted)" }}>
              Public Media URL
            </label>
            <input
              placeholder="https://your-cdn.com/reel.mp4"
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              style={{ marginBottom: "10px", marginTop: "4px" }}
            />

            <label style={{ fontSize: "12px", color: "var(--muted)" }}>
              Video / Post Topic (for Gemini AI)
            </label>
            <div style={{ display: "flex", gap: "8px", marginTop: "4px", marginBottom: "10px" }}>
              <input
                placeholder="e.g. 3 SIP mistakes beginners make in 2026"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              />
              <button
                onClick={handleGenerateCaption}
                disabled={pubBusy}
                style={{ ...btnPrimary, whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "6px" }}
              >
                <Sparkles size={15} />
                {pubBusy ? "..." : "Generate"}
              </button>
            </div>

            <label style={{ fontSize: "12px", color: "var(--muted)" }}>Caption & Hook</label>
            <textarea
              rows={5}
              placeholder="Generated viral caption & hashtags..."
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              style={{ marginBottom: "10px", marginTop: "4px" }}
            />

            <label style={{ fontSize: "12px", color: "var(--muted)" }}>
              First Comment Booster (posted immediately after upload)
            </label>
            <input
              placeholder="e.g. Comment 'LINK' for the free SIP calculator!"
              value={firstComment}
              onChange={(e) => setFirstComment(e.target.value)}
              style={{ marginBottom: "10px", marginTop: "4px" }}
            />

            <label style={{ fontSize: "12px", color: "var(--muted)" }}>
              Schedule Time (optional, for Queue)
            </label>
            <input
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              style={{ marginBottom: "12px", marginTop: "4px" }}
            />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <button
                onClick={() => handlePublish("now")}
                disabled={pubBusy}
                style={{ ...btnPrimary, display: "flex", justifyContent: "center", alignItems: "center", gap: "6px" }}
              >
                <Send size={15} /> Publish Now
              </button>
              <button
                onClick={() => handlePublish("schedule")}
                disabled={pubBusy}
                style={{ ...btnSecondary, display: "flex", justifyContent: "center", alignItems: "center", gap: "6px" }}
              >
                <CalendarClock size={15} /> Schedule
              </button>
            </div>
          </div>

          {/* Scheduled Queue */}
          <div style={cardStyle}>
            <strong style={{ display: "block", marginBottom: "10px" }}>
              Scheduled Queue ({queue.length})
            </strong>
            {queue.length === 0 ? (
              <p style={{ fontSize: "13px", color: "var(--muted)" }}>No scheduled posts.</p>
            ) : (
              queue.map((item) => (
                <div
                  key={item.id}
                  style={{
                    background: "var(--bg)",
                    border: "1px solid var(--border)",
                    borderRadius: "10px",
                    padding: "10px",
                    marginBottom: "8px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "10px",
                    fontSize: "12px",
                  }}
                >
                  <div style={{ overflow: "hidden" }}>
                    <div style={{ fontWeight: 600 }}>
                      {item.mediaType} •{" "}
                      <span
                        style={{
                          color:
                            item.status === "published"
                              ? "var(--green)"
                              : item.status === "failed"
                              ? "var(--red)"
                              : "var(--amber)",
                        }}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div style={{ color: "var(--muted)" }}>
                      {new Date(item.scheduledAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteQueueItem(item.id)}
                    style={{ ...btnSecondary, padding: "6px 8px" }}
                  >
                    <Trash2 size={14} color="var(--red)" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB 3: AI REACH & 7-DAY VIDEO PLANNER */}
      {activeTab === "planner" && (
        <section>
          <div style={cardStyle}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <TrendingUp size={18} color="var(--accent)" />
                <strong>AI Reach & 7-Day Planner</strong>
              </div>
              <button onClick={loadInsightsOnly} disabled={planBusy} style={{ ...btnSecondary, fontSize: "12px", padding: "6px 10px" }}>
                Refresh Stats
              </button>
            </div>

            <button
              onClick={handleGeneratePlan}
              disabled={planBusy}
              style={{ ...btnPrimary, width: "100%", display: "flex", justifyContent: "center", alignItems: "center", gap: "8px" }}
            >
              <Sparkles size={16} />
              {planBusy ? "Analyzing Insights & Generating..." : "Generate 7-Day Video Plan"}
            </button>

            {apiWarning && (
              <p style={{ color: "var(--amber)", fontSize: "12px", marginTop: "8px" }}>
                Note: {apiWarning}
              </p>
            )}
          </div>

          {scorecard && (
            <div style={cardStyle}>
              <strong style={{ display: "block", marginBottom: "10px" }}>
                Weekly Reach Scorecard
              </strong>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", textAlign: "center" }}>
                {[
                  { label: "Reach", val: scorecard.totalReach },
                  { label: "Plays", val: scorecard.totalPlays },
                  { label: "Saves", val: scorecard.totalSaved },
                  { label: "Shares", val: scorecard.totalShares },
                  { label: "Followers", val: scorecard.followersCount },
                  { label: "Eng. Rate", val: `${scorecard.avgEngagementRate}%` },
                ].map((m) => (
                  <div
                    key={m.label}
                    style={{
                      background: "var(--bg)",
                      border: "1px solid var(--border)",
                      borderRadius: "10px",
                      padding: "10px",
                    }}
                  >
                    <div style={{ fontSize: "16px", fontWeight: 700 }}>{m.val}</div>
                    <div style={{ fontSize: "11px", color: "var(--muted)" }}>{m.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {plan && (
            <div style={cardStyle}>
              <strong style={{ display: "block", marginBottom: "8px" }}>
                7-Day Algorithm-Beating Plan (Hinglish)
              </strong>
              {plan.bestPostingTimes && (
                <p style={{ fontSize: "12px", color: "var(--green)", marginBottom: "6px" }}>
                  Best Posting Times: {plan.bestPostingTimes.join(" | ")}
                </p>
              )}
              {plan.performanceDiagnosis && (
                <p style={{ fontSize: "13px", color: "var(--muted)", marginBottom: "12px" }}>
                  {plan.performanceDiagnosis}
                </p>
              )}
              {(plan.days || []).map((d, idx) => (
                <div
                  key={idx}
                  style={{
                    background: "var(--bg)",
                    border: "1px solid var(--border)",
                    borderRadius: "10px",
                    padding: "12px",
                    marginBottom: "8px",
                    fontSize: "13px",
                  }}
                >
                  <div style={{ color: "var(--accent)", fontWeight: 700, marginBottom: "4px" }}>
                    {d.day}: {d.concept} ({d.format})
                  </div>
                  <p style={{ marginBottom: "4px" }}>
                    <strong>3s Hook:</strong> {d.openingHook}
                  </p>
                  <p style={{ color: "var(--muted)", marginBottom: "4px" }}>
                    <strong>Script:</strong> {d.shortScript}
                  </p>
                  <p style={{ color: "var(--green)", fontSize: "12px" }}>
                    <strong>CTA:</strong> {d.cta}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Top Superfans Leaderboard */}
          <div style={cardStyle}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
              <Award size={18} color="var(--amber)" />
              <strong>Top Superfans Leaderboard</strong>
            </div>
            {superfans.length === 0 ? (
              <p style={{ fontSize: "13px", color: "var(--muted)" }}>
                Repeat commenters and Story mentioners will appear here.
              </p>
            ) : (
              superfans.map((fan, i) => (
                <div
                  key={fan.userId}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "8px 0",
                    borderBottom: "1px solid var(--border)",
                    fontSize: "13px",
                  }}
                >
                  <span>
                    #{i + 1} @{fan.username}
                  </span>
                  <span style={{ color: "var(--muted)", fontSize: "12px" }}>
                    {fan.score} pts ({fan.comments}C / {fan.mentions}M / {fan.dms}DM)
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB 4: CREATOR BRAIN & FUNNELS */}
      {activeTab === "brain" && (
        <section>
          <div style={cardStyle}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
              <strong>creator_brain.json</strong>
              <button onClick={handleSaveBrain} style={{ ...btnPrimary, padding: "6px 12px", fontSize: "12px", display: "flex", alignItems: "center", gap: "5px" }}>
                <CheckCircle2 size={14} /> Save Brain
              </button>
            </div>
            <textarea
              rows={14}
              value={brainText}
              onChange={(e) => setBrainText(e.target.value)}
              style={{ fontFamily: "monospace", fontSize: "12px" }}
            />
          </div>

          <div style={cardStyle}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
              <strong>keyword_funnels.json</strong>
              <button onClick={handleSaveFunnels} style={{ ...btnPrimary, padding: "6px 12px", fontSize: "12px", display: "flex", alignItems: "center", gap: "5px" }}>
                <CheckCircle2 size={14} /> Save Funnels
              </button>
            </div>
            <textarea
              rows={12}
              value={funnelsText}
              onChange={(e) => setFunnelsText(e.target.value)}
              style={{ fontFamily: "monospace", fontSize: "12px" }}
            />
          </div>
        </section>
      )}

      {/* Bottom Mobile Navigation */}
      <nav
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          background: "var(--surface)",
          borderTop: "1px solid var(--border)",
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          padding: "8px 6px",
          zIndex: 40,
        }}
      >
        {[
          { id: "control", label: "Control", icon: MessageSquare },
          { id: "publisher", label: "Publish", icon: Send },
          { id: "planner", label: "Planner", icon: TrendingUp },
          { id: "brain", label: "Brain", icon: Brain },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                background: "transparent",
                color: active ? "var(--accent)" : "var(--muted)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "3px",
                padding: "4px",
                fontSize: "11px",
              }}
            >
              <Icon size={18} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
