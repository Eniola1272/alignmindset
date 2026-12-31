import { notFound } from "next/navigation";
import { hasReaderAccess } from "@/lib/reader/access";
import { catalog } from "@/lib/reader/catalog";
import { Reader } from "@/components/reader/reader";
import { loadProfile } from "@/lib/reader/profile";

export const metadata = { title: "Align Reader", robots: {index: false} };
export const dynamic = "force-dynamic";

export default async function Read({params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const profile = await loadProfile();
  const purchased = id === "ask-for-help" && (profile?.ownsPurchase || await hasReaderAccess());
  const book = profile?.pdfs?.find(item => item.id === id) ?? catalog(purchased).find(item => item.id === id);
  if (!book && !/^pdf-[\w-]+$/.test(id) && id !== "ask-for-help") notFound();
  return <Reader key={id + (profile?.id ?? "")} id={id} initial={book} profile={profile} />;
}
