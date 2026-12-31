"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import {
  clearAdminCookie,
  isAllowedAdminEmail,
  isAdminAuthenticated,
  setAdminSession
} from "@/lib/admin";
import type { ArticleBlock, ArticleCategory } from "@/lib/articles";
import { askForHelpBook, bookBundle } from "@/lib/book-bundle";
import {
  deliverPendingAskForHelpOrders,
  isAskForHelpDigitalFileReady,
  resendAskForHelpDelivery
} from "@/lib/book-delivery";
import { initializeFlutterwavePayment } from "@/lib/flutterwave";
import {
  escapeHtml,
  isResendConfigured,
  renderMessageHtml,
  sendResendBatch,
  sendResendEmail
} from "@/lib/resend";
import {
  formatBroadcastMessageText,
  personalizeText,
  renderBroadcastEmailHtml
} from "@/lib/email-templates";
import { createUnsubscribeToken } from "@/lib/unsubscribe";
import { site } from "@/lib/site";
import {
  createSupabaseAuthClient,
  createSupabaseServerClient
} from "@/lib/supabase";
import type { VolunteerStatus } from "@/lib/admin-data";
import { sendVolunteerApplicationNotifications } from "@/lib/volunteer-notifications";

export type FormState = {
  ok: boolean;
  message: string;
};

export type CommentFormState = FormState & {
  submissionId?: string;
};

export type UpvoteState = FormState & {
  count: number;
  upvoted: boolean;
};

export type PopupSettingState = FormState & {
  enabled: boolean;
  revision: number;
};

export type CheckoutState = FormState;

export async function subscribeToNewsletter(
  _previousState: FormState,
  formData: FormData
): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();

  if (!email || !email.includes("@")) {
    return {
      ok: false,
      message: "Add a valid email so we know where to send the notes."
    };
  }

  const supabase = createSupabaseServerClient();

  if (!supabase) {
    return {
      ok: true,
      message:
        "You are on the list locally. Add Supabase keys to store subscribers."
    };
  }

  const { error } = await supabase.from("subscribers").upsert(
    {
      email,
      name,
      phone,
      newsletter_opt_in: true,
      sms_opt_in: Boolean(phone),
      source: "website",
      subscribed_at: new Date().toISOString()
    },
    { onConflict: "email" }
  );

  if (error) {
    return {
      ok: false,
      message: "Something blocked the signup. Please try again."
    };
  }

  return {
    ok: true,
    message: "You are in. Expect practical notes, not inbox noise."
  };
}

const categories: ArticleCategory[] = [
  "Identity",
  "Systems",
  "Skills",
  "Action",
  "Assets",
  "Community"
];

const statuses = ["draft", "review", "published", "archived"] as const;
const volunteerStatuses: VolunteerStatus[] = [
  "new",
  "contacted",
  "approved",
  "declined"
];

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseCommaList(value: FormDataEntryValue | null) {
  if (typeof value !== "string") {
    return [];
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function getLegacyCategory(value: string): ArticleCategory {
  const normalized = value.trim().toLowerCase();
  return (
    categories.find((category) => category.toLowerCase() === normalized) ??
    "Identity"
  );
}

function parseOptionalDateTime(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return "invalid";
  }

  return parsed.toISOString();
}



function parseBlocks(value: FormDataEntryValue | null): ArticleBlock[] {
  if (typeof value !== "string") {
    return [];
  }

  try {
    const blocks = JSON.parse(value) as unknown;

    if (!Array.isArray(blocks)) {
      return [];
    }

    const parsedBlocks = blocks.map<ArticleBlock | null>((block) => {
        if (!block || typeof block !== "object") {
          return null;
        }

        const item = block as Record<string, unknown>;

        if (
          (item.type === "paragraph" ||
            item.type === "heading" ||
            item.type === "quote") &&
          typeof item.content === "string" &&
          item.content.trim()
        ) {
          return {
            type: item.type,
            content: item.content.trim()
          } satisfies ArticleBlock;
        }

        if (
          item.type === "image" &&
          typeof item.url === "string" &&
          item.url.trim()
        ) {
          return {
            type: "image",
            url: item.url.trim(),
            alt: typeof item.alt === "string" ? item.alt.trim() : "",
            caption:
              typeof item.caption === "string" ? item.caption.trim() : ""
          } satisfies ArticleBlock;
        }

        if (
          item.type === "video" &&
          typeof item.url === "string" &&
          item.url.trim()
        ) {
          return {
            type: "video",
            url: item.url.trim(),
            caption:
              typeof item.caption === "string" ? item.caption.trim() : ""
          } satisfies ArticleBlock;
        }

        return null;
      });

    return parsedBlocks.filter(
      (block): block is ArticleBlock => Boolean(block)
    );
  } catch {
    return [];
  }
}

export async function loginToAdmin(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const supabase = createSupabaseAuthClient();

  if (!supabase || !email || !password) {
    redirect("/admin?error=1");
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  if (error || !data.session || !isAllowedAdminEmail(data.user.email)) {
    redirect("/admin?error=1");
  }

  await setAdminSession(data.session.access_token, data.session.refresh_token);
  redirect("/admin");
}

export async function logoutFromAdmin() {
  await clearAdminCookie();
  redirect("/admin?loggedOut=1");
}

export type UploadState = FormState & {
  url?: string;
};

export async function uploadPostImage(formData: FormData): Promise<UploadState> {
  if (!(await isAdminAuthenticated())) {
    return {
      ok: false,
      message: "Your admin session expired. Sign in again to upload images."
    };
  }

  const image = formData.get("image");

  if (!(image instanceof File) || !image.size) {
    return {
      ok: false,
      message: "Choose an image to upload."
    };
  }

  if (!image.type.startsWith("image/")) {
    return {
      ok: false,
      message: "Only image files can be uploaded."
    };
  }

  const supabase = createSupabaseServerClient();

  if (!supabase) {
    return {
      ok: false,
      message: "Supabase service role credentials are required to upload images."
    };
  }

  const extension = image.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `posts/${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const bytes = Buffer.from(await image.arrayBuffer());
  const { error } = await supabase.storage
    .from("post-images")
    .upload(path, bytes, {
      contentType: image.type,
      upsert: false
    });

  if (error) {
    return {
      ok: false,
      message: error.message
    };
  }

  const { data } = supabase.storage.from("post-images").getPublicUrl(path);

  return {
    ok: true,
    message: "Image uploaded.",
    url: data.publicUrl
  };
}

export async function savePost(
  _previousState: FormState,
  formData: FormData
): Promise<FormState> {
  if (!(await isAdminAuthenticated())) {
    return {
      ok: false,
      message: "Your admin session expired. Sign in again to publish."
    };
  }

  const title = String(formData.get("title") ?? "").trim();
  const excerpt = String(formData.get("excerpt") ?? "").trim();
  const slug = slugify(String(formData.get("slug") ?? title));
  const author =
    String(formData.get("author") ?? "").trim() || "Align Mindset Team";
  const categoryLabel =
    String(formData.get("categoryLabel") ?? "").trim() || "Identity";
  const category = getLegacyCategory(categoryLabel);
  const status = String(formData.get("status") ?? "draft");
  const readMinutes = Number(formData.get("readMinutes") ?? 4);
  const featured = formData.get("featured") === "on";
  const featuredImageUrl = String(formData.get("featuredImageUrl") ?? "").trim();
  const tags = parseCommaList(formData.get("tags"));
  const metaTitle = String(formData.get("metaTitle") ?? "").trim();
  const metaDescription = String(formData.get("metaDescription") ?? "").trim();
  const ogImageUrl = String(formData.get("ogImageUrl") ?? "").trim();
  const scheduledFor = parseOptionalDateTime(formData.get("scheduledFor"));
  const body = parseBlocks(formData.get("body"));

  if (!title || !excerpt || !slug) {
    return {
      ok: false,
      message: "Title, slug, and excerpt are required."
    };
  }

  if (scheduledFor === "invalid") {
    return {
      ok: false,
      message: "Choose a valid scheduled publishing date."
    };
  }

  if (!statuses.includes(status as (typeof statuses)[number])) {
    return {
      ok: false,
      message: "Choose a valid publishing status."
    };
  }

  if (!body.length) {
    return {
      ok: false,
      message: "Add at least one text, image, quote, or video block."
    };
  }

  const supabase = createSupabaseServerClient();

  if (!supabase) {
    return {
      ok: false,
      message:
        "Supabase service role credentials are required to save posts from admin."
    };
  }

  const { error } = await supabase.from("posts").upsert(
    {
      slug,
      title,
      excerpt,
      category,
      category_label: categoryLabel,
      status,
      author,
      body,
      featured,
      featured_image_url: featuredImageUrl || null,
      tags,
      meta_title: metaTitle || null,
      meta_description: metaDescription || null,
      og_image_url: ogImageUrl || null,
      scheduled_for: scheduledFor,
      read_minutes: Number.isFinite(readMinutes) ? readMinutes : 4,
      published_at:
        status === "published"
          ? scheduledFor || new Date().toISOString()
          : null
    },
    { onConflict: "slug" }
  );

  if (error) {
    return {
      ok: false,
      message: error.message
    };
  }

  revalidatePath("/");
  revalidatePath("/blog");
  revalidatePath(`/blog/${slug}`);
  revalidatePath("/admin");
  revalidatePath("/admin/posts");
  revalidatePath("/admin/editor");

  return {
    ok: true,
    message:
      status === "published"
        ? scheduledFor && new Date(scheduledFor) > new Date()
          ? `Scheduled "${title}" for ${new Date(scheduledFor).toLocaleString()}.`
          : `Published "${title}" at /blog/${slug}.`
        : `Saved "${title}" as ${status}.`
  };
}

export async function deletePost(formData: FormData) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin?error=session");
  }

  const id = String(formData.get("id") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const supabase = createSupabaseServerClient();

  if (!id || !supabase) {
    redirect("/admin/posts?error=delete");
  }

  await supabase.from("posts").delete().eq("id", id);

  revalidatePath("/");
  revalidatePath("/blog");
  if (slug) {
    revalidatePath(`/blog/${slug}`);
  }
  revalidatePath("/admin");
  revalidatePath("/admin/posts");
  redirect("/admin/posts?deleted=1");
}

export async function sendBroadcast(
  _previousState: FormState,
  formData: FormData
): Promise<FormState> {
  if (!(await isAdminAuthenticated())) {
    return {
      ok: false,
      message: "Your admin session expired. Sign in again to send updates."
    };
  }

  const channel = String(formData.get("channel") ?? "newsletter");
  const subject = String(formData.get("subject") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();

  if (channel !== "newsletter" && channel !== "sms") {
    return {
      ok: false,
      message: "Choose newsletter or SMS."
    };
  }

  if (!message || (channel === "newsletter" && !subject)) {
    return {
      ok: false,
      message: "Add a subject for newsletters and a message for every update."
    };
  }

  const supabase = createSupabaseServerClient();

  if (!supabase) {
    return {
      ok: false,
      message: "Supabase service role credentials are required."
    };
  }

  const { data: subscribers, error: subscriberError } = await supabase
    .from("subscribers")
    .select("email, phone, name, newsletter_opt_in, sms_opt_in")
    .eq(channel === "newsletter" ? "newsletter_opt_in" : "sms_opt_in", true);

  if (subscriberError) {
    return {
      ok: false,
      message: subscriberError.message
    };
  }

  const recipients = (subscribers ?? []).filter((subscriber) =>
    channel === "newsletter" ? subscriber.email : subscriber.phone
  );
  const webhookUrl = process.env.BROADCAST_WEBHOOK_URL;
  const canSendNewsletterWithResend =
    channel === "newsletter" && isResendConfigured();
  const canSendWithWebhook = Boolean(webhookUrl);
  let status =
    canSendNewsletterWithResend || canSendWithWebhook
      ? "queued_for_send"
      : "saved_no_provider";
  let provider = canSendNewsletterWithResend
    ? "resend"
    : canSendWithWebhook
      ? "webhook"
      : "none";

  if (!recipients.length) {
    status = "no_recipients";
  } else if (canSendNewsletterWithResend) {
    try {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://alignmindsetinitiative.com.ng";
      await sendResendBatch(
        recipients.map((recipient) => {
          const unsubToken = createUnsubscribeToken(recipient.email as string);
          const unsubscribeUrl = `${siteUrl}/unsubscribe?token=${unsubToken}`;
          const recipientName = recipient.name ?? null;
          return {
            to: [recipient.email as string],
            subject: personalizeText(subject, recipientName),
            html: renderBroadcastEmailHtml({
              subject,
              message,
              recipientName,
              recipientEmail: recipient.email as string,
              unsubscribeUrl,
              siteUrl
            }),
            text: formatBroadcastMessageText(message, recipientName, unsubscribeUrl)
          };
        })
      );
      status = "sent_to_resend";
    } catch (error) {
      console.error("Resend broadcast failure", error);
      status = "resend_failed";
    }
  } else if (webhookUrl) {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.BROADCAST_WEBHOOK_SECRET
          ? {
              Authorization: `Bearer ${process.env.BROADCAST_WEBHOOK_SECRET}`
            }
          : {})
      },
      body: JSON.stringify({
        channel,
        subject,
        message,
        recipients
      })
    });

    if (!response.ok) {
      status = "webhook_failed";
    } else {
      status = "sent_to_webhook";
    }
  }

  const draftId = String(formData.get("draftId") ?? "").trim();
  let campaignError = null;

  if (draftId) {
    const { error } = await supabase
      .from("broadcast_campaigns")
      .update({
        channel,
        subject: subject || null,
        message,
        recipient_count: recipients.length,
        status,
        provider
      })
      .eq("id", draftId);
    campaignError = error;
  } else {
    const { error } = await supabase
      .from("broadcast_campaigns")
      .insert({
        channel,
        subject: subject || null,
        message,
        recipient_count: recipients.length,
        status,
        provider
      });
    campaignError = error;
  }

  if (campaignError) {
    return {
      ok: false,
      message: campaignError.message
    };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/broadcasts");

  if (status === "no_recipients") {
    return {
      ok: true,
      message: `Logged the ${channel} update, but there are no opted-in recipients for this channel yet.`
    };
  }

  if (provider === "none") {
    return {
      ok: true,
      message:
        channel === "newsletter"
          ? `Saved newsletter update for ${recipients.length} recipients. Add RESEND_API_KEY and RESEND_FROM_EMAIL to actually send.`
          : `Saved SMS update for ${recipients.length} recipients. Add BROADCAST_WEBHOOK_URL to actually send SMS.`
    };
  }

  if (status === "resend_failed" || status === "webhook_failed") {
    return {
      ok: false,
      message: `The campaign was logged, but ${provider} returned an error for ${recipients.length} recipients.`
    };
  }

  return {
    ok: true,
    message:
      provider === "resend"
        ? `Sent newsletter update through Resend for ${recipients.length} recipients.`
        : `Sent ${channel} update to the configured webhook for ${recipients.length} recipients.`
  };
}

export async function sendTestBroadcast(
  _previousState: FormState,
  formData: FormData
): Promise<FormState> {
  if (!(await isAdminAuthenticated())) {
    return {
      ok: false,
      message: "Your admin session expired. Sign in again to send tests."
    };
  }

  const subject = String(formData.get("subject") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const testEmail = String(formData.get("testEmail") ?? "").trim().toLowerCase();

  if (!testEmail || !testEmail.includes("@")) {
    return {
      ok: false,
      message: "Please enter a valid test email address."
    };
  }

  if (!subject || !message) {
    return {
      ok: false,
      message: "Please enter both a subject and a message to send a test."
    };
  }

  if (!isResendConfigured()) {
    return {
      ok: false,
      message: "Resend is not configured. Add RESEND_API_KEY and RESEND_FROM_EMAIL to send test emails."
    };
  }

  try {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://alignmindsetinitiative.com.ng";
    const sampleUnsubToken = createUnsubscribeToken(testEmail);
    const unsubscribeUrl = `${siteUrl}/unsubscribe?token=${sampleUnsubToken}`;
    const testSubject = `[TEST] ${personalizeText(subject, "Test Subscriber")}`;
    const html = renderBroadcastEmailHtml({
      subject: testSubject,
      message,
      recipientName: "Test Subscriber",
      recipientEmail: testEmail,
      unsubscribeUrl,
      siteUrl
    });

    await sendResendEmail({
      to: [testEmail],
      subject: testSubject,
      html,
      text: formatBroadcastMessageText(message, "Test Subscriber", unsubscribeUrl)
    });

    return {
      ok: true,
      message: `Test email sent to ${testEmail}! Check your inbox.`
    };
  } catch (error) {
    console.error("Test email send failed:", error);
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Failed to send test email."
    };
  }
}

export async function saveBroadcastDraft(
  _previousState: FormState,
  formData: FormData
): Promise<FormState> {
  if (!(await isAdminAuthenticated())) {
    return {
      ok: false,
      message: "Your admin session expired. Sign in again."
    };
  }

  const id = String(formData.get("id") ?? "").trim();
  const channel = String(formData.get("channel") ?? "newsletter");
  const subject = String(formData.get("subject") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();

  if (!message && !subject) {
    return {
      ok: false,
      message: "Add a subject or message to save a draft."
    };
  }

  const supabase = createSupabaseServerClient();
  if (!supabase) {
    return {
      ok: false,
      message: "Database connection unavailable."
    };
  }

  if (id) {
    const { error } = await supabase
      .from("broadcast_campaigns")
      .update({
        channel,
        subject: subject || null,
        message,
        status: "draft"
      })
      .eq("id", id);

    if (error) {
      return { ok: false, message: error.message };
    }
  } else {
    const { error } = await supabase
      .from("broadcast_campaigns")
      .insert({
        channel,
        subject: subject || null,
        message,
        recipient_count: 0,
        status: "draft",
        provider: "none"
      });

    if (error) {
      return { ok: false, message: error.message };
    }
  }

  revalidatePath("/admin/broadcasts");
  return {
    ok: true,
    message: "Draft saved successfully."
  };
}

export async function deleteBroadcastCampaign(
  campaignId: string
): Promise<FormState> {
  if (!(await isAdminAuthenticated())) {
    return {
      ok: false,
      message: "Your admin session expired. Sign in again."
    };
  }

  const supabase = createSupabaseServerClient();
  if (!supabase) {
    return {
      ok: false,
      message: "Database connection unavailable."
    };
  }

  const { error } = await supabase
    .from("broadcast_campaigns")
    .delete()
    .eq("id", campaignId);

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/admin/broadcasts");
  return {
    ok: true,
    message: "Campaign deleted."
  };
}

export async function updateVolunteerStatus(formData: FormData) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin?error=session");
  }

  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");

  if (!id || !volunteerStatuses.includes(status as VolunteerStatus)) {
    redirect("/admin/volunteers?volunteerError=1");
  }

  const supabase = createSupabaseServerClient();

  if (!supabase) {
    redirect("/admin/volunteers?volunteerError=1");
  }

  const { error } = await supabase
    .from("volunteer_applications")
    .update({ status })
    .eq("id", id);

  if (error) {
    redirect("/admin/volunteers?volunteerError=1");
  }

  revalidatePath("/admin");
  revalidatePath("/admin/volunteers");
  redirect("/admin/volunteers?volunteerUpdated=1");
}

export async function submitVolunteerApplication(
  _previousState: FormState,
  formData: FormData
): Promise<FormState> {
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const skills = String(formData.get("skills") ?? "").trim();
  const motivation = String(formData.get("motivation") ?? "").trim();
  const valueAdd = String(formData.get("valueAdd") ?? "").trim();

  if (!name || !phone || !email || !skills || !motivation || !valueAdd) {
    return {
      ok: false,
      message:
        "Please complete every field so we can understand how you want to help."
    };
  }

  if (!email.includes("@")) {
    return {
      ok: false,
      message: "Add a valid email address."
    };
  }

  const supabase = createSupabaseServerClient();

  if (!supabase) {
    return {
      ok: true,
      message:
        "Application captured locally. Add Supabase credentials to store volunteer applications."
    };
  }

  const { error } = await supabase.from("volunteer_applications").insert({
    name,
    phone,
    email,
    skills,
    motivation,
    value_add: valueAdd,
    status: "new"
  });

  if (error) {
    return {
      ok: false,
      message: error.message
    };
  }

  await sendVolunteerApplicationNotifications({
    name,
    phone,
    email,
    skills,
    motivation,
    valueAdd
  });

  return {
    ok: true,
    message: "Thank you. Your volunteer application has been received."
  };
}

export async function toggleArticleUpvote(
  postId: string,
  slug: string,
  voterKey: string
): Promise<UpvoteState> {
  const supabase = createSupabaseServerClient();

  if (
    !supabase ||
    !postId ||
    !/^[a-z0-9-]+$/.test(slug) ||
    voterKey.length < 16 ||
    voterKey.length > 100
  ) {
    return {
      ok: false,
      message: "The upvote could not be saved. Please try again.",
      count: 0,
      upvoted: false
    };
  }

  const { data: existing, error: lookupError } = await supabase
    .from("post_upvotes")
    .select("id")
    .eq("post_id", postId)
    .eq("voter_key", voterKey)
    .maybeSingle();

  if (lookupError) {
    return {
      ok: false,
      message: "Upvotes are not available yet. Please try again shortly.",
      count: 0,
      upvoted: false
    };
  }

  const upvoted = !existing;
  const mutation = existing
    ? supabase.from("post_upvotes").delete().eq("id", existing.id)
    : supabase.from("post_upvotes").insert({
        post_id: postId,
        voter_key: voterKey
      });
  const { error: mutationError } = await mutation;

  if (mutationError) {
    return {
      ok: false,
      message: "The upvote could not be saved. Please try again.",
      count: 0,
      upvoted: Boolean(existing)
    };
  }

  const { count } = await supabase
    .from("post_upvotes")
    .select("id", { count: "exact", head: true })
    .eq("post_id", postId);

  revalidatePath(`/blog/${slug}`);

  return {
    ok: true,
    message: upvoted ? "Upvoted." : "Upvote removed.",
    count: count ?? 0,
    upvoted
  };
}

export async function submitArticleComment(
  _previousState: CommentFormState,
  formData: FormData
): Promise<CommentFormState> {
  const postId = String(formData.get("postId") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const content = String(formData.get("comment") ?? "").trim();
  const website = String(formData.get("website") ?? "").trim();
  const submissionId = crypto.randomUUID();

  if (website) {
    return {
      ok: true,
      message: "Your comment has been added.",
      submissionId
    };
  }

  if (name.length < 2 || name.length > 80) {
    return {
      ok: false,
      message: "Add your name so readers know who is speaking.",
      submissionId
    };
  }

  if (!email.includes("@") || email.length > 254) {
    return {
      ok: false,
      message: "Add a valid email address. It will not be displayed.",
      submissionId
    };
  }

  if (content.length < 2 || content.length > 2000) {
    return {
      ok: false,
      message: "Comments should be between 2 and 2,000 characters.",
      submissionId
    };
  }

  if (!postId || !/^[a-z0-9-]+$/.test(slug)) {
    return {
      ok: false,
      message: "This article could not be identified. Refresh and try again.",
      submissionId
    };
  }

  const supabase = createSupabaseServerClient();

  if (!supabase) {
    return {
      ok: false,
      message: "Comments are not available right now.",
      submissionId
    };
  }

  const { data: post } = await supabase
    .from("posts")
    .select("id")
    .eq("id", postId)
    .eq("status", "published")
    .maybeSingle();

  if (!post) {
    return {
      ok: false,
      message: "Comments are only available on published articles.",
      submissionId
    };
  }

  const { error } = await supabase.from("post_comments").insert({
    post_id: postId,
    name,
    email,
    content,
    status: "approved"
  });

  if (error) {
    return {
      ok: false,
      message: "Your comment could not be added. Please try again.",
      submissionId
    };
  }

  revalidatePath(`/blog/${slug}`);

  return {
    ok: true,
    message: "Your comment has been added.",
    submissionId
  };
}

export async function updateNewsletterPopupSetting(
  enabled: boolean
): Promise<PopupSettingState> {
  if (!(await isAdminAuthenticated())) {
    return {
      ok: false,
      message: "Your admin session expired. Sign in again to change settings.",
      enabled: !enabled,
      revision: 1
    };
  }

  const supabase = createSupabaseServerClient();

  if (!supabase) {
    return {
      ok: false,
      message: "Supabase service role credentials are required.",
      enabled: !enabled,
      revision: 1
    };
  }

  const { data: current, error: readError } = await supabase
    .from("site_settings")
    .select("newsletter_popup_enabled, newsletter_popup_revision")
    .eq("id", "global")
    .maybeSingle();

  if (readError) {
    return {
      ok: false,
      message: "Run the latest schema in Supabase before changing this setting.",
      enabled: !enabled,
      revision: 1
    };
  }

  const currentRevision = current?.newsletter_popup_revision ?? 1;
  const nextRevision =
    enabled && current?.newsletter_popup_enabled === false
      ? currentRevision + 1
      : currentRevision;

  const { error } = await supabase.from("site_settings").upsert({
    id: "global",
    newsletter_popup_enabled: enabled,
    newsletter_popup_revision: nextRevision
  });

  if (error) {
    return {
      ok: false,
      message: "The popup setting could not be updated. Please try again.",
      enabled: current?.newsletter_popup_enabled ?? !enabled,
      revision: currentRevision
    };
  }

  revalidateTag("site-settings");
  revalidatePath("/", "layout");
  revalidatePath("/admin");

  return {
    ok: true,
    message: enabled
      ? "The newsletter popup is active again."
      : "The newsletter popup is now paused.",
    enabled,
    revision: nextRevision
  };
}

type BookCheckoutProduct = {
  slug: string;
  title: string;
  amount: number;
  currency: string;
  description: string;
  redirectPath: string;
  txPrefix: string;
  meta?: Record<string, string | number | boolean>;
};

async function initiateBookCheckout(
  formData: FormData,
  product: BookCheckoutProduct
): Promise<CheckoutState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();

  if (name.length < 2) {
    return {
      ok: false,
      message: "Add your name so we can identify your order."
    };
  }

  if (!email.includes("@")) {
    return {
      ok: false,
      message: "Add a valid email address for delivery and receipt."
    };
  }

  const txRef = `${product.txPrefix}-${Date.now()}-${crypto
    .randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;
  const supabase = createSupabaseServerClient();
  const redirectUrl = `${site.url.replace(/\/$/, "")}${product.redirectPath}`;

  if (supabase) {
    await supabase.from("book_orders").insert({
      tx_ref: txRef,
      customer_name: name,
      customer_email: email,
      customer_phone: phone || null,
      product_slug: product.slug,
      amount: product.amount,
      currency: product.currency,
      status: "pending"
    });
  }

  const checkout = await initializeFlutterwavePayment({
    txRef,
    amount: product.amount,
    currency: product.currency,
    redirectUrl,
    customer: {
      name,
      email,
      phonenumber: phone || undefined
    },
    title: product.title,
    description: product.description,
    meta: {
      product_slug: product.slug,
      ...product.meta
    }
  });

  if (!checkout.ok || !checkout.link) {
    return {
      ok: false,
      message: checkout.message
    };
  }

  if (supabase) {
    await supabase
      .from("book_orders")
      .update({
        payment_link: checkout.link
      })
      .eq("tx_ref", txRef);
  }

  redirect(checkout.link);
}

export async function initiateBookBundleCheckout(
  _previousState: CheckoutState,
  formData: FormData
): Promise<CheckoutState> {
  return initiateBookCheckout(formData, {
    slug: bookBundle.slug,
    title: bookBundle.title,
    amount: bookBundle.bundlePrice,
    currency: bookBundle.currency,
    description: `4-book Align Mindset bundle for ${bookBundle.currency} ${bookBundle.bundlePrice}.`,
    redirectPath: "/books/thank-you",
    txPrefix: "AMI-BOOKS",
    meta: {
      book_count: bookBundle.books.length
    }
  });
}

export async function initiateAskForHelpCheckout(
  _previousState: CheckoutState,
  formData: FormData
): Promise<CheckoutState> {
  if (!process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH || !isResendConfigured()) {
    return {
      ok: false,
      message: "Instant digital delivery is still being configured. Please check back shortly."
    };
  }

  if (!(await isAskForHelpDigitalFileReady())) {
    return {
      ok: false,
      message: "The digital edition is being prepared. Please check back shortly."
    };
  }

  return initiateBookCheckout(formData, {
    slug: askForHelpBook.slug,
    title: askForHelpBook.title,
    amount: askForHelpBook.price,
    currency: askForHelpBook.currency,
    description: `${askForHelpBook.title} digital edition.`,
    redirectPath: "/books/ask-for-help/thank-you",
    txPrefix: "AMI-ASK-HELP",
    meta: {
      order_type: "digital_purchase",
      format: askForHelpBook.format
    }
  });
}

export async function publishAskForHelpDigitalFile(): Promise<UploadState> {
  if (!(await isAdminAuthenticated())) {
    return { ok: false, message: "Your admin session expired. Sign in again." };
  }

  if (!(await isAskForHelpDigitalFileReady())) {
    return { ok: false, message: "Supabase has not received the PDF yet." };
  }

  const delivery = await deliverPendingAskForHelpOrders();
  revalidateTag("ask-for-help-edition");
  revalidatePath("/admin/orders");
  revalidatePath("/books/ask-for-help");

  return {
    ok: true,
    message: delivery.sent
      ? `PDF published. ${delivery.sent} waiting order${delivery.sent === 1 ? "" : "s"} delivered.`
      : "PDF published. New paid orders can now download it instantly."
  };
}

export async function resendBookDelivery(formData: FormData) {
  if (!(await isAdminAuthenticated())) {
    return;
  }

  const orderId = String(formData.get("orderId") ?? "");

  if (orderId) {
    await resendAskForHelpDelivery(orderId);
    revalidatePath("/admin/orders");
  }
}
