"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { Fragment, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { TapTooltip } from "@/components/ui/TapTooltip";
import { Textarea } from "@/components/ui/textarea";
import { useAuth, useSeriesStore } from "@/stores";
import { PLATFORM_ICONS, PLATFORM_NAMES, castLabel, linkAdvice, linkOk, onNow, platformOf } from "@/helpers/casts.mjs";
import { isUnscored } from "@/helpers/season-phase.mjs";
import { cn } from "@/lib/utils";

const CHANNEL_LABEL = "Channel or stream link";
const CHANNEL_PLACEHOLDER = "twitch.tv/you";
const VIDEO_LABEL = "Video link";
const VIDEO_PLACEHOLDER = "twitch.tv/videos/123456789";
// The title names the action and the button repeats it; neither says "Save" alone
const COPY = {
  claim: { title: "Cast this series", confirm: "Cast series", label: CHANNEL_LABEL, placeholder: CHANNEL_PLACEHOLDER },
  channel: { title: "Change your channel", confirm: "Save channel", label: CHANNEL_LABEL, placeholder: CHANNEL_PLACEHOLDER },
  vod: { title: "Change your VOD", confirm: "Save VOD", label: VIDEO_LABEL, placeholder: VIDEO_PLACEHOLDER },
  addVod: { title: "Add your VOD", confirm: "Add VOD", label: VIDEO_LABEL, placeholder: VIDEO_PLACEHOLDER },
};
// An admin editing another member's cast reads no "your"
const OTHER_TITLE = { channel: "Change channel", vod: "Change VOD", addVod: "Add VOD" };
// The clock moves the "on now" window, so the chips read it again every minute
const TICK = 60 * 1000;
// A quiet fact beside a chip, as a step already taken reads in the series action bar
const QUIET = "text-xs text-muted-foreground";
type Platform = keyof typeof PLATFORM_ICONS;
const iconOf = (url: string | null | undefined, fallback: string) => PLATFORM_ICONS[platformOf(url) as Platform] || fallback;

export type Cast = { id: number; name: string; user_id: number; channel_url: string; vod_url?: string | null };
export type CastSeries = { id: number; casts?: Cast[] | null; date_time?: string | null } & Record<string, any>;

/** Who casts a series: one chip per cast with its platform icon, linking to the channel, or to the VOD with a play icon; red while the series is on now.
 *  A member claims, or adds the VOD once the series is over; the owner or an admin edits, pastes a VOD or unclaims.
 *  `series` is the row with its casts; the casts a save answers stand in for them until the caller hands a new row.
 *  `dash` draws an em dash for a series nobody casts and nobody can claim, the empty mark of a table cell.
 *  `ofCaster` is the member whose list this is: only their casts, no claim, the platform as the label, and the VOD state of a played series. */
export function CastChips({ series, dash = false, ofCaster }: { series: CastSeries; dash?: boolean; ofCaster?: number }) {
  const auth = useAuth();
  const seriesStore = useSeriesStore();

  // The rows a save answered stand until the caller hands the row over again
  const [saved, setSaved] = useState<Cast[] | null>(null);
  const [handed, setHanded] = useState(series.casts);
  if (handed !== series.casts) {
    setHanded(series.casts);
    setSaved(null);
  }
  const all = useMemo(() => saved ?? series.casts ?? [], [saved, series.casts]);
  // A save answers every cast of the series; a caster's own list keeps their own alone
  const casts = useMemo(() => (ofCaster === undefined ? all : all.filter((cast) => cast.user_id === ofCaster)), [all, ofCaster]);

  const [live, setLive] = useState(false);
  useEffect(() => {
    const read = () => setLive(onNow({ ...series, casts }));
    read();
    const timer = setInterval(read, TICK);
    return () => clearInterval(timer);
  }, [series, casts]);

  const myId = auth.me?.user?.id;
  // A guest, and a member with no player row, cannot claim; a caster's own list is not the place to claim
  const canClaim = ofCaster === undefined && myId && auth.me?.role !== "guest" && !casts.some((cast) => cast.user_id === myId);
  // A series with a result has nothing left to stream, so it takes a VOD instead of a claim
  const scored = !isUnscored(series);
  const canEdit = (cast: Cast) => auth.isAdmin || cast.user_id === myId;
  // A VOD claim, or a YouTube stream after the result, is one link: its VOD is its channel
  const oneLink = (cast: Cast) => cast.vod_url === cast.channel_url;

  const myTwitch: string | null | undefined = auth.me?.user?.twitch_url;

  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState<Cast | null>(null); // the cast being edited; null on a claim
  const [field, setField] = useState<"channel" | "vod" | "addVod">("channel");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // The dialog reads the platform off what is typed, as a phone field reads its prefix
  const platformIcon = iconOf(url, "mdi-link-variant");
  const copy = editing ? COPY[field] : scored ? COPY.addVod : COPY.claim;
  const own = !editing || editing.user_id === myId;
  const title = own ? copy.title : OTHER_TITLE[field];
  const blank = own ? "Leave this blank to remove your VOD." : "Leave this blank to remove the VOD.";
  const advice = editing && field === "vod" && !url.trim() ? blank : linkAdvice(url, field !== "channel", own);
  // A link the backend refuses is never sent; a blank field only removes a VOD
  const canSave = !saving && (url.trim() ? linkOk(url, field !== "channel") : field === "vod");

  // New text is a new try, so the hint answers again in place of the last error
  function type(text: string) {
    setUrl(text);
    setError("");
  }

  async function claim() {
    setEditing(null);
    setField(scored ? "addVod" : "channel");
    setError("");
    setUrl(scored ? "" : (await seriesStore.lastCastChannel().catch(() => null)) || "");
    setDialog(true);
  }

  function edit(cast: Cast, which: typeof field) {
    setEditing(cast);
    setField(which);
    setError("");
    setUrl(cast[which === "channel" ? "channel_url" : "vod_url"] || "");
    setDialog(true);
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      const { id } = series;
      // A VOD claim streams nothing, so the video page is its channel too
      if (!editing) {
        setSaved(await seriesStore.claimSeries(id, url, scored ? url : null));
        // The first Twitch claim fills an empty profile channel, so the one-tap button reads it again
        if (!myTwitch && platformOf(url) === "twitch") auth.fetchMe().catch(() => {});
      }
      // A one-link cast keeps nothing once its VOD goes, so a blank VOD removes the claim
      else if (field === "vod" && !url.trim() && oneLink(editing)) await unclaim(editing);
      else if (field !== "channel") setSaved(await seriesStore.setCastVod(id, editing.id, url.trim() || null));
      else setSaved(await seriesStore.updateCast(id, editing.id, url));
      setDialog(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function unclaim(cast: Cast) {
    await seriesStore.unclaimSeries(series.id, cast.id);
    setSaved(all.filter((row) => row.id !== cast.id));
  }

  const chipClass = live ? "bg-error text-on-error" : "bg-primary/15 text-primary-text";
  const chipBody = (cast: Cast) => (
    <>
      <Icon name={iconOf(cast.channel_url, "mdi-video")} />
      {castLabel(cast, ofCaster)}
      {live ? " · on now" : null}
      {cast.vod_url ? <Icon name="mdi-play" /> : null}
    </>
  );

  return (
    <div className="flex flex-wrap items-center gap-1" onClick={(event) => event.stopPropagation()}>
      {casts.map((cast) => (
        <Fragment key={cast.id}>
          {/* On a caster's own list a played cast with no VOD says so before its chip, and its owner or an admin adds one */}
          {ofCaster !== undefined && scored && !cast.vod_url ? (
            canEdit(cast) ? (
              <Button size="xs" variant="secondary" onClick={() => edit(cast, "addVod")}>
                <Icon name="mdi-movie-plus" />
                Add VOD
              </Button>
            ) : (
              <span className={QUIET}>No VOD</span>
            )
          ) : null}
          {canEdit(cast) ? (
            <DropdownMenu>
              <DropdownMenuTrigger nativeButton={false} render={<Badge className={cn("cursor-pointer", chipClass)} />}>{chipBody(cast)}</DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-auto whitespace-nowrap">
                {cast.vod_url ? (
                  <DropdownMenuItem render={<a href={cast.vod_url} target="_blank" rel="noopener" />}>
                    <Icon name="mdi-play" />
                    Watch VOD
                  </DropdownMenuItem>
                ) : null}
                {!oneLink(cast) ? (
                  <DropdownMenuItem render={<a href={cast.channel_url} target="_blank" rel="noopener" />}>
                    <Icon name="mdi-open-in-new" />
                    Open channel
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onClick={() => edit(cast, "channel")}>
                  <Icon name="mdi-pencil" />
                  Change channel
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => edit(cast, cast.vod_url ? "vod" : "addVod")}>
                  <Icon name={cast.vod_url ? "mdi-movie-open" : "mdi-movie-plus"} />
                  {cast.vod_url ? "Change VOD" : "Add VOD"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => unclaim(cast)}>
                  <Icon name="mdi-close" />
                  Unclaim
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <TapTooltip content={cast.vod_url || cast.channel_url}>
              <Badge render={<a href={cast.vod_url || cast.channel_url} target="_blank" rel="noopener" />} className={chipClass}>
                {chipBody(cast)}
              </Badge>
            </TapTooltip>
          )}
        </Fragment>
      ))}

      {canClaim ? (
        <Button className="cast-add" size="xs" variant="secondary" onClick={claim}>
          <Icon name={scored ? "mdi-movie-plus" : "mdi-video-plus"} />
          {scored ? "Add your VOD" : "Cast this"}
        </Button>
      ) : ofCaster !== undefined && !casts.length ? (
        <span className={QUIET}>Removed</span>
      ) : dash && !casts.length ? (
        <span className="text-muted-foreground">&mdash;</span>
      ) : null}

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent showCloseButton={false} size="sm" className="gap-0 p-0">
          <DialogTitle className="px-6 pt-5 pb-2">{title}</DialogTitle>
          <div className="px-6 pt-2 pb-1">
            {/* A textarea, so a long link wraps and stays readable instead of scrolling out of the field */}
            <Field label={copy.label} htmlFor="cast-url" hint={advice} error={error || null}>
              <div className="flex items-start gap-2">
                <Icon name={platformIcon} className="mt-2 text-muted-foreground" />
                <Textarea
                  id="cast-url"
                  autoFocus
                  rows={1}
                  value={url}
                  placeholder={copy.placeholder}
                  onChange={(event) => type(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      if (canSave) save();
                    }
                  }}
                />
              </div>
            </Field>
            {/* The profile's Twitch channel in one tap; a YouTube cast is the stream's own link, which no profile holds */}
            {!editing && field === "channel" && myTwitch ? (
              <div className="mt-3 flex">
                <Button size="xs" variant="secondary" onClick={() => type(myTwitch)}>
                  <Icon name={PLATFORM_ICONS.twitch} />
                  {PLATFORM_NAMES.twitch}
                </Button>
              </div>
            ) : null}
          </div>
          <div className="flex justify-end gap-2 px-6 pt-2 pb-4">
            <Button variant="ghost" onClick={() => setDialog(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={!canSave}>
              {saving ? <Icon name="mdi-loading mdi-spin" /> : null}
              {copy.confirm}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default CastChips;
