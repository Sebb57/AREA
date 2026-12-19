import { describe, expect, it } from "bun:test";
import {
  graphFromFlow,
  graphToFlow,
} from "../src/pages/workflow/feature/graph";
import type { WorkflowGraph } from "../src/lib/workflows";

const workflow = {
  version: 1,
  trigger: {
    id: "trigger",
    componentId: "github.issue_opened",
    connectionId: "github",
    params: { repository: "team/area" },
  },
  steps: [
    {
      id: "label",
      type: "reaction",
      componentId: "github.add_label",
      connectionId: "github",
      params: {
        repository: "team/area",
        number: "{{ trigger.number }}",
        label: "triage",
      },
    },
  ],
} satisfies WorkflowGraph;

describe("workflow editor", () => {
  it("preserves a manual workflow when reopening and saving", () => {
    const { nodes, edges } = graphToFlow(workflow);
    expect(nodes.map((node) => node.data.catalogId)).toEqual([
      "github.issue_opened",
      "github.add_label",
    ]);
    expect(graphFromFlow(nodes, edges, [])).toEqual(workflow);
  });

  it("keeps a reaction on the No branch even when Yes is empty", () => {
    const graph = {
      ...workflow,
      steps: [
        {
          type: "condition" as const,
          predicate: {
            operator: "contains",
            input: "{{ trigger.labels }}",
            value: "skip",
          },
          whenTrue: [],
          whenFalse: workflow.steps,
        },
      ],
    };
    const { nodes, edges } = graphToFlow(graph);
    expect(graphFromFlow(nodes, edges, [])).toEqual(graph);
  });

  it("rejects a cycle", () => {
    const { nodes, edges } = graphToFlow(workflow);
    edges.push({ id: "loop", source: "label", target: "trigger" });
    expect(() => graphFromFlow(nodes, edges, [])).toThrow();
  });
});
