import { useState } from "react";
import { Loader2, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  extractModelCode,
  // extractModelCode,
  type ModelExtractResult,
} from "@/lib/extract-model";
import { sendMessage } from "@/lib/messages";
import { isExtensionContext } from "@/lib/qa-messages";

type RowResult = {
  url: string;
  result?: ModelExtractResult;
  error?: string;
};

export function ModelLookupTab() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<RowResult[]>([]);

  async function onExtract() {
    const urls = url
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);

    if (!urls.length) return;

    setLoading(true);
    setRows([]);

    try {
      if (!isExtensionContext()) {
        throw new Error("Load as extension to fetch with cookies.");
      }

      const results: RowResult[] = [];

      for (const item of urls) {
        try {
          const r = await sendMessage({
            type: "FETCH_HTML",
            url: item,
          });

          if (!r.ok) {
            results.push({
              url: item,
              error: r.error,
            });
            continue;
          }

          const extracted = extractModelCode(r.html);

          results.push({
            url: item,
            result: extracted,
          });
        } catch (err) {
          results.push({
            url: item,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      setRows(results);
    } catch (err) {
      setRows([
        {
          url: "",
          error: err instanceof Error ? err.message : String(err),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="model-url" className="text-xs">
          Product page URLs (one per line)
        </Label>

        <textarea
          id="model-url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder={`https://www.samsung.com/...\nhttps://www.samsung.com/...`}
          className="h-20 w-full resize-y rounded-md border border-input bg-transparent px-2 py-1 font-mono text-xs shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>

      <Button onClick={onExtract} disabled={loading || !url.trim()}>
        {loading ? <Loader2 className="animate-spin" /> : <Search />}
        Extract model codes
      </Button>

      {!!rows.length && (
        <div className="flex flex-col gap-2">
          {rows.map((row, index) => (
            <div
              key={index}
              className="rounded-md border border-border bg-muted/40 p-2 text-xs"
            >
              <div className="break-all font-medium">{row.url}</div>

              {row.error ? (
                <div className="mt-1 text-destructive">{row.error}</div>
              ) : (
                <>
                  <div className="mt-1">
                    <span className="text-muted-foreground">
                      Model code:
                    </span>{" "}
                    <span className="font-mono font-semibold">
                      {row.result?.modelCode ?? "—"}
                    </span>
                  </div>

                  {row.result?.modelName && (
                    <div>
                      <span className="text-muted-foreground">
                        Model name:
                      </span>{" "}
                      <span className="font-mono">
                        {row.result.modelName}
                      </span>
                    </div>
                  )}

                  <div className="text-[11px] text-muted-foreground">
                    Source: {row.result?.source}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}