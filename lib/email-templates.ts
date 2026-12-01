export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export type RenderEmailOptions = {
  subject: string;
  message: string;
  recipientName?: string | null;
  recipientEmail?: string;
  unsubscribeUrl?: string;
  siteUrl?: string;
};

const DEFAULT_SITE_URL = "https://alignmindsetinitiative.com.ng";

export function personalizeText(value: string, recipientName?: string | null): string {
  const nameFallback = recipientName?.trim()
    ? recipientName.trim().split(/\s+/)[0]
    : "friend";

  return value
    .replaceAll(/\{\{\s*name\s*\}\}/gi, nameFallback)
    .replaceAll(/\{\{\s*firstName\s*\}\}/gi, nameFallback);
}

function normalizeActionUrl(rawUrl: string, siteUrl = DEFAULT_SITE_URL): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("/")) {
    return `${siteUrl.replace(/\/$/, "")}${trimmed}`;
  }

  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) {
    return trimmed;
  }

  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return null;
}

/**
 * Formats a raw broadcast message (with markdown-style shortcuts) into clean,
 * email-client-friendly HTML. Normalizes CRLF line endings so FormData payloads
 * parse identically to browser state.
 */
export function formatBroadcastMessageHtml(
  rawMessage: string,
  recipientName?: string | null,
  siteUrl = DEFAULT_SITE_URL
): string {
  const content = personalizeText(rawMessage, recipientName).replace(/\r\n?/g, "\n");
  const lines = content.split("\n");

  const htmlBlocks: string[] = [];
  let paragraphLines: string[] = [];
  let quoteLines: string[] = [];
  let listItems: string[] = [];

  function flushParagraph() {
    if (!paragraphLines.length) return;
    const joined = paragraphLines.join("\n");
    const formatted = parseInlineFormatting(joined, siteUrl).replace(/\n/g, "<br />");
    htmlBlocks.push(
      `<p style="margin:0 0 16px;font-size:15.5px;line-height:1.75;color:#222a23;">${formatted}</p>`
    );
    paragraphLines = [];
  }

  function flushQuote() {
    if (!quoteLines.length) return;
    const formatted = parseInlineFormatting(quoteLines.join(" "), siteUrl);
    htmlBlocks.push(
      `<blockquote style="margin:22px 0;padding:14px 18px;background-color:#fbf9f4;border-left:3px solid #d8a327;color:#333c34;font-style:italic;font-size:15px;line-height:1.65;">${formatted}</blockquote>`
    );
    quoteLines = [];
  }

  function flushList() {
    if (!listItems.length) return;
    const itemsHtml = listItems
      .map(
        (item) =>
          `<li style="margin:0 0 6px;">${parseInlineFormatting(item, siteUrl)}</li>`
      )
      .join("");
    htmlBlocks.push(
      `<ul style="margin:16px 0;padding-left:22px;color:#222a23;font-size:15.5px;line-height:1.7;">${itemsHtml}</ul>`
    );
    listItems = [];
  }

  function flushAll() {
    flushParagraph();
    flushQuote();
    flushList();
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushAll();
      continue;
    }

    // 1. Horizontal rule: ---
    if (/^---+$/.test(trimmed)) {
      flushAll();
      htmlBlocks.push(
        `<hr style="border:0;border-top:1px solid #e5e0d3;margin:28px 0;" />`
      );
      continue;
    }

    // 2. Headings: #, ##, ###
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushAll();
      const level = headingMatch[1].length;
      const text = parseInlineFormatting(headingMatch[2], siteUrl);
      if (level === 1) {
        htmlBlocks.push(
          `<h1 style="margin:30px 0 14px;font-size:25px;font-weight:700;line-height:1.25;color:#1e2a22;font-family:Georgia,'Times New Roman',serif;">${text}</h1>`
        );
      } else if (level === 2) {
        htmlBlocks.push(
          `<h2 style="margin:28px 0 12px;font-size:21px;font-weight:700;line-height:1.28;color:#1e2a22;font-family:Georgia,'Times New Roman',serif;">${text}</h2>`
        );
      } else {
        htmlBlocks.push(
          `<h3 style="margin:24px 0 10px;font-size:18px;font-weight:700;line-height:1.32;color:#1e2a22;font-family:Georgia,'Times New Roman',serif;">${text}</h3>`
        );
      }
      continue;
    }

    // 3. Action Button: [button: Label](url) or [btn: Label](url)
    const buttonMatch = trimmed.match(/^\[(?:button|btn):\s*([^\]]+)\]\(([^)]+)\)$/i);
    if (buttonMatch) {
      const safeUrl = normalizeActionUrl(buttonMatch[2], siteUrl);
      if (safeUrl) {
        flushAll();
        const label = escapeHtml(buttonMatch[1].trim());
        const url = escapeHtml(safeUrl);
        htmlBlocks.push(`
          <div style="margin:26px 0;text-align:left;">
            <a href="${url}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;background-color:#1e2a22;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12.5px;font-weight:700;text-decoration:none;letter-spacing:0.06em;text-transform:uppercase;">
              ${label} &nbsp;&rarr;
            </a>
          </div>
        `);
        continue;
      }
    }

    // 4. Blockquote line: > quote text
    const quoteMatch = trimmed.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      flushParagraph();
      flushList();
      if (quoteMatch[1].trim()) {
        quoteLines.push(quoteMatch[1].trim());
      }
      continue;
    }

    // 5. Bullet list line: - item or * item
    const listMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (listMatch) {
      flushParagraph();
      flushQuote();
      listItems.push(listMatch[1].trim());
      continue;
    }

    // 6. Regular text line
    flushQuote();
    flushList();
    paragraphLines.push(trimmed);
  }

  flushAll();

  return htmlBlocks.join("\n");
}

/**
 * Handles inline bold (**text**), italic (*text*), and links ([text](url)).
 */
function parseInlineFormatting(text: string, siteUrl = DEFAULT_SITE_URL): string {
  let out = escapeHtml(text);

  // Bold: **text**
  out = out.replace(
    /\*\*([^*]+)\*\*/g,
    '<strong style="color:#111812;font-weight:700;">$1</strong>'
  );

  // Italic: *text*
  out = out.replace(/\*([^*]+)\*/g, '<em style="font-style:italic;">$1</em>');

  // Inline button fallback if written inline inside a paragraph: [button: Label](url)
  out = out.replace(
    /\[(?:button|btn):\s*([^\]]+)\]\(([^)\s]+)\)/gi,
    (_match, rawLabel: string, rawUrl: string) => {
      const safeUrl = normalizeActionUrl(rawUrl, siteUrl);
      if (!safeUrl) return rawLabel;
      return `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 18px;background-color:#1e2a22;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;font-weight:700;text-decoration:none;letter-spacing:0.06em;text-transform:uppercase;">${rawLabel.trim()} &rarr;</a>`;
    }
  );

  // Links: [label](url)
  out = out.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (_match, rawLabel: string, rawUrl: string) => {
      const safeUrl = normalizeActionUrl(rawUrl, siteUrl);
      if (!safeUrl) return rawLabel;
      return `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="color:#a77b11;text-decoration:underline;text-underline-offset:2px;font-weight:600;">${rawLabel}</a>`;
    }
  );

  return out;
}

/**
 * Plain-text version of a broadcast email for deliverability and text-only clients.
 */
export function formatBroadcastMessageText(
  rawMessage: string,
  recipientName?: string | null,
  unsubscribeUrl?: string
): string {
  let text = personalizeText(rawMessage, recipientName).replace(/\r\n?/g, "\n");

  text = text
    .replace(/\[(?:button|btn):\s*([^\]]+)\]\(([^)]+)\)/gi, "$1: $2")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^#{1,3}\s+/gm, "");

  if (unsubscribeUrl) {
    text += `\n\n---\nDaniel & The Align Mindset Team\nUseful ideas • Better systems • Deliberate action\n\nUnsubscribe: ${unsubscribeUrl}`;
  }

  return text;
}

/**
 * Renders the complete, client-ready responsive HTML email envelope.
 */
export function renderBroadcastEmailHtml(options: RenderEmailOptions): string {
  const {
    subject,
    message,
    recipientName,
    unsubscribeUrl,
    siteUrl = DEFAULT_SITE_URL
  } = options;

  const personalizedSubject = personalizeText(subject, recipientName);
  const formattedBody = formatBroadcastMessageHtml(message, recipientName, siteUrl);
  const unsubLink = unsubscribeUrl || `${siteUrl}/unsubscribe`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(personalizedSubject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f3ec;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color:#222a23;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#f5f3ec;padding:32px 12px;">
    <tr>
      <td align="center">
        <!-- Main Email Container -->
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border:1px solid #e2ded4;text-align:left;">
          <!-- Top Brand Header Bar -->
          <tr>
            <td style="padding:24px 32px 18px;border-bottom:1px solid #f0ece1;background-color:#fffcf5;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="font-size:10px;font-weight:800;letter-spacing:0.16em;text-transform:uppercase;color:#8a9184;">
                      ALIGN MINDSET INITIATIVE
                    </span>
                  </td>
                  <td align="right">
                    <span style="font-size:9.5px;letter-spacing:0.12em;text-transform:uppercase;color:#b29849;font-weight:700;">
                      GROWTH NOTE
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Email Content Body -->
          <tr>
            <td style="padding:36px 32px 32px;">
              ${formattedBody}

              <div style="margin-top:36px;padding-top:20px;border-top:1px solid #f0ece1;">
                <p style="margin:0;font-size:14px;color:#1e2a22;font-weight:700;line-height:1.4;">Daniel &amp; The Align Mindset Team</p>
                <p style="margin:4px 0 0;font-size:12.5px;color:#7a8275;">Useful ideas &bull; Better systems &bull; Deliberate action</p>
              </div>
            </td>
          </tr>

          <!-- Footer & Unsubscribe -->
          <tr>
            <td style="padding:22px 32px 28px;background-color:#faf8f3;border-top:1px solid #ebe6da;font-size:11.5px;line-height:1.6;color:#7c8378;">
              <p style="margin:0 0 8px;">
                You are receiving this because you subscribed to Align Mindset Initiative updates.
              </p>
              <p style="margin:0;">
                <a href="${unsubLink}" style="color:#7c8378;text-decoration:underline;">Unsubscribe instantly</a>
                &nbsp;&bull;&nbsp;
                <a href="${siteUrl}" style="color:#7c8378;text-decoration:underline;">Visit website</a>
                &nbsp;&bull;&nbsp;
                Replies to this email come directly to us.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
