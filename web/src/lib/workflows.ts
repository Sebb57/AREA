import { request } from "./api";

export type WorkflowStatus = "active" | "blocked" | "disabled";

export type WorkflowSummary = {
  id: string;
  name: string;
  enabled: boolean;
  status: WorkflowStatus;
  updatedAt: string;
};

export type WorkflowNode = {
  id: string;
  componentId: string;
  connectionId: string;
  params: Record<string, string>;
};

export type WorkflowReaction = WorkflowNode & { type: "reaction" };

export type WorkflowCondition = {
  type: "condition";
  predicate: {
    operator: string;
    input: string;
    value: string;
  };
  whenTrue: WorkflowReaction[];
  whenFalse: WorkflowReaction[];
};

export type WorkflowGraph = {
  version: 1;
  trigger?: WorkflowNode;
  steps: Array<WorkflowReaction | WorkflowCondition>;
};

export type Workflow = WorkflowSummary & {
  graph: WorkflowGraph;
  blockedReason?: string;
};

export function getWorkflows() {
  return request<WorkflowSummary[]>("/workflows");
}

export function getWorkflow(id: string) {
  return request<Workflow>(`/workflows/${id}`);
}

export function createWorkflow(name: string) {
  return request<Workflow>("/workflows", {
    method: "POST",
    body: { name },
  });
}

export function updateWorkflow(
  id: string,
  graph: WorkflowGraph | undefined,
  enabled?: boolean,
) {
  return request<Workflow>(`/workflows/${id}`, {
    method: "PATCH",
    body: { graph, enabled },
  });
}

export function getRuns(id: string) {
  return request<
    { status: string; createdAt: string; error?: { code: string } }[]
  >(`/workflows/${id}/runs`);
}
