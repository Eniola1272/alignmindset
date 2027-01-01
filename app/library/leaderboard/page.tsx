import Link from "next/link";
import { BookOpenText, Trophy } from "lucide-react";
import { Account } from "@/components/reader/account";
import { Leaderboard } from "@/components/reader/leaderboard";
import { readerAccount } from "@/lib/reader/account";
import type { WeeklyBoard } from "@/lib/reader/leaderboard";
import r from "@/components/reader/reader.module.css";
import s from "@/components/reader/leaderboard.module.css";

export const metadata = {title:"Weekly leaderboard | Align Reader", robots:{index:false}};
export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const account = await readerAccount();
  const result = account && await account.db.rpc("reader_weekly_board");
  const board:WeeklyBoard | null = result?.data ?? null;
  return <div className={r.shelf}>
    <header className={r.nav}><div className={r.wrap}>
      <Link href="/library" className={r.logo}><BookOpenText size={29}/>Align Reader</Link>
      <div className={r.tools}>
        <Link href="/library" prefetch={false}>My library</Link>
        <Link href="/library/activity" prefetch={false}>Activity</Link>
      </div>
    </div></header>
    <div className={s.board}>
      <div className={s.brand}><Trophy size={18}/> Readerboard</div>
      <h1>Weekly leaderboard</h1>
      {!account ? <section className={s.guest}>
        <h2>Read alongside the community</h2>
        <p>Sign in to see this week&apos;s rankings. You stay private until you join with an alias.</p>
        <Account profile={null} books={[]}/>
      </section> : board ? <Leaderboard key={account.id} board={board} user={account.id}/> :
        <p role="alert">Rankings are unavailable right now. <a href="/library/leaderboard">Try again</a></p>}
      <section className={s.rules}>
        <Link href="/library/challenges" prefetch={false}>Weekly challenges</Link>
        <h2>How ranking works</h2>
        <p>Reading and listening count equally. Each day contributes up to 60 active minutes from your
          account. Guest and device-only activity stay separate.</p>
        <p>Scores reset on Monday at midnight in Lagos. Equal minutes share a rank.
          Your personal points, goals and streaks don&apos;t change.</p>
      </section>
    </div>
  </div>;
}
