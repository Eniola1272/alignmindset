import { ReaderHeader } from "@/components/reader/reader-header";
import { Clubs } from "@/components/reader/clubs";
import { readerAccount } from "@/lib/reader/account";
import s from "@/components/reader/reader.module.css";

export const metadata = {title:"Friends and clubs | Align Reader", robots:{index:false},referrer:"no-referrer" as const};
export const dynamic = "force-dynamic";

export default async function ClubsPage({searchParams}:{searchParams:Promise<{joined?:string}>}) {
  const account = await readerAccount();
  const result = account && await account.db.rpc("reader_my_clubs");
  return <div className={s.shelf}>
    <ReaderHeader identity={account?.identity}/>
    <Clubs key={account?.id ?? "guest"} user={account?.id} clubs={result?.data ?? null} joined={(await searchParams).joined}/>
  </div>;
}
