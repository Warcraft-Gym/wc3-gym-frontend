"use client";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useHideResultsSwitch } from "@/components/hide-results";

/** The reader's own "Hide results" switch, as every page that offers it draws it; the page passes its value to `HIDE_RESULTS`. */
export function HideResultsSwitch() {
  const [hideResults, setHideResults] = useHideResultsSwitch();
  return (
    <Label className="flex items-center gap-2">
      <Switch checked={hideResults} onCheckedChange={setHideResults} />
      Hide results
    </Label>
  );
}

export default HideResultsSwitch;
