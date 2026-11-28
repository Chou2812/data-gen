import { type ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface TabItem {
  id: string;
  label: string;
  content: ReactNode;
  disabled?: boolean;
}

interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
  tabListClassName?: string;
}

export function Tabs({ items, value, onChange, className, tabListClassName }: TabsProps) {
  const current = items.find((i) => i.id === value) ?? items[0];
  return (
    <div className={cn("flex flex-col", className)}>
      <div
        role="tablist"
        className={cn(
          "flex gap-1 overflow-x-auto border-b border-border bg-gradient-to-b from-brand-purple-soft/40 to-transparent px-1.5 pt-1.5",
          tabListClassName,
        )}
      >
        {items.map((it) => {
          const active = it.id === current?.id;
          return (
            <button
              key={it.id}
              role="tab"
              type="button"
              disabled={it.disabled}
              aria-selected={active}
              onClick={() => onChange(it.id)}
              className={cn(
                "relative flex-1 whitespace-nowrap rounded-t-md px-3 py-1.5 text-xs font-medium transition-all",
                "disabled:cursor-not-allowed disabled:opacity-40",
                active
                  ? "bg-card text-foreground shadow-soft"
                  : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
              )}
            >
              {it.label}
              {active && (
                <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-primary" />
              )}
            </button>
          );
        })}
      </div>
      <div className="flex-1">{current?.content}</div>
    </div>
  );
}
