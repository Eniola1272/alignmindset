import { Discover } from "@/components/reader/discover";
import { loadProfile } from "@/lib/reader/profile";

export const metadata = {title:"Discover audiobooks | Align Reader"};
export const dynamic = "force-dynamic";

export default async function DiscoverPage() {
  const profile = await loadProfile();
  return <Discover key={profile?.id ?? "guest"} profile={profile}/>;
}
