"use client";

import { usePathname } from "next/navigation";
import { NewsletterPopup } from "@/components/newsletter-popup";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

type AppChromeProps = {
  children: React.ReactNode;
  newsletterPopupEnabled: boolean;
  newsletterPopupRevision: number;
};

export function AppChrome({
  children,
  newsletterPopupEnabled,
  newsletterPopupRevision
}: AppChromeProps) {
  const pathname = usePathname();
  if (pathname === "/library" || pathname.startsWith("/library/")) {
    return <main>{children}</main>;
  }
  const isAdmin = pathname.startsWith("/admin");
  const isHome = pathname === "/";
  const isLandingPage =
    isHome || pathname === "/books" || pathname === "/books/ask-for-help";

  return (
    <>
      {isAdmin ? null : <SiteHeader />}
      <main className={!isAdmin && !isLandingPage ? "publicMain" : undefined}>
        {children}
      </main>
      {isAdmin ? null : <SiteFooter />}
      {!isAdmin && newsletterPopupEnabled ? (
        <NewsletterPopup revision={newsletterPopupRevision} />
      ) : null}
    </>
  );
}
