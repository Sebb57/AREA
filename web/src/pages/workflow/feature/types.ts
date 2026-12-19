import type { OptionsKey } from "../../../lib/connections";

export type StepKind = "trigger" | "reaction" | "condition";
export type ServiceId =
  "discord" | "github" | "gmail" | "spotify" | "twitch" | "logic";

export type ParamField = {
  key: string;
  label: string;
  type: "text" | "textarea" | "select";
  required?: boolean;
  placeholder?: string;
  optionsKey?: OptionsKey;
  dependsOn?: string;
  options?: { value: string; label: string }[];
};

export type CatalogItem = {
  id: string;
  kind: StepKind;
  service: ServiceId;
  label: string;
  description: string;
  params: ParamField[];
  outputs: string[];
};

export type StepData = {
  catalogId: string;
  kind: StepKind;
  service: ServiceId;
  label: string;
  params: Record<string, string>;
  connectionId?: string;
};
