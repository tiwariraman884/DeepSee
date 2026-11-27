"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/useAuthStore";

export function useCurrentUser() {
  const [user, setUser] = useState<{ id: string; name: string; email: string; avatar?: string; role: string; organization?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const authUser = useAuthStore((s) => s.user);
  const initialize = useAuthStore((s) => s.initialize);

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    if (authUser) {
      setUser({
        id: authUser.id,
        name: authUser.name,
        email: authUser.email,
        role: authUser.role ?? "user",
        avatar: authUser.avatar,
        organization: authUser.organization,
      });
    } else {
      // No verified session exists. Expose NO identity: synthesising a
      // "DeepSea Admin / admin@deepsea.io" user here made the profile card
      // claim administrator access that the session layer never granted — and
      // it rendered for logged-out visitors too. Callers already treat ***REMOVED***user***REMOVED***
      // as nullable (UserProfileCard uses ***REMOVED***user?.name***REMOVED***).
      setUser(null);
    }
    setLoading(false);
  }, [authUser]);

  const logout = async () => {
    await useAuthStore.getState().logout();
    router.push("/login");
  };

  return { user, loading, logout, refresh: () => initialize(), router };
}
