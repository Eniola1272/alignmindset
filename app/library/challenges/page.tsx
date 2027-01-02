import { ReaderHeader } from "@/components/reader/reader-header";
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
    <ReaderHeader identity={account?.identity}/>
    <Challenges key={(account?.id ?? "guest") + week} user={account?.id} week={week} data={data}/>
  </div>;
}
