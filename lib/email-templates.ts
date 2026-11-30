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

/**
 * Formats a raw broadcast message (with markdown-style shortcuts) into clean,
 * email-client-friendly HTML.
 */
export function formatBroadcastMessageHtml(rawMessage: string, recipientName?: string | null): string {
  const nameFallback = recipientName?.trim() ? recipientName.trim().split(" ")[0] : "friend";
  
  // Replace personalization tokens
  let content = rawMessage
    .replaceAll(/\{\{\s*name\s*\}\}/gi, nameFallback)
    .replaceAll(/\{\{\s*firstName\s*\}\}/gi, nameFallback);

  // Split into block sections by double newlines
  const blocks = content.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);

  const htmlBlocks: string[] = [];

  for (const block of blocks) {
    // 1. Horizontal rule
    if (/^---+$/.test(block)) {
      htmlBlocks.push(
        `<hr style="border:0;border-top:1px solid #e5e0d3;margin:28px 0;" />`
      );
      continue;
    }

    // 2. Headings
    if (block.startsWith("### ")) {
      const text = escapeHtml(block.slice(4));
      htmlBlocks.push(
        `<h3 style="margin:26px 0 10px;font-size:18px;font-weight:700;line-height:1.3;color:#1e2a22;font-family:Georgia,serif;">${text}</h3>`
      );
      continue;
    }
    if (block.startsWith("## ")) {
      const text = escapeHtml(block.slice(3));
      htmlBlocks.push(
        `<h2 style="margin:30px 0 12px;font-size:22px;font-weight:700;line-height:1.25;color:#1e2a22;font-family:Georgia,serif;">${text}</h2>`
      );
      continue;
    }
    if (block.startsWith("# ")) {
      const text = escapeHtml(block.slice(2));
      htmlBlocks.push(
        `<h1 style="margin:32px 0 14px;font-size:26px;font-weight:700;line-height:1.2;color:#1e2a22;font-family:Georgia,serif;">${text}</h1>`
      );
      continue;
    }

    // 3. Blockquotes
    if (block.startsWith("> ")) {
      const quoteText = block
        .split("\n")
        .map((line) => line.replace(/^>\s?/, "").trim())
        .join(" ");
      htmlBlocks.push(
        `<blockquote style="margin:20px 0;padding:14px 18px;background:#fbf9f4;border-left:3px solid #d8a327;color:#333c34;font-style:italic;font-size:15px;line-height:1.6;">${escapeHtml(quoteText)}</blockquote>`
      );
      continue;
    }

    // 4. Bullet lists (- item or * item)
    if (block.split("\n").every((line) => /^[-*]\s/.test(line.trim()))) {
      const items = block
        .split("\n")
        .map((line) => line.replace(/^[-*]\s+/, "").trim())
        .map((item) => `<li style="margin-bottom:6px;">${parseInlineFormatting(item)}</li>`)
        .join("");
      htmlBlocks.push(
        `<ul style="margin:16px 0;padding-left:22px;color:#222a23;line-height:1.7;">${items}</ul>`
      );
      continue;
    }

    // 5. Action Button: [button: Label](url) or [btn: Label](url)
    const buttonMatch = block.match(/^\[(?:button|btn):\s*([^\]]+)\]\(([^)]+)\)$/i);
    if (buttonMatch) {
      const label = escapeHtml(buttonMatch[1]);
      const url = escapeHtml(buttonMatch[2]);
      htmlBlocks.push(`
        <div style="margin:28px 0;text-align:left;">
          <a href="${url}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;background:#1e2a22;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;letter-spacing:0.04em;text-transform:uppercase;">
            ${label} &nbsp; &rarr;
          </a>
        </div>
      `);
      continue;
    }

    // 6. Regular Paragraph
    const formattedParagraph = parseInlineFormatting(block).replace(/\n/g, "<br />");
    htmlBlocks.push(
      `<p style="margin:0 0 16px;font-size:15.5px;line-height:1.75;color:#222a23;">${formattedParagraph}</p>`
    );
  }

  return htmlBlocks.join("\n");
}

/**
 * Handles inline bold (**text**), italic (*text*), and links ([text](url)).
 */
function parseInlineFormatting(text: string): string {
  // First escape HTML
  let out = escapeHtml(text);

  // Bold: **text**
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong style="color:#111812;font-weight:700;">$1</strong>');

  // Italic: *text*
  out = out.replace(/\*([^*]+)\*/g, '<em style="font-style:italic;">$1</em>');

  // Links: [label](url)
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer" style="color:#a77b11;text-decoration:underline;text-underline-offset:2px;font-weight:600;">$1</a>'
  );

  return out;
}

/**
 * Renders the complete, client-ready responsive HTML email envelope.
 */
export function renderBroadcastEmailHtml(options: RenderEmailOptions): string {
  const { subject, message, recipientName, unsubscribeUrl, siteUrl = "https://alignmindsetinitiative.com.ng" } = options;

  const formattedBody = formatBroadcastMessageHtml(message, recipientName);
  const unsubLink = unsubscribeUrl || `${siteUrl}/unsubscribe`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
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
