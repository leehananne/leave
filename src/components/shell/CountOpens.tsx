"use client";

import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { countOpen } from "@/lib/supabase/usage-db";

/** Counts a visit when Leave opens and when it comes back to the front, for someone signed in (D-031). */
export function CountOpens() {
  const { auth } = useAuth();
  const signedIn = auth.status === "in";
  useEffect(() => {
    if (!signedIn) return;
    const count = () => {
      if (document.visibilityState === "visible") void countOpen(supabaseBrowser());
    };
    count();
    document.addEventListener("visibilitychange", count);
    return () => document.removeEventListener("visibilitychange", count);
  }, [signedIn]);
  return null;
}
