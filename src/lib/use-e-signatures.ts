"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { supabase } from "@/lib/supabase/client";
import type { ESignature } from "@/types/database";

export function useESignatures() {
  const { isConfigured, isSchemaReady } = useAuth();
  const [signatures, setSignatures] = useState<Record<string, ESignature>>({});

  const reload = useCallback(async () => {
    if (!isConfigured || !isSchemaReady) return;
    try {
      const { data, error } = await supabase.from("e_signatures").select("*");
      if (error || !data) return;
      const map: Record<string, ESignature> = {};
      (data as ESignature[]).forEach((row) => {
        map[row.signer_key] = row;
      });
      setSignatures(map);
    } catch {
      // Ignore if table not yet migrated
    }
  }, [isConfigured, isSchemaReady]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { signatures, reload };
}
