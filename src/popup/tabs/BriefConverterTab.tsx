import { useState, type FormEvent } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { openResultsTab } from "@/lib/open-results";
import { isExtensionContext } from "@/lib/qa-messages";

export function BriefConverterTab() {
  const [file, setFile] = useState<File>();
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setError("");
    if (!isExtensionContext()) {
      setError("Open Data Gen in Chrome to convert your workbook.");
      return;
    }

    setBusy(true);
    try {
      const { readBriefWorkbook } = await import("@/lib/brief-converter");
      const rows = readBriefWorkbook(await file.arrayBuffer(), link);
      await openResultsTab({ kind: "brief", filename: file.name, rows });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not convert the workbook.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-3">
      <Card>
        <CardHeader className="p-3 pb-2">
          <CardTitle className="text-sm">Convert an Excel brief</CardTitle>
        </CardHeader>
        <CardContent className="p-3 pt-0">
          <form onSubmit={convert}>
            <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="brief-workbook">Excel file</Label>
                <Input
                  id="brief-workbook"
                  type="file"
                  accept=".xlsx"
                  onChange={(event) => setFile(event.target.files?.[0])}
                  aria-describedby="brief-workbook-help"
                />
                <p id="brief-workbook-help" className="text-xs text-muted-foreground">
                  Use the Copy Buy Page Banner column with Headline and Subheadline labels in each cell. Older Brief as is templates also work.
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="brief-tnc">Default TnC URL</Label>
                <Input
                  id="brief-tnc"
                  type="url"
                  value={link}
                  onChange={(event) => setLink(event.target.value)}
                  placeholder="https://..."
                  aria-describedby="brief-tnc-help"
                />
                <p id="brief-tnc-help" className="text-xs text-muted-foreground">
                  Optional if the sheet has a TnC URL column. Row links take priority.
                </p>
              </div>
              <Button type="submit" disabled={!file || busy}>
                {busy ? <Loader2 className="motion-safe:animate-spin" /> : <FileSpreadsheet />}
                {busy ? "Converting..." : "Convert and open results"}
              </Button>
              {error && <p role="alert" className="break-words text-xs text-destructive">{error}</p>}
            </fieldset>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
