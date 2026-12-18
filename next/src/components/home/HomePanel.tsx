"use client";
import { useId } from "react";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Icon } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/skeleton";
import { useFolded } from "@/components/koth/BracketResults";
import { cn } from "@/lib/utils";

type PanelProps = {
  id?: string; // the anchor a link on Home scrolls to, clear of the app bar
  icon: string;
  title: React.ReactNode;
  chip?: React.ReactNode;
  action?: React.ReactNode;
  order: number;
  fold?: string; // the key a panel that folds from its title remembers its choice under, per browser
  children: React.ReactNode;
};

/** One panel of the home hub: its icon, its title, an optional chip or link beside the title,
 *  and its rows. The order places it on the phone stack and inside its desktop column. A panel
 *  with a fold key folds its rows away from its title. */
export function HomePanel({ fold, ...panel }: PanelProps) {
  return fold ? <FoldingPanel fold={fold} {...panel} /> : <PanelCard {...panel} />;
}

/** A panel whose title is a button that folds the rows away and opens them again; the server draws it open. */
function FoldingPanel({ fold, title, ...panel }: Omit<PanelProps, "fold"> & { fold: string }) {
  const [folded, setFolded] = useFolded(fold);
  const bodyId = useId();
  return (
    <PanelCard
      {...panel}
      body={{ id: bodyId, hidden: folded }}
      title={
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-expanded={!folded}
          aria-controls={bodyId}
          onClick={() => setFolded(!folded)}
        >
          {title}
          {/* the bar is dark in both themes, so the chevron wears the bar's own ink */}
          <Icon name={folded ? "mdi-chevron-right" : "mdi-chevron-down"} className="text-on-banner" />
        </button>
      }
    />
  );
}

/** The card itself; a folding panel names its rows and hides them while folded. */
function PanelCard({ id, icon, title, chip, action, order, body, children }: Omit<PanelProps, "fold"> & { body?: { id: string; hidden: boolean } }) {
  return (
    <Card id={id} className="card scroll-mt-20 gap-0 py-0" style={{ order }}>
      <CardTitle className="flex flex-wrap items-center gap-2 banner bg-banner p-4 text-primary">
        <Icon name={icon} />
        {/* The title is a heading, so a screen reader jumps from panel to panel */}
        <h2 className="contents">{title}</h2>
        {chip}
        {action ? <span className="ml-auto text-sm font-normal">{action}</span> : null}
      </CardTitle>
      <CardContent className="p-4" {...body}>
        {children}
      </CardContent>
    </Card>
  );
}

/** The row separator every panel list uses: a line under each row but the last. */
export const ROW = "border-b border-[rgba(var(--v-theme-on-surface),0.16)] py-2.5 last:border-b-0 last:pb-0";

/** A panel's own loading state: one skeleton bar per row it will draw. */
export function SkeletonRows({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex flex-col gap-1.5">
          <Skeleton className="skeleton h-3.5 w-1/2" />
          <Skeleton className="skeleton h-4 w-4/5" />
        </div>
      ))}
    </div>
  );
}

/** A quiet line under a panel's rows: the time zone note or an empty state. */
export const Quiet = ({ children }: { children: React.ReactNode }) => (
  <p className="mt-3 text-sm text-muted-foreground">{children}</p>
);
