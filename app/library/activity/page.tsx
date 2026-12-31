import Link from "next/link";
import { ArrowLeft, BookOpenText } from "lucide-react";
import { Activity } from "@/components/reader/activity";
import { readerAccount } from "@/lib/reader/account";
import s from "@/components/reader/reader.module.css";

export const metadata = {title: "Reading activity | Align Reader", robots: {index:false}};
export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const account = await readerAccount();
  return <div className={s.shelf}>
    <header className={s.nav}>
      <div className={s.wrap}>
        <Link className={s.logo} href="/library"><BookOpenText size={29}/>Align Reader</Link>
        <div className={s.tools}><Link href="/library" prefetch={false}><ArrowLeft size={16}/>Library</Link></div>
      </div>
    </header>
    <Activity key={account?.id ?? "guest"} user={account?.id}/>
  </div>;
}
