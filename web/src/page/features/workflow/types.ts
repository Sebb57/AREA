export type StepKind = "trigger" | "reaction" | "condition";
export type ServiceId = "discord" | "github" | "gmail" | "spotify" | "twitch" | "logic";

export type CatalogItem = {
  id: string;
  kind: StepKind;
  service: ServiceId;
  label: string;
};

export type StepData = {
  catalogId: string;
  kind: StepKind;
  service: ServiceId;
  label: string;
};
