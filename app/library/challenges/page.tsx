import Link from "next/link";
import { BookOpenText } from "lucide-react";
import { Challenges } from "@/components/reader/challenges";
import { readerAccount } from "@/lib/reader/account";
import { dayKey } from "@/lib/reader/activity";
import { weekStart, type ChallengeWeek } from "@/lib/reader/challenges";
import s from "@/components/reader/reader.module.css";

export const metadata = {title:"Weekly challenges | Align Reader", robots:{index:false}};
export const dynamic = "force-dynamic";

export default async function ChallengesPage() {
  const account = await readerAccount();
  const result = account && await account.db.rpc("reader_weekly_challenges");
  const data: ChallengeWeek | null = result?.data ?? null;
  const week = data?.week ?? weekStart(dayKey(Date.now()));
  return <div className={s.shelf}>
    <header className={s.nav}><div className={s.wrap}>
      <Link href="/library" className={s.logo}><BookOpenText size={29}/>Align Reader</Link>
      <div className={s.tools}>
        <Link href="/library/activity" prefetch={false}>Activity</Link>
        <Link href="/library/leaderboard" prefetch={false}>Leaderboard</Link>
      </div>
    </div></header>
    <Challenges key={(account?.id ?? "guest") + week} user={account?.id} week={week} data={data}/>
  </div>;
}
