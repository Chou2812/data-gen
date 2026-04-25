import type { QaEntry } from "@/types/qa";

const DUP_COLORS = [
  "#ffd6d6",
  "#ffd9b3",
  "#fffab3",
  "#d4f5d4",
  "#b3e5fc",
  "#e1d4f5",
  "#fce4ec",
  "#d4eeee",
];

export function dupKey(e: {
  pimType: string;
  siteCode: string;
  modelKeyword: string;
}) {
  return `${e.pimType}|${e.siteCode}|${e.modelKeyword.toUpperCase()}`;
}

export function getDuplicateColorMap(
  entries: Pick<QaEntry, "pimType" | "siteCode" | "modelKeyword">[],
): Record<string, string> {
  const count: Record<string, number> = {};
  for (const e of entries) {
    const key = dupKey(e);
    count[key] = (count[key] || 0) + 1;
  }
  const colorMap: Record<string, string> = {};
  let idx = 0;
  for (const [key, cnt] of Object.entries(count)) {
    if (cnt > 1) colorMap[key] = DUP_COLORS[idx++ % DUP_COLORS.length];
  }
  return colorMap;
}
