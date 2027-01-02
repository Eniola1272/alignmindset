"use client";

import { useEffect, useState } from "react";

export function useAutoSync(user?: string) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const key = "reader:autoSync:" + user;
  useEffect(() => {
    if (!user) return;
    function update() {
      try { setEnabled(localStorage.getItem(key) !== "off"); }
      catch { setEnabled(null); }
    }
    update();
    window.addEventListener("storage", update);
    window.addEventListener("pageshow", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("pageshow", update);
    };
  }, [key, user]);

  function change(value: boolean) {
    if (!user) return;
    localStorage.setItem(key, value ? "on" : "off");
    setEnabled(value);
  }
  return {enabled, change};
}
