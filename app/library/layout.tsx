import { AudioSession } from "@/components/reader/audio-session";

export default function LibraryLayout({children}: {children: React.ReactNode}) {
  return <AudioSession>{children}</AudioSession>;
}
