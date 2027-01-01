"use client";

import { useEffect, useState } from "react";

interface OwnerStatus {
  isOwner: boolean;
  email: string | null;
  loading: boolean;
}

export function useOwnerStatus(): OwnerStatus {
  const [state, setState] = useState<OwnerStatus>({
    isOwner: false,
    email: null,
    loading: true,
  });

  useEffect(() => {
    let active = true;

    async function check() {
      try {
        const res = await fetch("/api/auth/status", { cache: "no-store" });
        if (!res.ok) {
          if (active) setState({ isOwner: false, email: null, loading: false });
          return;
        }
        const data = (await res.json()) as {
          isOwner: boolean;
          email: string | null;
        };
        if (active) {
          setState({
            isOwner: Boolean(data.isOwner),
            email: data.email ?? null,
            loading: false,
          });
        }
      } catch {
        if (active) setState({ isOwner: false, email: null, loading: false });
      }
    }

    void check();
    return () => {
      active = false;
    };
  }, []);

  return state;
}
