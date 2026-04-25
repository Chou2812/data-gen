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
}

export function Tabs({ items, value, onChange, className }: TabsProps) {
  const current = items.find((i) => i.id === value) ?? items[0];
  return (
    <div className={cn("flex flex-col", className)}>
      <div
        role="tablist"
        className="flex border-b border-border overflow-x-auto"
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
                "flex-1 whitespace-nowrap px-3 py-2 text-xs font-medium border-b-2 transition-colors",
                "disabled:cursor-not-allowed disabled:opacity-40",
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {it.label}
            </button>
          );
        })}
      </div>
      <div className="flex-1">{current?.content}</div>
    </div>
  );
}
