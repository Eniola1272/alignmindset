"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, BookOpenText, Menu, UserRound, X } from "lucide-react";
import type { ReaderIdentity } from "@/lib/reader/identity";
import { SignIn } from "./account";
import { Hint } from "./hint";
import s from "./reader.module.css";

const pages = [
  ["/library", "My library"], ["/library/discover", "Discover"],
  ["/library/activity", "Activity"], ["/library/challenges", "Challenges"],
  ["/library/leaderboard", "Leaderboard"], ["/library/clubs", "Friends & clubs"]
];

export function Avatar({identity, large = false}: {identity?: ReaderIdentity; large?: boolean}) {
  const [failed, setFailed] = useState("");
  const src = identity?.photo;
  return <span className={s.avatar} data-large={large} aria-hidden="true">
    {src && failed !== src ? <img key={src} src={src} alt="" referrerPolicy="no-referrer"
      ref={image => {
        // An early network failure can precede hydration and the error listener.
        if (image?.complete && !image.naturalWidth) setFailed(src);
      }} onError={() => setFailed(src)}/> :
      identity?.initials || <UserRound size={large ? 40 : 19}/>}
  </span>;
}

export function ReaderHeader({identity, children, login}: {
  identity?: ReaderIdentity; children?: ReactNode; login?: string
}) {
  const path = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();
  const links = pages.map(([href, label]) => <Link key={href} href={href} prefetch={false}
    aria-current={path === href ? "page" : undefined} onClick={close}>{label}</Link>);

  return <header className={s.nav}>
    <div className={s.wrap}>
      <Hint label="Reader menu"><button className={s.menuButton} aria-haspopup="dialog"
        onClick={() => menu.current?.showModal()}><Menu size={22}/></button></Hint>
      <Link href="/library" className={s.logo}><BookOpenText size={29}/>Align Reader</Link>
      <nav aria-label="Reader">{links}
        <Link href="/books">Bookstore <ArrowUpRight size={15}/></Link>
      </nav>
      <div className={s.tools}>
        {children}
        {!identity && path === "/library" ? <SignIn login={login}/> :
          <Hint label="My profile"><Link className={s.profileLink} href="/library/profile" prefetch={false}
            aria-current={path === "/library/profile" ? "page" : undefined}>
            <Avatar identity={identity}/>
          </Link></Hint>}
      </div>
    </div>
    <dialog ref={menu} className={s.menu} aria-label="Reader menu"
      onClick={event => {if (event.target === menu.current) close();}}>
      <div>
        <button title="Close menu" aria-label="Close menu" onClick={close}><X size={21}/></button>
        <nav aria-label="Reader">
          {links}
          <Link href="/library/profile" aria-current={path === "/library/profile" ? "page" : undefined}
            onClick={close} prefetch={false}>My profile</Link>
          <Link href="/books" onClick={close}>Bookstore <ArrowUpRight size={15}/></Link>
          <Link href="/" onClick={close}>Align Mindset <ArrowUpRight size={15}/></Link>
        </nav>
      </div>
    </dialog>
  </header>;
}
