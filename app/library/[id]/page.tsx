import { notFound } from "next/navigation";
import { hasReaderAccess } from "@/lib/reader/access";
import { catalog } from "@/lib/reader/catalog";
import { Reader } from "@/components/reader/reader";
import { loadProfile } from "@/lib/reader/profile";
import { audiobook } from "@/lib/reader/audio";
import { personalId } from "@/lib/reader/personal";
import { OpenAudio } from "@/components/reader/audio-session";
import chapters from "@/lib/reader/tracks.json";

export const metadata = { title: "Align Reader", robots: {index: false} };
export const dynamic = "force-dynamic";

export default async function Read({params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const profile = await loadProfile();
  const audio = audiobook(id);
  if (audio) return <OpenAudio book={audio} tracks={chapters[id as keyof typeof chapters]} profile={profile}/>;
  const purchased = id === "ask-for-help" && (profile?.ownsPurchase || await hasReaderAccess());
  const book = profile?.pdfs?.find(item => item.id === id) ?? catalog(purchased).find(item => item.id === id);
  if (!book && !personalId(id) && !/^pdf-[\w-]+$/.test(id) && id !== "ask-for-help") notFound();
  return <Reader key={id + (profile?.id ?? "")} id={id} initial={book} profile={profile} />;
}
