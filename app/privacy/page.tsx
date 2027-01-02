import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { site } from "@/lib/site";

export const metadata = {
  title: "Privacy"
};

export default function PrivacyPage() {
  return (
    <article className="legalPage">
      <div className="shell legalShell">
        <Link className="backLink" href="/">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to home
        </Link>
        <span>Privacy</span>
        <h1>How we handle your information.</h1>
        <p className="legalLead">
          This page explains the information Align Mindset Initiative collects
          through this website and how it is used.
        </p>

        <section>
          <h2>Information you choose to share</h2>
          <p>
            We may collect your name, email address, phone number, comments,
            volunteer application details, and other information you submit
            through our forms.
          </p>
        </section>
        <section>
          <h2>How we use it</h2>
          <p>
            We use this information to send requested updates, respond to
            applications or enquiries, manage community activities, improve our
            resources, and operate the website. We do not sell your personal
            information.
          </p>
        </section>
        <section>
          <h2>Align Reader</h2>
          <p>
            If your Google account provides a name and photo, we use them in
            your private reader profile. Your browser loads the photo from
            Google. We do not share it with club members or the leaderboard.
          </p>
          <p>
            When you sign in, new PDFs and EPUBs sync to your private library by default.
            We store the file, cover, book details, reading position and bookmarks
            in Supabase so you can read on your other devices. You can turn off
            sync for new books in My profile on each device. Guest files stay
            in your browser unless you choose to import them. EPUB positions and
            bookmarks include up to 32 characters of text to help restore your place.
          </p>
          <p>
            Deleting a synced PDF or EPUB removes the cloud copy and its saved position
            and bookmarks. Separate local copies on other devices and guest
            copies remain until you remove them there.
          </p>
          <p>
            Readerboard stores your optional display name, daily goal and activity
            privately in your account. For Align titles, audiobooks and synced books, we record
            active reading and listening time and page counts. Deleting a book
            leaves your activity totals and page credit history intact. Guest
            activity and reading time for device-only books stay in this browser.
          </p>
          <p>
            If you join the weekly leaderboard, other signed-in readers can see
            your chosen alias, rank and weekly minutes, including activity from
            earlier that week. We don't show your email, private profile or book
            titles on the leaderboard. You stay enrolled until you leave. Leaving
            removes your listing without deleting your private activity.
          </p>
          <p>
            Weekly challenges are separate from the leaderboard. We save the
            weeks you join and your chosen targets so you can review your
            results. Other signed-in readers see only the number of readers
            who joined each target. Leaving removes your current entry without
            deleting reading time or previous results.
          </p>
          <p>
            Friends and private clubs are optional. We store your memberships
            and the alias you choose for each group. Members see these aliases
            and weekly minutes up to the shared goal, including time recorded
            since Monday. They do not see your books or email. Sharing continues
            each week until you leave, are removed or the group is deleted.
          </p>
          <p>
            Anyone with an active invitation link can sign in, preview the
            host alias, group name and goal, and join. Links expire after seven
            days or when used or revoked. During sign-in, we use a cookie for
            up to one hour to return you to the invitation or reader page you opened.
          </p>
          <p>
            We save audiobook shelf choices, timestamps and bookmarks in your
            account or, for guests, in this browser. When you play a recording,
            your browser requests audio directly from Internet Archive, which
            receives your IP address and the requested track.
          </p>
        </section>
        <section>
          <h2>Service providers</h2>
          <p>
            We use trusted providers to host website data, deliver email, and
            process payments. Those providers process information only as needed
            to deliver their services and are governed by their own privacy terms.
          </p>
        </section>
        <section>
          <h2>Your choices</h2>
          <p>
            You may unsubscribe from newsletters at any time. To ask about,
            correct, or request deletion of information you have submitted,
            contact us at <a href={`mailto:${site.email}`}>{site.email}</a>.
          </p>
        </section>
        <p className="legalUpdated">Last updated: January 2, 2027</p>
      </div>
    </article>
  );
}
