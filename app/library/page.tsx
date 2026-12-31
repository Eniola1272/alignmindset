import { hasReaderAccess } from "@/lib/reader/access";
import { catalog } from "@/lib/reader/catalog";
import { Shelf } from "@/components/reader/shelf";
import { loadProfile } from "@/lib/reader/profile";

export const metadata = { title: "My library | Align Reader" };
export const dynamic = "force-dynamic";

export default async function Library({searchParams}: {searchParams: Promise<{ access?: string; login?: string }>}) {
  const [profile, claimed, params] = await Promise.all([loadProfile(), hasReaderAccess(), searchParams]);
  return <Shelf key={profile?.id ?? "guest"} books={catalog(claimed || !!profile?.ownsPurchase)}
    profile={profile} invalid={params.access === "invalid"} login={params.login} />;
}
