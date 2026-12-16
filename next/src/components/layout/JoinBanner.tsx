"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useConfigStore } from "@/stores";

/** A reader who is not a member yet reads one line that sends them to the community: the main WC3 Gym
 *  Discord, at the invite Config names, since signing in takes a member of it. AppShell decides who sees it. */
export function JoinBanner() {
  const { fetchSettings } = useConfigStore();
  const [invite, setInvite] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchSettings()
      .catch(() => [])
      .then((settings: { key: string; value?: string }[]) => {
        if (alive) setInvite(settings.find((s) => s.key === "discord_invite_url")?.value || null);
      });
    return () => {
      alive = false;
    };
  }, [fetchSettings]);

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-primary/40 bg-banner px-3 py-1.5 text-sm text-on-banner">
      <span className="inline-flex items-center gap-1.5">
        <Icon name="mdi-account-group" size={16} className="text-primary" />
        New to WC3 Gym? Join the community on Discord to sign up.
      </span>
      {/* no invite set in Config, no link: the line still says where to go */}
      {invite ? (
        <a href={invite} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-primary no-underline hover:underline">
          Join the Gym
          <Icon name="mdi-open-in-new" size={14} />
        </a>
      ) : null}
    </div>
  );
}

export default JoinBanner;
