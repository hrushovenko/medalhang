import type { EntryStatus, Priority } from "@medalhang/shared";

export const PRIORITY_LABELS: Record<Priority, string> = {
  A: "A: goal race",
  B: "B: important",
  C: "C: training or fun",
};

export const STATUS_LABELS: Record<EntryStatus, string> = {
  planned: "Planned",
  registered: "Registered",
  done: "Done",
  dns: "Did not start",
};
