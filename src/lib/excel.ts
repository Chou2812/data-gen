import * as XLSX from "xlsx";
import type { DataEntry } from "@/types";

function toRow(entry: DataEntry) {
  return {
    ID: entry.id,
    Title: entry.title,
    Category: entry.category,
    Amount: entry.amount,
    Notes: entry.notes,
    "Created At": new Date(entry.createdAt).toISOString(),
  };
}

export async function downloadEntriesAsExcel(
  entries: DataEntry[],
  filename = `data-gen-${new Date().toISOString().slice(0, 10)}.xlsx`,
): Promise<void> {
  const ws = XLSX.utils.json_to_sheet(entries.map(toRow));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Entries");

  const buffer: ArrayBuffer = XLSX.write(wb, {
    bookType: "xlsx",
    type: "array",
  });
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);

  try {
    await chrome.downloads.download({ url, filename, saveAs: true });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
