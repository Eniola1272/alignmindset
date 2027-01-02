import { ReaderHeader } from "@/components/reader/reader-header";
import { Profile } from "@/components/reader/profile";
import { readerAccount, readerSettings } from "@/lib/reader/account";
import { loadProfile } from "@/lib/reader/profile";
import { hasReaderAccess } from "@/lib/reader/access";
import { catalog } from "@/lib/reader/catalog";
import r from "@/components/reader/reader.module.css";

export const metadata = {title:"My profile | Align Reader", robots:{index:false}, referrer:"no-referrer" as const};
export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const account = await readerAccount();
  const [profile, settings, claimed] = await Promise.all([
    loadProfile(account), readerSettings(account), account && hasReaderAccess()
  ]);
  const titles = profile ? catalog(!!claimed || profile.ownsPurchase).map(book => book.id) : [];
  return <div className={r.shelf}>
    <ReaderHeader identity={profile?.identity}/>
    <Profile key={profile?.id ?? "guest"} profile={profile} initial={settings} titles={titles}/>
  </div>;
}
