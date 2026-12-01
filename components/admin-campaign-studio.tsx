"use client";

import { useState, useTransition, useId } from "react";
import {
  Send,
  Save,
  Mail,
  Smartphone,
  Eye,
  Check,
  AlertCircle,
  Copy,
  Trash2,
  Edit,
  History,
  PenTool,
  Sparkles,
  RefreshCw,
  ExternalLink
} from "lucide-react";
import { sendBroadcast, sendTestBroadcast, saveBroadcastDraft, deleteBroadcastCampaign, type FormState } from "@/lib/actions";
import { formatBroadcastMessageHtml, personalizeText } from "@/lib/email-templates";
import { useToast } from "@/components/toast-provider";
import type { AdminCampaign } from "@/lib/admin-data";

type CampaignStudioProps = {
  campaigns: AdminCampaign[];
  subscriberCount: number;
  smsCount: number;
  emailConnected: boolean;
  smsConnected: boolean;
};

export function AdminCampaignStudio({
  campaigns,
  subscriberCount,
  smsCount,
  emailConnected,
  smsConnected
}: CampaignStudioProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<"compose" | "history">("compose");
  
  // Composer state
  const [channel, setChannel] = useState<"newsletter" | "sms">("newsletter");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState(
    "Hi {{name}},\n\nHere is a quick thought on building systems that actually outlast temporary motivation.\n\n## 01 / Start Smaller Than You Think\nMost goals break not because they are too ambitious, but because the daily friction is too high.\n\n> A simple system repeated 5 days a week beats a heroic plan you abandon by Thursday.\n\nWhat is one small commitment you can execute with zero drama this week?\n\n[button: Explore the 90-Day Plan](https://alignmindsetinitiative.com.ng/progress-builder)\n\n---\nDaniel"
  );
  const [draftId, setDraftId] = useState<string | null>(null);
  const [testEmail, setTestEmail] = useState("alignmindsetinitiative@gmail.com");
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const [isPending, startTransition] = useTransition();

  // Toolbar action helpers
  function insertFormatting(prefix: string, suffix: string = "") {
    const textarea = document.getElementById("campaign-message-textarea") as HTMLTextAreaElement | null;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = textarea.value.substring(start, end);
    const replacement = `${prefix}${selected || "text"}${suffix}`;

    const updated = textarea.value.substring(0, start) + replacement + textarea.value.substring(end);
    setMessage(updated);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + (selected ? selected.length : 4));
    }, 0);
  }

  // Handle Save Draft
  function handleSaveDraft() {
    startTransition(async () => {
      const formData = new FormData();
      if (draftId) formData.append("id", draftId);
      formData.append("channel", channel);
      formData.append("subject", subject);
      formData.append("message", message);

      const res = await saveBroadcastDraft({ ok: false, message: "" }, formData);
      showToast({
        title: res.ok ? "Draft Saved" : "Save Failed",
        message: res.message,
        tone: res.ok ? "success" : "error"
      });
    });
  }

  // Handle Send Test
  function handleSendTest() {
    if (!testEmail) {
      showToast({ title: "Email Required", message: "Enter an email to receive the test.", tone: "error" });
      return;
    }
    startTransition(async () => {
      const formData = new FormData();
      formData.append("subject", subject);
      formData.append("message", message);
      formData.append("testEmail", testEmail);

      const res = await sendTestBroadcast({ ok: false, message: "" }, formData);
      showToast({
        title: res.ok ? "Test Sent" : "Test Failed",
        message: res.message,
        tone: res.ok ? "success" : "error"
      });
    });
  }

  // Handle Final Send Broadcast
  function handleSendBroadcast() {
    setShowConfirmModal(false);
    startTransition(async () => {
      const formData = new FormData();
      if (draftId) formData.append("draftId", draftId);
      formData.append("channel", channel);
      formData.append("subject", subject);
      formData.append("message", message);

      const res = await sendBroadcast({ ok: false, message: "" }, formData);
      showToast({
        title: res.ok ? "Campaign Broadcasted" : "Broadcast Issue",
        message: res.message,
        tone: res.ok ? "success" : "error"
      });

      if (res.ok) {
        setSubject("");
        setDraftId(null);
      }
    });
  }

  // Handle loading past campaign or draft into composer
  function handleLoadCampaign(campaign: AdminCampaign) {
    setChannel(campaign.channel);
    setSubject(campaign.subject || "");
    setMessage(campaign.message);
    if (campaign.status === "draft") {
      setDraftId(campaign.id);
    } else {
      setDraftId(null); // Clone as new campaign
    }
    setActiveTab("compose");
    showToast({
      title: "Loaded into Studio",
      message: campaign.status === "draft" ? "Editing draft." : "Cloned as new campaign template.",
      tone: "info"
    });
  }

  // Handle delete draft
  function handleDeleteCampaign(id: string) {
    if (!confirm("Are you sure you want to delete this campaign entry?")) return;
    startTransition(async () => {
      const res = await deleteBroadcastCampaign(id);
      showToast({
        title: res.ok ? "Deleted" : "Error",
        message: res.message,
        tone: res.ok ? "success" : "error"
      });
    });
  }

  // Live rendered preview HTML
  const renderedPreviewHtml = formatBroadcastMessageHtml(message, "Tomiwa");
  const targetRecipientCount = channel === "newsletter" ? subscriberCount : smsCount;

  return (
    <div className="campaign-studio">
      {/* Top Connection & Tab Bar */}
      <div className="studio-topbar">
        <div className="studio-tabs">
          <button
            type="button"
            className={`studio-tab-btn ${activeTab === "compose" ? "isActive" : ""}`}
            onClick={() => setActiveTab("compose")}
          >
            <PenTool size={16} />
            <span>Compose Campaign</span>
            {draftId ? <span className="tab-pill">Editing Draft</span> : null}
          </button>
          <button
            type="button"
            className={`studio-tab-btn ${activeTab === "history" ? "isActive" : ""}`}
            onClick={() => setActiveTab("history")}
          >
            <History size={16} />
            <span>Campaigns &amp; Drafts ({campaigns.length})</span>
          </button>
        </div>

        <div className="studio-connection-pills">
          <span className={`status-pill ${emailConnected ? "is-connected" : "is-warning"}`}>
            <Mail size={13} />
            <span>{emailConnected ? "Resend Ready" : "Resend Needed"}</span>
          </span>
          <span className="status-pill is-info">
            <span>{subscriberCount} email subscribers</span>
          </span>
        </div>
      </div>

      {activeTab === "compose" ? (
        <div className="studio-workspace">
          {/* LEFT: Composer Column */}
          <div className="composer-column">
            {/* Channel & Target Header */}
            <div className="composer-row-split">
              <div>
                <label className="composer-label">Channel</label>
                <div className="channel-toggle-group">
                  <button
                    type="button"
                    className={`channel-btn ${channel === "newsletter" ? "isSelected" : ""}`}
                    onClick={() => setChannel("newsletter")}
                  >
                    <Mail size={15} />
                    <span>Newsletter Email</span>
                  </button>
                  <button
                    type="button"
                    className={`channel-btn ${channel === "sms" ? "isSelected" : ""}`}
                    onClick={() => setChannel("sms")}
                  >
                    <Smartphone size={15} />
                    <span>SMS Broadcast</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="composer-label">Audience Target</label>
                <div className="audience-badge">
                  <strong>{channel === "newsletter" ? "All Newsletter Subscribers" : "SMS Subscribers"}</strong>
                  <span>({targetRecipientCount} recipients)</span>
                </div>
              </div>
            </div>

            {/* Subject Line Input */}
            {channel === "newsletter" ? (
              <div className="composer-field">
                <div className="composer-field-header">
                  <label htmlFor="campaign-subject" className="composer-label">Subject Line</label>
                  <button
                    type="button"
                    className="inline-token-btn"
                    onClick={() => setSubject((prev) => `${prev} {{name}}`.trim())}
                  >
                    + Add &#123;&#123;name&#125;&#125;
                  </button>
                </div>
                <input
                  id="campaign-subject"
                  type="text"
                  placeholder="e.g. Stop drifting: 3 frameworks for deliberate living"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="composer-input"
                />
              </div>
            ) : null}

            {/* Formatting Toolbar */}
            <div className="composer-toolbar">
              <span className="toolbar-label">Format:</span>
              <button type="button" onClick={() => insertFormatting("## ", "")} title="Heading 2">H2</button>
              <button type="button" onClick={() => insertFormatting("### ", "")} title="Heading 3">H3</button>
              <button type="button" onClick={() => insertFormatting("**", "**")} title="Bold">B</button>
              <button type="button" onClick={() => insertFormatting("*", "*")} title="Italic"><em>I</em></button>
              <button type="button" onClick={() => insertFormatting("> ", "")} title="Quote Callout">&ldquo;Quote</button>
              <button type="button" onClick={() => insertFormatting("- ", "")} title="Bullet List">&bull; List</button>
              <button type="button" onClick={() => insertFormatting("[button: Action Button](https://alignmindsetinitiative.com.ng)", "")} title="Action Button">CTA Button</button>
              <button type="button" onClick={() => insertFormatting("\n---\n", "")} title="Horizontal Divider">&mdash;</button>
              <button type="button" onClick={() => insertFormatting("{{name}}", "")} title="Recipient Name Token" className="token-tag">&#123;&#123;name&#125;&#125;</button>
            </div>

            {/* Message Body Textarea */}
            <div className="composer-field flex-fill">
              <textarea
                id="campaign-message-textarea"
                rows={14}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your email here... Type {{name}} to insert the subscriber's name."
                className="composer-textarea"
              />
            </div>

            {/* Bottom Actions Bar */}
            <div className="composer-actions-bar">
              <div className="test-send-group">
                <input
                  type="email"
                  placeholder="test@gmail.com"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  className="test-email-input"
                />
                <button
                  type="button"
                  disabled={isPending || !message}
                  onClick={handleSendTest}
                  className="btn btn-outline studio-btn-sm"
                  title="Sends a single test email directly to this address"
                >
                  <Mail size={14} />
                  <span>Send Test</span>
                </button>
              </div>

              <div className="final-actions-group">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleSaveDraft}
                  className="btn btn-outline studio-btn-sm"
                >
                  <Save size={14} />
                  <span>Save Draft</span>
                </button>

                <button
                  type="button"
                  disabled={isPending || !message || (channel === "newsletter" && !subject)}
                  onClick={() => setShowConfirmModal(true)}
                  className="btn btn-yellow studio-btn"
                >
                  <Send size={15} />
                  <span>Broadcast Now</span>
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT: Live Interactive Email Preview */}
          <div className="preview-column">
            <div className="preview-topbar">
              <div className="preview-title">
                <Eye size={15} />
                <span>Live Inbox Preview</span>
              </div>
              <div className="device-switcher">
                <button
                  type="button"
                  className={previewDevice === "desktop" ? "isActive" : ""}
                  onClick={() => setPreviewDevice("desktop")}
                >
                  Desktop
                </button>
                <button
                  type="button"
                  className={previewDevice === "mobile" ? "isActive" : ""}
                  onClick={() => setPreviewDevice("mobile")}
                >
                  Mobile
                </button>
              </div>
            </div>

            {/* Preview Frame */}
            <div className="preview-scroll-pane">
              <div className={`email-preview-envelope device-${previewDevice}`}>
                {/* Simulated Email Envelope Header */}
                <div className="envelope-meta">
                  <div className="meta-line">
                    <span className="meta-label">From:</span>
                    <strong>Daniel from Align Mindset &lt;hello@alignmindsetinitiative.com.ng&gt;</strong>
                  </div>
                  <div className="meta-line">
                    <span className="meta-label">Reply-To:</span>
                    <span>alignmindsetinitiative@gmail.com</span>
                  </div>
                  <div className="meta-line">
                    <span className="meta-label">Subject:</span>
                    <strong className="meta-subject">
                      {subject ? personalizeText(subject, "Tomiwa") : "Untitled Campaign"}
                    </strong>
                  </div>
                </div>

                {/* Rendered Email Card */}
                <div className="envelope-card">
                  {/* Email Top Brand Header */}
                  <div className="email-brand-header">
                    <span>ALIGN MINDSET INITIATIVE</span>
                    <span className="email-badge">GROWTH NOTE</span>
                  </div>

                  {/* Email Body */}
                  <div
                    className="email-rendered-body"
                    dangerouslySetInnerHTML={{ __html: renderedPreviewHtml }}
                  />

                  {/* Email Sign-off */}
                  <div className="email-signoff">
                    <strong>Daniel &amp; The Align Mindset Team</strong>
                    <p>Useful ideas &bull; Better systems &bull; Deliberate action</p>
                  </div>

                  {/* Email Footer & Unsubscribe */}
                  <div className="email-footer-unsub">
                    <p>You are receiving this because you subscribed to Align Mindset Initiative updates.</p>
                    <p>
                      <span className="preview-fake-link">Unsubscribe instantly</span>
                      &nbsp;&bull;&nbsp;
                      <span className="preview-fake-link">Visit website</span>
                      &nbsp;&bull;&nbsp;
                      Replies go directly to our team.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* HISTORY & DRAFTS TAB */
        <div className="studio-history-pane">
          <div className="history-header">
            <div>
              <h3>Saved Drafts &amp; Past Campaigns</h3>
              <p>Review past broadcasts, duplicate winning emails, or resume saved drafts.</p>
            </div>
            <button
              type="button"
              className="btn btn-yellow studio-btn-sm"
              onClick={() => {
                setDraftId(null);
                setSubject("");
                setActiveTab("compose");
              }}
            >
              + New Campaign
            </button>
          </div>

          <div className="history-grid">
            {campaigns.length ? (
              campaigns.map((camp) => (
                <article className={`history-card is-${camp.status}`} key={camp.id}>
                  <div className="history-card-top">
                    <span className={`campaignStatusBadge is-${camp.status === "draft" ? "neutral" : camp.status.includes("sent") ? "success" : "warning"}`}>
                      {camp.status.replace(/_/g, " ").toUpperCase()}
                    </span>
                    <span className="history-date">
                      {new Date(camp.createdAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric"
                      })}
                    </span>
                  </div>

                  <h4 className="history-subject">{camp.subject || `(${camp.channel.toUpperCase()} Broadcast)`}</h4>
                  <p className="history-snippet">{camp.message}</p>

                  <div className="history-meta">
                    <span><strong>{camp.recipientCount}</strong> recipients</span>
                    <span>&bull;</span>
                    <span>Provider: <strong>{camp.provider}</strong></span>
                  </div>

                  <div className="history-actions">
                    <button
                      type="button"
                      className="btn btn-outline studio-btn-xs"
                      onClick={() => handleLoadCampaign(camp)}
                    >
                      <Edit size={13} />
                      <span>{camp.status === "draft" ? "Resume Draft" : "Duplicate Template"}</span>
                    </button>
                    {camp.status === "draft" ? (
                      <button
                        type="button"
                        className="delete-icon-btn"
                        onClick={() => handleDeleteCampaign(camp.id)}
                        title="Delete draft"
                      >
                        <Trash2 size={15} />
                      </button>
                    ) : null}
                  </div>
                </article>
              ))
            ) : (
              <div className="empty-history">
                <Mail size={36} />
                <p>No campaigns or drafts yet. Click &quot;Compose Campaign&quot; above to create your first one.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Send Modal */}
      {showConfirmModal ? (
        <div className="modal-overlay">
          <div className="confirm-modal-box">
            <h3>Send Campaign Broadcast?</h3>
            <p>
              You are about to send this <strong>{channel}</strong> to{" "}
              <strong>{targetRecipientCount} opted-in recipients</strong>.
            </p>
            <div className="modal-campaign-summary">
              <div><strong>Subject:</strong> {subject || "(No subject)"}</div>
              <div><strong>Recipients:</strong> {targetRecipientCount} subscribers</div>
            </div>
            <p className="modal-disclaimer">
              This action cannot be undone. Make sure you&apos;ve sent a test email to yourself first!
            </p>
            <div className="modal-btn-row">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowConfirmModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                className="btn btn-yellow"
                onClick={handleSendBroadcast}
              >
                <span>{isPending ? "Sending Broadcast..." : "Yes, Send Now"}</span>
                <span className="arrow">&rarr;</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
