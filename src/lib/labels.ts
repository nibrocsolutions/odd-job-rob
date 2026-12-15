export const STATUSES = [
  "inquiry",
  "scheduled",
  "in_progress",
  "completed",
  "invoiced",
  "paid",
  "cancelled",
] as const;

export const STATUS_LABELS: Record<string, string> = {
  inquiry: "Inquiry",
  scheduled: "Scheduled",
  in_progress: "In progress",
  completed: "Completed",
  invoiced: "Invoiced",
  paid: "Paid",
  cancelled: "Cancelled",
};

export const PRIORITIES = ["low", "normal", "urgent"] as const;

export const PRIORITY_LABELS: Record<string, string> = {
  low: "Low",
  normal: "Normal",
  urgent: "Urgent",
};

export const CATEGORIES = ["software", "hvac", "fixtures", "wifi", "household", "other"] as const;

export const CATEGORY_LABELS: Record<string, string> = {
  software: "Software",
  hvac: "HVAC",
  fixtures: "Fixtures",
  wifi: "Wi-Fi",
  household: "Household",
  other: "Other",
};

export const LINE_KINDS = ["labor", "material", "other"] as const;

export const KIND_LABELS: Record<string, string> = {
  labor: "Time",
  material: "Materials",
  other: "Other",
};

export const METHOD_LABELS: Record<string, string> = {
  stripe: "Card",
  cash: "Cash",
  check: "Check",
  other: "Other",
};

export function allowed(value: string, options: readonly string[]): boolean {
  return options.includes(value);
}
