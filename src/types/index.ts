export interface DataEntry {
  id: string;
  title: string;
  category: string;
  amount: number;
  notes: string;
  createdAt: number;
}

export type NewDataEntry = Omit<DataEntry, "id" | "createdAt">;
