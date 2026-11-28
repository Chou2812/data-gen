import { useState, type FormEvent } from "react";
import { Loader2, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { sendMessage } from "@/lib/messages";
import { isExtensionContext } from "@/lib/qa-messages";
import { SITE_OPTIONS, type PimType } from "@/types/qa";

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50";

export function ModelFamilyTab() {
  const [input, setInput] = useState("");
  const [siteCode, setSiteCode] = useState<string>(SITE_OPTIONS[0].value);
  const [pimType, setPimType] = useState<PimType>("b2c");
  const [error, setError] = useState("");
  const [searching, setSearching] = useState(false);

  async function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const codes = input.split(/[\s,;]+/).filter(Boolean);
    if (!codes.length || searching) return;

    setError("");
    if (!isExtensionContext()) {
      setError("Open Data Gen in Chrome to search with your PIM session.");
      return;
    }

    setSearching(true);
    try {
      const response = await sendMessage({
        type: "OPEN_MODEL_FAMILY_RESULTS",
        modelCodes: codes,
        siteCode,
        pimType,
      });
      if (!response.ok) setError(response.error);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not search PIM.");
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 p-3">
      <Card>
        <CardHeader className="p-3 pb-2">
          <CardTitle className="text-sm">Group model codes by PIM family</CardTitle>
        </CardHeader>
        <CardContent className="p-3 pt-0">
          <form onSubmit={onSearch}>
            <fieldset disabled={searching} className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="family-model-code">Model codes (one per line)</Label>
                <textarea
                  id="family-model-code"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={"SM-A076BLVBTHL\nSM-A076BZKBTHL"}
                  spellCheck={false}
                  className="min-h-24 w-full resize-y rounded-md border border-input bg-background p-2 font-mono text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
                />
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="family-site">Site</Label>
                  <select
                    id="family-site"
                    value={siteCode}
                    onChange={(event) => setSiteCode(event.target.value)}
                    className={SELECT_CLASS}
                  >
                    {SITE_OPTIONS.map((site) => (
                      <option key={site.value} value={site.value}>{site.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="family-pim-type">PIM type</Label>
                  <select
                    id="family-pim-type"
                    value={pimType}
                    onChange={(event) => setPimType(event.target.value as PimType)}
                    className={SELECT_CLASS}
                  >
                    <option value="b2c">B2C</option>
                    <option value="b2b">B2B</option>
                  </select>
                </div>
              </div>
              <Button type="submit" disabled={searching || !input.trim()}>
                {searching ? <Loader2 className="motion-safe:animate-spin" /> : <Search />}
                {searching ? "Searching PIM..." : "Group models and open results"}
              </Button>
            </fieldset>
          </form>
        </CardContent>
      </Card>

      {error && (
        <p role="alert" className="break-words rounded-md bg-destructive/10 p-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
