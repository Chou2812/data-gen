import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import {
  Baseline, Bold, Check, Copy, Italic, Link2, List, ListOrdered,
  Redo2, RemoveFormatting, Underline, Undo2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { BriefResultRow } from "@/types/brief";

const EDITOR_ACTIONS = [
  { command: "undo", label: "Undo", icon: Undo2 },
  { command: "redo", label: "Redo", icon: Redo2 },
  { command: "bold", label: "Bold", icon: Bold },
  { command: "italic", label: "Italic", icon: Italic },
  { command: "underline", label: "Underline", icon: Underline },
  { command: "foreColor", label: "Apply blue text", icon: Baseline },
  { command: "insertUnorderedList", label: "Bulleted list", icon: List },
  { command: "insertOrderedList", label: "Numbered list", icon: ListOrdered },
  { command: "removeFormat", label: "Clear formatting", icon: RemoveFormatting },
];

const EDITOR_TAGS = new Set(["A", "B", "BR", "EM", "FONT", "I", "LI", "OL", "P", "SPAN", "STRONG", "U", "UL"]);
const OMIT_SUBTREES = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH"]);

function safeVisualHtml(html: string): string {
  const input = document.createElement("template");
  input.innerHTML = html;
  const output = document.createElement("template");

  function ensureLineBreak(target: ParentNode) {
    let last = target.lastChild;
    while (last?.nodeType === Node.TEXT_NODE && !last.textContent?.trim()) {
      last = last.previousSibling;
    }
    if (last && !(last instanceof HTMLBRElement)) {
      target.append(document.createElement("br"));
    }
  }

  function copyChildren(source: ParentNode, target: ParentNode) {
    let afterLine = false;
    for (const node of source.childNodes) {
      if (node instanceof HTMLDivElement) {
        ensureLineBreak(target);
        const before = target.lastChild;
        copyChildren(node, target);
        if (target.lastChild === before) target.append(document.createElement("br"));
        afterLine = true;
      } else {
        if (afterLine && !(node instanceof HTMLBRElement)) ensureLineBreak(target);
        copyNode(node, target);
        afterLine = false;
      }
    }
  }

  function copyNode(node: Node, target: ParentNode) {
    if (node.nodeType === Node.TEXT_NODE) {
      target.append(node.textContent ?? "");
      return;
    }
    if (!(node instanceof Element) || OMIT_SUBTREES.has(node.tagName)) return;
    if (!EDITOR_TAGS.has(node.tagName)) {
      copyChildren(node, target);
      return;
    }

    const element = document.createElement(node.tagName === "FONT" ? "span" : node.tagName.toLowerCase());
    if (node instanceof HTMLElement) {
      element.style.color = node.tagName === "FONT" ? node.getAttribute("color") ?? "" : node.style.color;
      if (element.style.color === "rgb(0, 107, 234)") element.setAttribute("style", "color:#006bea;");
    }
    if (node.tagName === "A") {
      const href = node.getAttribute("href")?.trim();
      if (href && /^https?:\/\//i.test(href)) element.setAttribute("href", href);
    }
    copyChildren(node, element);
    target.append(element);
  }

  copyChildren(input.content, output.content);
  return output.innerHTML;
}

function VisualEditor({ html, label, onChange }: {
  html: string;
  label: string;
  onChange: (value: string) => void;
}) {
  const editor = useRef<HTMLDivElement>(null);
  const initialHtml = useRef(html);
  const selection = useRef<Range>();
  const [link, setLink] = useState<string>();
  const [linkError, setLinkError] = useState("");

  useLayoutEffect(() => {
    if (editor.current) editor.current.innerHTML = safeVisualHtml(initialHtml.current);
  }, []);

  function saveSelection() {
    const current = window.getSelection();
    if (!current?.rangeCount) return;
    const range = current.getRangeAt(0);
    if (editor.current?.contains(range.commonAncestorContainer)) selection.current = range.cloneRange();
  }

  function focusSelection() {
    const element = editor.current;
    const current = window.getSelection();
    if (!element || !current) return;
    saveSelection();
    const saved = selection.current;
    element.focus();
    const range = saved && element.contains(saved.commonAncestorContainer)
      ? saved
      : document.createRange();
    if (range !== saved) {
      range.selectNodeContents(element);
      range.collapse(false);
    }
    current.removeAllRanges();
    current.addRange(range);
    return current;
  }

  function syncHtml() {
    if (editor.current) onChange(safeVisualHtml(editor.current.innerHTML));
    saveSelection();
  }

  function format(command: string) {
    if (!focusSelection()) return;
    if (command === "foreColor") {
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand(command, false, "#006bea");
      document.execCommand("styleWithCSS", false, "false");
    } else {
      document.execCommand(command);
    }
    syncHtml();
  }

  function applyLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = URL.parse(link?.trim() ?? "");
    if (!url || !["http:", "https:"].includes(url.protocol)) {
      setLinkError("Enter an HTTP or HTTPS URL.");
      return;
    }
    const current = focusSelection();
    if (!current) return;
    if (current.isCollapsed) {
      const anchor = document.createElement("a");
      anchor.href = url.href;
      anchor.textContent = url.href;
      document.execCommand("insertHTML", false, anchor.outerHTML);
    } else {
      document.execCommand("createLink", false, url.href);
    }
    syncHtml();
    setLink(undefined);
  }

  return (
    <div className="overflow-hidden rounded-md border border-input bg-background focus-within:ring-1 focus-within:ring-ring">
      <div role="group" aria-label={`Formatting for ${label}`} className="flex flex-wrap gap-0.5 border-b border-border bg-muted/50 p-1">
        {EDITOR_ACTIONS.map(({ command, label: actionLabel, icon: Icon }) => (
          <Button
            key={command}
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            title={actionLabel}
            aria-label={actionLabel}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => format(command)}
          >
            <Icon className={command === "foreColor" ? "text-[#006bea]" : undefined} />
          </Button>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          title="Insert link"
          aria-label="Insert link"
          aria-expanded={link !== undefined}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            saveSelection();
            setLinkError("");
            setLink(link === undefined ? "" : undefined);
          }}
        >
          <Link2 />
        </Button>
      </div>
      {link !== undefined && (
        <form onSubmit={applyLink} className="border-b border-border p-2">
          <div className="flex gap-2">
            <Input type="url" aria-label="Link URL" placeholder="https://..." value={link} onChange={(event) => setLink(event.target.value)} required />
            <Button type="submit">Apply</Button>
            <Button type="button" variant="ghost" onClick={() => setLink(undefined)}>Cancel</Button>
          </div>
          {linkError && <p role="alert" className="mt-1 text-xs text-destructive">{linkError}</p>}
        </form>
      )}
      <div
        ref={editor}
        role="textbox"
        aria-label={label}
        aria-multiline
        contentEditable
        suppressContentEditableWarning
        onInput={syncHtml}
        onMouseUp={saveSelection}
        onKeyUp={saveSelection}
        onBlur={saveSelection}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) event.preventDefault();
        }}
        onDrop={(event) => event.preventDefault()}
        onPaste={(event) => {
          event.preventDefault();
          document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
        }}
        className="min-h-48 p-3 text-sm leading-relaxed outline-none [&_a]:text-[#006bea] [&_a]:underline [&_ol]:list-decimal [&_ul]:list-disc [&_li]:ml-5"
      />
    </div>
  );
}

export function BriefResults({ filename, rows }: { filename: string; rows: BriefResultRow[] }) {
  return (
    <main className="mx-auto max-w-[96rem]">
      <header className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight">Brief Converter Results</h1>
        <p className="mt-1 break-all text-sm text-muted-foreground">{filename} &middot; {rows.length} brief(s)</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Edit the subheadline in Visual or HTML mode, then copy its HTML to paste into the system.
        </p>
      </header>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[64rem] table-fixed border-collapse text-left text-sm">
          <thead className="bg-muted">
            <tr>
              <th scope="col" className="w-[15%] p-3">Model Code</th>
              <th scope="col" className="w-[21%] p-3">Brief input</th>
              <th scope="col" className="w-[17%] p-3">Headline</th>
              <th scope="col" className="p-3">Subheadline</th>
              <th scope="col" className="w-40 p-3">Copy subheadline</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => <BriefRow key={row.id} row={row} />)}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function BriefRow({ row }: { row: BriefResultRow }) {
  const [html, setHtml] = useState(row.subheadline);
  const [mode, setMode] = useState<"visual" | "html">("visual");
  const [copyStatus, setCopyStatus] = useState<"copied" | "error">();

  function updateHtml(value: string) {
    setHtml(value);
    setCopyStatus(undefined);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(html);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  }

  const label = `Subheadline for ${row.source}`;
  return (
    <tr className="border-t border-border align-top">
      <td className="break-words p-3 font-mono text-xs">
        {row.modelCodes?.length ? (
          <ul className="space-y-1">
            {row.modelCodes.map((code) => <li key={code}>{code}</li>)}
          </ul>
        ) : <span className="font-sans text-muted-foreground">No model code</span>}
      </td>
      <td className="p-3">
        <p className="mb-2 text-xs font-medium text-muted-foreground">{row.source}</p>
        <div className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs leading-relaxed">{row.briefInput}</div>
      </td>
      <td className="break-words p-3 font-medium">{row.headline || <span className="text-muted-foreground">No headline</span>}</td>
      <td className="p-3">
        <div role="group" aria-label={`Editor mode for ${row.source}`} className="mb-2 flex gap-1.5">
          <Button size="sm" variant={mode === "visual" ? "secondary" : "ghost"} aria-pressed={mode === "visual"} onClick={() => setMode("visual")}>
            Visual
          </Button>
          <Button size="sm" variant={mode === "html" ? "secondary" : "ghost"} aria-pressed={mode === "html"} onClick={() => setMode("html")}>
            HTML
          </Button>
        </div>
        {mode === "visual" ? (
          <VisualEditor html={html} label={label} onChange={updateHtml} />
        ) : (
          <textarea
            aria-label={`${label} HTML source`}
            value={html}
            onChange={(event) => updateHtml(event.target.value)}
            spellCheck={false}
            className="min-h-48 w-full resize-y rounded-md border border-input bg-background p-3 font-mono text-xs leading-relaxed outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        )}
        {row.warning && <p className="mt-2 text-xs text-amber-800 dark:text-amber-200">{row.warning}</p>}
      </td>
      <td className="p-3">
        <Button size="sm" variant="outline" onClick={copy} disabled={!html.trim()} aria-label={`Copy subheadline for ${row.source}`}>
          {copyStatus === "copied" ? <Check /> : <Copy />}
          {copyStatus === "copied" ? "Copied" : "Copy HTML"}
        </Button>
        <span role="status" className="mt-2 block text-xs text-muted-foreground">
          {copyStatus === "error" && "Clipboard unavailable. Copy from HTML mode."}
          {copyStatus === "copied" && <span className="sr-only">Subheadline HTML copied</span>}
        </span>
      </td>
    </tr>
  );
}
