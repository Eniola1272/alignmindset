# Align Reader: experience review

## Master prompt

Act as a product designer, accessibility reviewer and QA engineer for Align Reader.
Start at /library without reading the implementation. Can a reader find something
worth reading, start it, stop, and get back to the same place tomorrow? Judge
success by completed tasks and control over personal data, not screenshots alone.

Run each journey as a first-time guest, then as a returning reader using a phone
and a laptop. Use disposable accounts and synthetic data. Include a Google account
with a photo, one without a photo, and a reader using only email. Never include
personal addresses, invitations, credentials or private book content in reports.

1. Start an essay without signing in. Increase text size, switch theme, try read-aloud,
   bookmark a sentence and resume after a reload. Can the reader tell where they are?
2. Import a PDF and an EPUB. Explain where each was saved using only visible cues.
   Try an unreadable file, poor connectivity, a full library and two conflicting saves.
   Check what survives cancel, delete and sign-out before confirming any action.
3. Search Discover, start an audiobook, switch views, reopen the player and return to
   results. Check for lost filters, playback resets, accidental starts and covered controls.
4. Sign in while guest titles exist. Find the profile, change a goal and move selected
   guest files. Verify another account cannot see them. Block the avatar request.
   Confirm private name, email and photo never replace leaderboard or club aliases.
5. Compare today's activity to the goal. Join and leave a challenge, inspect the
   rankings and follow a club invitation from a signed-out tab. Identify what is
   shared before joining and whether sign-in returns to the intended destination.

For each task record starting state, actions, expected and observed outcome, extra
steps, recovery path and whether it was completed unaided. Repeat key flows at
320, 390, 768 and 1360 CSS pixels, with keyboard only, 200% zoom and a screen
reader. Check visible focus, accessible names, contrast, reachability, long text,
dialog dismissal, back navigation, empty results and loading or retry states.
Inspect the code after testing to explain failures. Label untested cases and
distinguish simulations from real-device checks. Never infer user sentiment.

Return the three most costly issues first. For each, give the route, repro,
reader impact, smallest repair and a repeatable acceptance test. Classify data
loss or privacy exposure as critical, blocked or misleading journeys as high,
repeat friction as medium, and cosmetic issues as low. Preserve working flows.
After changes, repeat the failed path and one adjacent journey. Report unresolved
issues separately from fixes.

## Findings, 2 January 2027

Browser walkthrough in local Chrome, including 320, 375, 390, 768 and 1360 px
views. Authentication, profile images and account data were simulated. This is
an expert review, not a user study.

### Addressed

| Priority | Evidence and impact | Acceptance check |
| --- | --- | --- |
| High | Signing in replaced the guest shelf without explaining where the books went. A reader could reasonably think work was lost. | With guest work on the shelf, sign in there. Review imports leads to the private sync controls. Importing missing progress preserves existing account records. |
| Medium | The account button displayed one email letter even for Google accounts. The name and goal editor lived under Activity; sync and sign-out were in a different dialog. | Open the avatar, change the name and goal, then check Activity. Test a failing save and a blocked photo. Both the header and profile should fall back to initials. |
| Medium | Six browsing pages exposed different destinations. The mobile shelf hid the navigation, and its document measured 321 px at 320 px. | Use the same menu to reach every browsing page at 320 px without horizontal overflow. Return to the shelf from the logo. The reading surface keeps its compact controls. |
| Medium | Sign-in from challenges or rankings sent readers back to the shelf. | Test that only known reader pages or a valid invitation can be restored. A custom redirect must fall back to the library. |

### Next fixes

1. **Medium: preserve browsing context.** Select Bookmarked, open a title, then
   use Library. The shelf resets to All. Search Discover for Sherlock, open a
   recording and return via Discover; the query disappears. Preserve the last
   filter, query and scroll position per tab and reader, with a visible reset.
   Verify a second account and a fresh tab do not inherit the query.
2. **Low: reduce the distance to the shelf.** At 390 px the three shortcut rows
   repeat menu destinations above the books. At 320 px Bookmarked wraps onto
   a row by itself. Compare a compact shortcut layout against the current one:
   keep search and all filters reachable and measure how far readers scroll
   to select a book. Do not sacrifice the one-tap Resume action.

### Still to verify

Run live Google consent and cross-device account isolation on staging. Test iOS
Safari and Android speech, real background audio, keyboard-only navigation,
screen readers, 200% zoom and interrupted uploads. The local checks verified a
saved guest bookmark, the mini-player staying mounted, a failed profile save
followed by retry, profile-to-Activity consistency, guest progress import, and
sign-out. They do not establish that audio remains audible on a locked phone.

## Android feedback follow-up

Applied the master prompt to three reported journeys: import, turning pages, and
listening while viewing an original PDF. This was a focused pass, not a new
end-to-end accessibility or physical-device audit.

| Priority and report | Change | Verification |
| --- | --- | --- |
| High: Chrome on Samsung A06 offered media but not the expected books. | The Add book dialog shows the storage destination. Separate PDF and EPUB choices request Downloads where supported or use a single document MIME. Browse all files omits filters. The parser still validates the selected book. | Checked chooser filters, invalid image rejection, and a simulated Downloads picker with an extensionless PDF. The native Samsung picker was not reproduced. |
| Medium: swiping and scrolling did not change pages on Redmi 14C. | Continuous scroll replaces edge gestures. Book mode keeps vertical movement within the current page. Horizontal swipes work in both modes. | Checked a single touch gesture across a PDF boundary, jumping to page 70 of 80, Home/End, an EPUB bookmark and PDF reload in Chrome. |
| High: controls skipped sentences instead of pages, and Play hid the PDF on Tecno Pop 7 Pro. | Page or chapter buttons flank Play. Sentence steps are in Reading settings. Full page and Reading text share narration. | With simulated speech, checked switching to the original PDF on page 9 and continuing to page 10. Checked hover and focus labels and settings at 320px. |

### Continuous reading and listening

Reading settings > Page navigation defaults to Continuous scroll. Nearby pages
are rendered on demand. Reading text reflows extractable PDF text in memory;
it does not rewrite the file or create an EPUB download. Full page keeps the
original layout. Reading speed starts at 1.15x for new preferences. Saved speeds
are retained. Check punctuation and pacing with a real voice on each device.

Minimize returns to the shelf. The library layout owns one playback session.
Opening a different book, closing the player or leaving the library ends it.
Verified the same audio element survived minimize and expand. Simulated speech
continued in the bar, and page/chapter changes, pause, resume and close worked.
No lock-screen or background playback guarantee.

**Retest on devices after deployment:** Use a local, non-sensitive PDF in
Downloads. Try both PDF and Browse all files, cancel and retry. Check the
destination with sync on and off. Scroll through several pages without a forced
stop. Reverse, switch to Book, and check horizontal turns.
Listen in Full page across a page break, switch to Reading text, then reopen a
bookmark. Confirm audible speech, actual folder availability and pinch zoom on
the three reported phones. Image-only scans still require OCR.
