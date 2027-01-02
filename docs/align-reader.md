# Align Reader | Master plan

**Promise:** Close the book mid-thought. Open it tomorrow, press Listen and pick up at the same sentence. Measure this by the number of actions to resume (one from the shelf), not minutes spent in the app.

## Product research and limits

- [DCN Store](https://dcnsermons.org/store) separates its catalogue and bag from [Your library](https://dcnsermons.org/library). The public [book page](https://dcnsermons.org/book) showed a waitlist, not the reading interface. Public HTML observations only. No access to a personal account, reader code or paid content; DCN's rendering, entitlement and progress mechanisms are unknown.
- [Prestigio's Android listing](https://play.google.com/store/apps/details?id=com.prestigio.ereader) describes recent books, covers/list, themes, voice reading and synced position. Treat these as product references, not an implementation to copy.
- Align already has a PDF, not an EPUB, delivery pipeline. The first release should work with what a customer bought. A browser can also be useful before a purchase. No ads, newsletter interruptions, or mandatory signup.

## Experience and ownership

1. Keep discovery, pricing and Flutterwave at /books. Put /library inside this Next.js site with a dedicated chrome-free reading layout; the store and shelf link to each other. Opening a book navigates to /library/[id]. Back returns to the shelf.
2. On a new device feature a free Align essay. Then prioritize the last unfinished read. A cover, title, byline, true position and progress belong together. Filter by status, search and switch view. Guest books stay on this device. Signed-in readers can sync personal PDFs or choose local-only imports.
3. Allow free essays, local PDFs and verified purchases. Purchase confirmation and Resend both offer Read and Download. Exchange the existing personal order capability for a same-site HTTP-only cookie and redirect to a clean URL. Recheck the order, product and token before issuing a temporary storage URL. No paid book or secret in public assets, client bundles or persistent local file storage. Browser access is not DRM; a personal link is a bearer credential. Use HTTPS, redact URLs in logs, offer removal on shared devices. Do not count reading as a download.
4. Use one position for sight and sound: source page + sentence, never a screen pixel. Keep completion explicit or finish on narration end. Return to any bookmarked position. Keep skin, type size, voice and speed across books. Use a quiet header and reachable bottom controls, readable line lengths, keyboard navigation and text labels for assistive tech. Don't play on load unless explicitly requested. Do not move on a stale speech event.
5. On a scan with no text, preserve the original page and explain why speech isn't available. On an unsupported voice/device, leave reading intact. Avoid promising background or offline speech. Some system voices may send text to their provider.

## Technical choices and release gates

**First vertical slice:** Next.js App Router and TypeScript, CSS Modules and Lucide. Use the project's local essays as short reads. [PDF.js](https://mozilla.github.io/pdf.js/examples/) in a locally bundled worker renders originals and extracts text per page. Do not parse PDFs with regex or use an iframe as the reading engine. [IndexedDB via idb-keyval](https://github.com/jakearchibald/idb-keyval) for personal files; small local records for position and preferences. Browser storage can be cleared or evicted. [Web Speech](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis) first, with language/voice discovery and short utterances. No narration API bill or new cloud provider. Supabase Storage, book_orders, Flutterwave and Resend remain authoritative for the paid edition.

Test: clean shelf, progress per title across reload, bookmarks, search, list, mobile widths, real multi-page text PDF, scan fallback, invalid import, unsupported speech, pause/restart, rapid page switches, missing/invalid/paid/revoked order. Use fixtures for payment tests. Before launch check Safari/iOS and Android on real devices, a real authorized order in staging, Resend link rewriting, and a long book on a low-memory phone. Do not infer audio quality from mocked speech.

## Readerboard phase 1: accounts and continuity

1. Run [reader.sql](../supabase/reader.sql) once in Supabase SQL Editor after the existing schema. It uses the existing set_updated_at trigger function. Only authenticated owners can read and write their own positions. No service key is used for progress. See [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security).
2. Set NEXT_PUBLIC_SITE_URL to the canonical HTTPS origin in production and keep the existing Supabase URL, anonymous key and server-only service role key. In Supabase Auth URL Configuration, allow the exact callback on each host, e.g. https://alignmindset.vercel.app/library/callback and http://127.0.0.1:3044/library/callback. Use the same host throughout.
3. Enable email signups and [email magic links](https://supabase.com/docs/guides/auth/auth-email-passwordless). Use the default ConfirmationURL template, not a numeric code. Open the newest link in the same browser that requested it. Configure Supabase Auth SMTP separately from the site's Resend API integration for external users.
4. Enable [Google in Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google). Register the provider callback shown in Supabase (the project's /auth/v1/callback URL) with Google, then enter the Google client ID and secret in Supabase. Reader sessions use [server-side PKCE](https://supabase.com/docs/guides/auth/server-side/nextjs) with HTTP-only cookies scoped to /library. Admin sign-in is separate.
5. In staging, sign in on two browsers, requesting a separate link on each. Read and bookmark an essay, then reopen on the other device. Change both positions before saving and verify the choice of local or cloud version (including its bookmarks). Test sign-out, a different reader and database policy isolation. Check a paid and a revoked Ask for Help order. Confirm email delivery, Google consent, refresh and return links on the deployed host.

Align catalogue titles and synced personal books share progress and bookmark sync. Guest positions can be imported from My profile when there is no account record. Progress writes are batched and retried on reconnect or reopening the title. Voice and display preferences stay in this browser, separated by account. Signing out clears reader and claim cookies; it does not delete local files. The guest shelf is separate. Signing in with the verified checkout email restores paid Ask for Help access; guest order links still work.

### My profile

Open **My profile** at /library/profile from the avatar, the compact menu, or Activity > Edit profile & goal. It shows private account details, today's time, streak and points, preferences, guest imports, file sync for this browser and sign-out. The audiobook mini-player remains available. A guest can set a local goal and sign in from the page. The profile route is not a public user directory.

Google name and photo come from the [linked Supabase identity](https://supabase.com/docs/guides/auth/identities) or user metadata. The private display name takes priority over the Google name. [Google may omit the photo](https://developers.google.com/identity/openid-connect/openid-connect); a missing or broken image uses initials. Only HTTPS Google photo hosts are accepted. No Gmail mailbox access, additional API key, photo upload or new SQL migration is needed. Keep the [standard Google profile scopes](https://supabase.com/docs/guides/auth/social-login/auth-google) enabled. Leaderboard and club identities remain separate.

See the [UX review prompt and findings](align-reader-ux.md) for the first-run, signed-in and mobile checks.

## Personal PDF and EPUB cloud sync

Run [reader-pdfs.sql](../supabase/reader-pdfs.sql) after reader.sql in the same Supabase project. No extra environment keys. Check that the project Storage limit permits the intended file size. Keep the reader-pdfs bucket private; do not add public object policies. Deploy the application changes as well.

- Sign in on both devices with the same account. New signed-in imports sync by default. Under My profile, turn off **Sync new PDFs and EPUBs across devices** for device-only imports in this browser. Old files never upload automatically. From the original browser and site, choose **Sync PDF** or **Sync EPUB** next to an existing book. For a guest file choose **My profile > Import guest PDFs and EPUBs**, select the file and confirm. Keep the tab open until synced. Refresh the other shelf to see changes.
- Uploads go directly to [private Supabase Storage](https://supabase.com/docs/guides/storage/buckets/fundamentals) using a [signed upload URL](https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl). Only the reader's verified session can request a URL for their own account. A file's content digest determines its ID, not its filename. The server checks object size and MIME before listing. Covers are loaded separately. Other devices fetch the file on open with a five-minute URL. Treat signed links as private.
- Failed uploads retain the original local file. Retry with Sync PDF. An interrupted upload can leave a pending reservation; monitor rows with ready=false, reconcile with Storage and remove abandoned objects through the Storage API before deleting old reservations. Deleting a cloud book removes its remote file, metadata and progress plus the current browser's account copy. Separate guest and other devices' local copies remain. Remove the user's objects before deleting a reader account.
- **Future Pro/Plus candidate:** personal PDF cloud sync incurs ongoing storage, download bandwidth and thumbnail database costs. No subscription is required today. Current limits are 50 MiB per PDF, 500 MiB of reserved file sizes and 250 entries per account. Before monetization, meter actual stored bytes and egress, automate orphan cleanup and enforce tier allowances on the server. Keep guest/local reading free and preserve read, export and delete access on downgrade.
- Staging checks: test a real upload, retry and deletion, compare the cover, progress and bookmarks on mobile, and verify a different account cannot list or download the file. Test the guest import and local-only toggle separately.

## Readerboard phase 2: private activity

Run [reader-activity.sql](../supabase/reader-activity.sql) after reader.sql. No new environment variables. Open /library/activity from the shelf. No guest history is imported for scoring. Personal scores remain private even if you join the weekly leaderboard.

- Visible, focused reading starts on interaction with the reading area or playback controls. It stops after 60 seconds without interaction, on pause, while a panel is open or when the reader loses focus. Listening requires a started speech utterance. Timing is sampled once per second. Neither a saved position nor marking a title finished awards credit.
- An essay is one source page. PDF page numbers come from the source PDF, not the current font size. Ten cumulative active seconds on a page earn one point once per edition. A combined minute each Lagos calendar day earns five points and a streak day. Today's unfinished day does not break yesterday's streak. Keep the page threshold in the SQL function and activity.ts aligned.
- The server checks the reader, title, purchase access and page range. It derives the paid edition from the private PDF and caches the page count and file fingerprint. Publishing invalidates that cache. Essay edition 1 should be bumped when content changes materially. The database deduplicates wall-clock seconds across account sessions, limits accepted timestamps and stores daily totals and per-page time. Client observations are estimates, not proof of reading. Do not use these numbers for prizes.
- Signed-in activity is sent in 15-second batches and flushed on exit. Failed batches retry for up to 90 seconds while the reader stays open. An offline exit or inaccurate device clock can lose time. Reopening the activity page refreshes the totals; a final batch can arrive just after navigation. Progress and bookmark synchronization remain independent.
- Staging checks: run a timed session, listen and pause, revisit a credited page, open the same account on two devices and verify no additional page award. Confirm another reader cannot see the first user's totals. Test a purchased PDF and a revoked order. Keep rankings opt-in for future releases.

## Readerboard phase 3: personal dashboard

Apply [reader-profiles.sql](../supabase/reader-profiles.sql) after the reader, activity and PDF scripts, then deploy. No new keys. Open **Library > Activity > Edit profile & goal**. A display name is optional. Choose 1 to 240 minutes per day (default 15). Account settings are private and load when opening the page. Guest settings stay in this browser. Without the profile table, activity remains accessible but signed-in goal editing is unavailable.

- **Account** combines Align titles and new sessions with synced PDFs. The server checks the account's ready PDF metadata and declared page bounds. A file digest identifies the edition. Removing a PDF preserves daily totals and per-page credit so uploading the same file won't award a page twice. Never use self-reported PDF page counts for prize rankings.
- **This device** retains earlier personal PDF history and new device-only PDF sessions. No history is moved or summed across views. The same daily target applies separately to each view. Refresh the other device to see recent account changes.
- The ring counts today's active reading and listening. The Monday-first calendar highlights days with at least one minute, independent of the goal. Select a date for time and new pages. Five milestones come from the full history of the selected view, including the longest streak. No public profiles.
- Staging: change the goal and name on desktop and reopen on mobile. Read a synced PDF for a minute and check Account on both devices. Check a local-only PDF separately. Verify other users cannot select or change this profile. Confirm guest persistence, Lagos midnight, a failed save and a retry.

## Readerboard phase 4: opt-in weekly leaderboard

Apply [reader-leaderboard.sql](../supabase/reader-leaderboard.sql) after reader-activity.sql before deploying. No new keys. Open **Library > Leaderboard** at /library/leaderboard. If the migration is missing, signed-in readers see an unavailable message.

- Any signed-in reader can view standings. Joining requires a unique alias separate from the private profile. Membership continues across weeks until the reader leaves. Leaving removes the listing on the next refresh and releases the alias without deleting activity.
- Each Monday at midnight in Lagos starts a new week. Count recorded account reading and listening time, including synced PDFs and minutes from earlier this week. Cap the combined total at 60 minutes per day, then round the weekly sum down to whole minutes. No page bonuses, guest or device-only time. These are estimates, not proof of reading; do not award prizes based on them.
- A minute earns a place. Ties share rank. Show 25 entries, breaking display ties by alias, plus the viewer's own result even outside the first 25. The database returns aliases, ranks, minutes and a self flag, not account identifiers, reading lists or daily details.
- Run [the SQL checks](../tests/reader-leaderboard.sql) only in a disposable database. In staging check two accounts, private defaults, duplicate aliases, renaming, leaving and refreshing on the other device. Verify the Monday rollover and that listening continues when opening the board.

## Readerboard phase 5: weekly challenges

Run [reader-challenges.sql](../supabase/reader-challenges.sql) once after [reader-activity.sql](../supabase/reader-activity.sql), then deploy. No new keys or leaderboard membership required. Open **Library > Weekly challenges** at /library/challenges.

- Signed-in readers choose one target (60, 120 or 210 minutes) per Monday-to-Sunday week in Lagos. The suggested pace is optional. A new week requires joining again. Changing targets preserves time. Leaving removes only the current week's entry.
- All account reading and listening seconds since Monday count, including time before joining. Round down once to whole minutes. Unlike leaderboard scores, challenge totals have no daily cap. Guest activity and device-only PDFs do not count.
- Participants see only their own minutes and results for the last four weeks they joined, plus aggregate participant counts per current target. No names, book details or individual results are shared with others. The page refreshes every minute while visible and on focus.
- Run [challenge SQL checks](../tests/reader-challenges.sql) only in a disposable database. In staging join midway through a week, listen on another device, refresh, switch targets and leave. Check that previous weeks stay intact, challenge membership never enrolls a reader in the leaderboard, and no one else can change their target.

## Readerboard phase 6: friends and private clubs

Run [reader-clubs.sql](../supabase/reader-clubs.sql) after reader-activity.sql and deploy. No extra keys or OAuth redirect changes. Open **Library > Friends & clubs** at /library/clubs. Existing individual challenges and the leaderboard are independent.

- Invite one friend or create a named club. Pick an alias for this group and a recurring target of 60, 120 or 210 minutes per person. Members see aliases and weekly account minutes capped at that target, including minutes already recorded since Monday. Scores reset Monday at midnight in Lagos. There is no shared reading list or club history.
- Share the single-use link privately. Anyone holding it can sign in and accept until it expires after seven days or the host revokes it. The preview reveals the host alias, club name and target, not member details. The fragment is sent in a server action, not in the provider callback URL. A short-lived HTTP-only cookie returns readers to the invitation after sign-in. Use the same browser and origin for sign-in.
- Generate a new link for each additional club member. Removing a member also revokes any pending link. Either friend can end a friendship. Members can leave a club; the host can delete it for everyone. Personal activity is never removed. Refresh to see changes from another device.
- Run [club SQL tests](../tests/reader-clubs.sql) only on a disposable database. In staging, open a link signed out, return via email and Google, join from mobile, check the target cap, and verify that removed members lose access. Test expired and forwarded links. Keep invitation values out of logs and analytics.

## Open Library: curated audiobooks

Open **Library > Discover** at /library/discover. The initial English collection contains 60 LibriVox editions in seven collections. Search title, author or narrator, filter by length and browse featured picks. The 49 matching text links open Project Gutenberg book pages, not a synchronised transcript or an in-app EPUB. Audio streams directly from Internet Archive on demand; we store the covers and manifest, not the recordings. No BookTapes service, YouTube API, new database tables or API keys are needed.

- Use Add to shelf to save without playing. Starting playback also saves the book. Removing a title from the shelf retains its position and bookmarks. The mini-player stays active on Discover, My library, Activity, Leaderboard, Challenges and Friends & clubs. Opening a different book or leaving the library stops playback. The sleep timer is per session; suspended browsers can delay it.
- The existing reader_positions protocol uses lv-<recording ID>, onShelf, a zero-based track index (page) and whole seconds (sentence). Percentages use track lengths, not chapter count. Only the last ended event marks completion. Guest state stays local. Signed-in sync needs reader.sql; account listening activity needs reader-activity.sql. Only active foreground playback counts toward goals. Each distinct track counts as one source page for credit, not one point per seek.
- To refresh, review the pinned IDs and titles in scripts/audiobooks.mjs, run node scripts/audiobooks.mjs from the repository root on Node 24, inspect diffs and run tests. Keep recordings stable; changing chapter order requires migrating positions. Data comes from the [LibriVox API](https://librivox.org/api/info); use [canonical links](https://www.gutenberg.org/policy/linking.html) for Project Gutenberg. Credit narrators and check the [US public-domain scope](https://librivox.org/pages/public-domain/), local recording, translation and artwork rights, and hosting terms before launch in each market.
- Release checks: sample playback on iOS and Android, throttled connections and broken links. Test saved vs removed books, device conflicts, background interruption, long chapters and source availability. No offline copy, guaranteed background playback or account-independent sync.

## Personal EPUBs

For an existing private PDF library, run [reader-epub.sql](../supabase/reader-epub.sql) once in Supabase SQL Editor before deployment. For a new installation use reader.sql and the updated reader-pdfs.sql. No new keys. The existing private bucket, metadata table, storage quotas and sync preferences are shared. The object path uses the correct extension and the ID prefix distinguishes EPUB from PDF. Local-only reading needs no migration.

- Open **Library > Add book**. Reflowable, unencrypted EPUBs with UTF-8 XHTML are supported. The app uses Prose Reader archive-reader and CFI (MIT), zip.js (BSD-3-Clause) and the existing React reading view. It renders text, headings and local raster images rather than embedding publisher HTML. No publisher CSS, scripts, remote resources, interactive media, protected resources or fixed layout. Some font-obfuscated editions also contain encryption.xml and are rejected. Limits: 50 MiB file, 200 MiB expanded, 5,000 files, 20 MiB per file inside, 4 MiB per section.
- **Contents** opens the published navigation or fallback sections. A section is a spine document, not a screen of text; it counts as one page for Readerboard. Progress is estimated from document sizes and the current sentence. Positions and bookmarks carry a CFI and a short quote fallback in the existing private position record. Narration skips textless sections. Browser voice support and pronunciation vary.
- Staging: use an authorized book with multiple sections. Import on desktop, bookmark, change text size, check the same passage on mobile and use Read aloud across a section break. Check a local-only import, private upload, retry, guest import, account isolation and deletion. Test long chapters on iOS and Android. Store purchases still use the existing PDF delivery flow.

## Remaining roadmap

**Long-form reading.** Add highlights, annotations, notes export and full-text search. Test complex PDFs for reading order; offer publisher-corrected narration text, opt-in OCR for scans. Add a TTS sleep timer, pronunciation overrides and an optional "one thing I'll try" note going into the existing 90-day plan only with consent.

**Discovery.** Expand the curated catalogue and recommend related titles by collection and author without sharing personal reading history.

**Later: offline and audio.** Installable PWA, opt-in downloads with storage budgets and purge controls. Never cache private routes in shared caches. Assess licensed chapter audio with timecodes and Media Session for reliable screen-off listening. Only consider native apps after measuring browser limits. Track aggregate resume failures and time-to-first-page, not text, book titles, private notes or capabilities.

## Master prompt for implementation

> You are the product engineer for Align Reader inside Align Mindset. Read this plan, inspect the actual checkout, access checks and UI conventions, and implement the next unshipped slice end to end. Favor the fewest taps between opening the shelf and resuming the exact passage. Keep store and library distinct. Use original art, actual authorized content and honest progress. Reading and listening share one stable locator. Make every visible control work with touch and keyboard. Preserve existing PDF purchases and downloads, never unlock on client claims, and never send private text to a new service without consent. Exercise success, interrupted, unauthorized and empty states with tests and phone/desktop screenshots. Record what works, what is still local, and what needs a real device or deployment. Do not call a planned feature shipped.
