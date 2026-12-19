"use client";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useHideResultsSwitch } from "@/components/hide-results";

/** The reader's own "Hide results" switch, as every page that offers it draws it; the page passes its value to
 *  `HIDE_RESULTS`, with the same `byDefault`, and hears each turn through `onChange`. */
export function HideResultsSwitch({ byDefault = false, onChange }: { byDefault?: boolean; onChange?: (on: boolean) => void }) {
  const [hideResults, setHideResults] = useHideResultsSwitch(byDefault);
  return (
    <Label className="flex items-center gap-2">
      <Switch
        checked={hideResults}
        onCheckedChange={(on) => {
          setHideResults(on);
          onChange?.(on);
        }}
      />
      Hide results
    </Label>
  );
}

export default HideResultsSwitch;
