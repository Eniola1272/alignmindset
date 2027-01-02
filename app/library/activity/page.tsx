import { ReaderHeader } from "@/components/reader/reader-header";
import { Activity } from "@/components/reader/activity";
import { readerAccount, readerSettings } from "@/lib/reader/account";
import s from "@/components/reader/reader.module.css";

export const metadata = {title: "Reading activity | Align Reader", robots: {index:false}};
export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const account = await readerAccount();
  const settings = await readerSettings(account);
  return <div className={s.shelf}>
    <ReaderHeader identity={account?.identity}/>
    <Activity key={account?.id ?? "guest"} user={account?.id}
      initial={settings}/>
  </div>;
}
