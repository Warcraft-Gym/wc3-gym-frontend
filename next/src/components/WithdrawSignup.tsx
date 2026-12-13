"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/Icon";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { useAuth, useSeasonStore } from "@/stores";

/** A player takes back their own GNL signup, after one ask. The caller shows it only while the season
 *  has not started and no team holds the player; /me is read again, so the page follows. */
export function WithdrawSignup({ seasonId, seasonName }: { seasonId: number; seasonName: string }) {
  const { fetchMe } = useAuth();
  const seasonStore = useSeasonStore();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const withdraw = async () => {
    setAsking(false);
    setBusy(true);
    setError(null);
    try {
      await seasonStore.withdrawOwnSignup(seasonId);
      await fetchMe();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="ghost" className="text-error" disabled={busy} onClick={() => setAsking(true)}>
        <Icon name={busy ? "mdi-loading mdi-spin" : "mdi-account-remove"} />
        Withdraw my signup
      </Button>
      {error ? <p className="text-xs text-error">{error}</p> : null}
      <ConfirmDeleteDialog
        modelValue={asking}
        title="Withdraw your signup"
        message={`You leave ${seasonName}. Your profile stays, and you can sign up again while signups are open.`}
        confirmLabel="Withdraw"
        deleteIcon="mdi-account-remove"
        onUpdateModelValue={setAsking}
        onCancel={() => setAsking(false)}
        onConfirm={withdraw}
      />
    </>
  );
}

export default WithdrawSignup;
