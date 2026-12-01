import test from "node:test";
import assert from "node:assert/strict";
import {
  formatBroadcastMessageHtml,
  formatBroadcastMessageText,
  personalizeText,
  renderBroadcastEmailHtml
} from "@/lib/email-templates";

test("Email Templates: normalizes CRLF FormData newlines and renders headings, quotes, buttons, and dividers", () => {
  const crlfMessage = [
    "Hi {{name}},",
    "",
    "Here is a quick thought on building systems.",
    "",
    "## 01 / Think Big & Start Smaller Than You Think.",
    "Most goals break because daily friction is too high.",
    "",
    "> A simple system repeated 5 days a week beats a heroic plan.",
    "",
    "- First habit",
    "- Second habit with **bold**",
    "",
    "[button: Explore the 90-Day Plan](https://alignmindsetinitiative.com.ng/progress-builder)",
    "",
    "---",
    "Daniel"
  ].join("\r\n");

  const html = formatBroadcastMessageHtml(crlfMessage, "Test Subscriber");

  assert.ok(html.includes("Hi Test,"), "Should greet with first name");
  assert.ok(html.includes("<h2 "), "Should render ## as <h2>");
  assert.ok(!html.includes("## 01"), "Should not leave raw ## markdown");
  assert.ok(html.includes("<blockquote "), "Should render > as <blockquote>");
  assert.ok(!html.includes("&gt; A simple system"), "Should not leave raw > prefix");
  assert.ok(html.includes("<ul "), "Should render bullet list");
  assert.ok(html.includes("<strong "), "Should render bold text inside list");
  assert.ok(
    html.includes('background-color:#1e2a22;color:#ffffff') &&
      html.includes("Explore the 90-Day Plan"),
    "Should render styled CTA button instead of inline link"
  );
  assert.ok(!html.includes("button: Explore"), "Should strip 'button:' prefix");
  assert.ok(html.includes("<hr "), "Should render --- as <hr /> even with single newline before Daniel");
  assert.ok(html.includes(">Daniel</p>"), "Should render Daniel as its own paragraph after <hr />");
});

test("Email Templates: personalizes subjects and strips markdown cleanly in plain-text fallback", () => {
  assert.equal(personalizeText("Welcome, {{name}}!", "Tomiwa Adeyemi"), "Welcome, Tomiwa!");
  assert.equal(personalizeText("Welcome, {{firstName}}!", null), "Welcome, friend!");

  const plain = formatBroadcastMessageText(
    "## 01 / Focus\r\n\r\nHi {{name}}, read **this**.\r\n\r\n[button: Start Now](https://alignmindsetinitiative.com.ng/start-here)",
    "Tomiwa",
    "https://alignmindsetinitiative.com.ng/unsubscribe?token=abc"
  );

  assert.ok(plain.includes("01 / Focus"));
  assert.ok(plain.includes("Hi Tomiwa, read this."));
  assert.ok(plain.includes("Start Now: https://alignmindsetinitiative.com.ng/start-here"));
  assert.ok(plain.includes("Unsubscribe: https://alignmindsetinitiative.com.ng/unsubscribe?token=abc"));
});

test("Email Templates: renderBroadcastEmailHtml escapes title and includes personalized footer", () => {
  const fullHtml = renderBroadcastEmailHtml({
    subject: "Note for {{name}}",
    message: "Hello {{name}},\n\nStay deliberate.",
    recipientName: "Ada Lovelace",
    unsubscribeUrl: "https://alignmindsetinitiative.com.ng/unsubscribe?token=xyz"
  });

  assert.ok(fullHtml.includes("<title>Note for Ada</title>"));
  assert.ok(fullHtml.includes("Hello Ada,"));
  assert.ok(fullHtml.includes("https://alignmindsetinitiative.com.ng/unsubscribe?token=xyz"));
});
