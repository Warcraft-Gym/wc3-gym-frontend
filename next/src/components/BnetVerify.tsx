"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/Icon";
import { Note } from "@/components/ui/Note";
import { bnetBack, bnetNote } from "@/helpers/tags.mjs";
import { useAuth, usePlayerStore } from "@/stores";

type BnetReturn = { token: string | null; tag: string | null; done: string | null; error: string | null; busy: boolean };

/** The answer Blizzard brought back to this page. A member with a profile gets the link finished
 *  and /me read again; a login with no profile keeps the token for its first signup. The address
 *  loses the answer either way, so a reload asks nothing twice. */
export function useBnetReturn(): BnetReturn {
  const router = useRouter();
  const params = useSearchParams();
  const { me, fetchMe } = useAuth();
  const playerStore = usePlayerStore();
  // read once, so the answer outlives the address clean-up
  const [answer] = useState(() => ({ bnet: params.get("bnet"), tag: params.get("bnet_tag"), reason: params.get("reason") }));
  const linked = !!answer.bnet && answer.bnet !== "error";
  const finishes = linked && !!me?.user;
  const [state, setState] = useState<BnetReturn>(() => ({
    token: linked && !finishes ? answer.bnet : null,
    tag: linked ? answer.tag : null,
    done: null,
    error: bnetNote(answer.bnet, answer.reason),
    busy: finishes,
  }));

  useEffect(() => {
    if (!answer.bnet) return;
    router.replace(bnetBack(window.location.pathname, window.location.search));
    if (!finishes) return;
    playerStore
      .finishBnetLink(answer.bnet)
      .then(() => fetchMe())
      .then(
        () => setState((s) => ({ ...s, busy: false, done: answer.tag ? `Verified ${answer.tag}.` : "Verified." })),
        (error) => setState((s) => ({ ...s, busy: false, error: (error as Error).message })),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return state;
}

/** Leaves for Blizzard, which comes back to this page with the answer. */
export function BnetVerifyButton({ size, onError }: { size?: "sm" | "default"; onError?: (message: string) => void }) {
  const playerStore = usePlayerStore();
  const [leaving, setLeaving] = useState(false);
  const go = async () => {
    setLeaving(true);
    try {
      const { url } = await playerStore.startBnetLink();
      window.location.assign(url);
    } catch (error) {
      setLeaving(false);
      onError?.((error as Error).message);
    }
  };
  return (
    <Button size={size} disabled={leaving} onClick={go}>
      <Icon name={leaving ? "mdi-loading mdi-spin" : "mdi-check-decagram"} />
      Verify with Battle.net
    </Button>
  );
}

/** In place of a player's own cup entry while Battle.net has not verified their main tag. */
export function BnetNeeded({ className }: { className?: string }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <Note className={className}>
      <p>Verify your battle tag with Battle.net before you sign up. You come back here afterwards.</p>
      <div className="mt-2">
        <BnetVerifyButton size="sm" onError={setError} />
      </div>
      {error ? <p className="mt-1.5 text-xs text-error">{error}</p> : null}
    </Note>
  );
}

/** What a Battle.net return answered on a page that signs players up: the verified tag, or why not. */
export function BnetReturnNote({ className }: { className?: string }) {
  const { done, error } = useBnetReturn();
  if (error) return <Note type="error" className={className}>{error}</Note>;
  return done ? <Note type="success" className={className}>{done} You can sign up now.</Note> : null;
}
