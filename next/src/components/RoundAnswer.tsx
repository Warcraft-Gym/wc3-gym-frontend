"use client";
import { Icon } from "@/components/ui/Icon";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { ANSWER_ITEMS, answerState } from "@/helpers/rounds.mjs";
import { cn } from "@/lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const TEXT: Record<string, string> = { success: "text-success", error: "text-error" };
const ITEMS = ANSWER_ITEMS.map(({ value, label }) => ({ value, label }));

/** A round's answer as one dropdown that shows only the state the round holds, so an Out never sits
 *  beside a green Available. Inert while the answer is read or saved, so a pick never writes over an
 *  answer not yet seen. */
export function RoundAnswer({
  card,
  saving = false,
  disabled = false,
  onAnswer,
}: {
  card: Row; // a roundCards card: its answer, its derived out, whether the answer is read yet
  saving?: boolean;
  disabled?: boolean;
  onAnswer: (available: boolean | null) => void;
}) {
  const state = answerState(card);
  const busy = !!card.pending || saving;
  return (
    <Select
      items={ITEMS}
      value={state.value}
      disabled={busy || disabled}
      onValueChange={(value) => {
        const item = ANSWER_ITEMS.find((one) => one.value === value);
        if (item && value !== state.value) onAnswer(item.available);
      }}
    >
      <SelectTrigger aria-label={`Round ${card.playday}: can you play?`} aria-busy={busy} className={cn("min-w-40 max-[600px]:min-h-12", TEXT[state.tone ?? ""] ?? "text-muted-foreground")}>
        <span className="flex items-center gap-1.5">
          <Icon name={saving ? "mdi-loading mdi-spin" : state.icon} />
          {state.label}
        </span>
      </SelectTrigger>
      <SelectContent>
        {ANSWER_ITEMS.map((item) => (
          <SelectItem key={item.value} value={item.value} className="max-[600px]:min-h-12">
            <Icon name={item.icon} className={TEXT[item.tone ?? ""] ?? "text-muted-foreground"} />
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default RoundAnswer;
