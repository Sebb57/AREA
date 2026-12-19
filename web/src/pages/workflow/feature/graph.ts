import type { Edge, Node, XYPosition } from "@xyflow/react";
import { connectedAccount, type Connection } from "../../../lib/connections";
import type {
  WorkflowGraph,
  WorkflowNode,
  WorkflowReaction,
} from "../../../lib/workflows";
import { CATALOG } from "./catalog";
import type { CatalogItem, StepData } from "./types";

export type StepNode = Node<StepData>;

export function makeNode(
  id: string,
  item: CatalogItem,
  position: XYPosition,
  params: StepData["params"] = {},
): StepNode {
  const { kind, service, label } = item;
  return {
    id,
    position,
    data: { catalogId: item.id, kind, service, label, params },
  };
}

export function nextId(nodes: StepNode[], item: CatalogItem) {
  if (item.kind === "trigger") return "trigger";
  let index = 1;
  const ids = new Set(nodes.map((node) => node.id));
  while (ids.has(`node_${index}`)) index++;
  return `node_${index}`;
}

function catalogItem(id: string) {
  const item = CATALOG.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`Unknown component: ${id}`);
  return item;
}

export function graphToFlow(graph: WorkflowGraph) {
  const nodes: StepNode[] = [];
  const edges: Edge[] = [];
  if (!graph.trigger) return { nodes, edges };

  function append(
    step: WorkflowNode,
    x: number,
    y: number,
    source?: string,
    label?: string,
  ) {
    const node = makeNode(
      step.id,
      catalogItem(step.componentId),
      { x, y },
      step.params,
    );
    node.data.connectionId = step.connectionId;
    nodes.push(node);
    if (source)
      edges.push({ id: `edge-${step.id}`, source, target: step.id, label });
    return step.id;
  }

  let source = append(graph.trigger, 0, 180);
  graph.steps.forEach((step, index) => {
    const x = (index + 1) * 240;
    if (step.type === "reaction") {
      source = append(step, x, 180, source);
      return;
    }

    const id = `condition-step-${index}`;
    const { input, operator, value } = step.predicate;
    nodes.push(
      makeNode(
        id,
        catalogItem("logic.condition"),
        { x, y: 180 },
        { left: input, operator, right: value },
      ),
    );
    edges.push({ id: `edge-${id}`, source, target: id });

    function branch(steps: WorkflowReaction[], label: string, y: number) {
      let previous = id;
      steps.forEach((reaction, i) => {
        previous = append(
          reaction,
          x + (i + 1) * 240,
          y,
          previous,
          i === 0 ? label : undefined,
        );
      });
    }

    branch(step.whenTrue, "Yes", 60);
    branch(step.whenFalse, "No", 300);
  });
  return { nodes, edges };
}

function workflowNode(
  { id, data }: StepNode,
  connections: Connection[],
): WorkflowNode {
  const connectionId =
    data.connectionId ?? connectedAccount(connections, data.service)?.id;
  if (!connectionId) throw new Error("Each step needs a connected service.");
  return { id, componentId: data.catalogId, connectionId, params: data.params };
}

export function graphFromFlow(
  nodes: StepNode[],
  edges: Edge[],
  connections: Connection[],
): WorkflowGraph {
  const trigger = nodes.find((node) => node.data.kind === "trigger");
  if (!trigger) throw new Error("Add a trigger.");

  const byId = new Map(nodes.map((node) => [node.id, node]));
  const visited = new Set<string>([trigger.id]);

  function targets(node: StepNode) {
    return edges
      .filter((edge) => edge.source === node.id)
      .map((edge) => {
        const target = byId.get(edge.target);
        if (!target) throw new Error("A connected step is missing.");
        return { target, label: edge.label };
      });
  }

  function next(node: StepNode) {
    const outgoing = targets(node);
    if (outgoing.length > 1)
      throw new Error("Connect reactions one at a time.");
    return outgoing[0]?.target;
  }

  function reaction(node: StepNode): WorkflowReaction {
    if (visited.has(node.id))
      throw new Error("A step cannot run twice in the same workflow.");
    if (node.data.kind !== "reaction") throw new Error("Expected a reaction.");
    visited.add(node.id);
    return { type: "reaction", ...workflowNode(node, connections) };
  }

  function chain(start?: StepNode) {
    const reactions: WorkflowReaction[] = [];
    let current = start;
    while (current?.data.kind === "reaction") {
      reactions.push(reaction(current));
      current = next(current);
    }
    return { reactions, current };
  }

  const { reactions, current } = chain(next(trigger));
  const steps: WorkflowGraph["steps"] = [...reactions];
  if (current) {
    if (current.data.kind !== "condition")
      throw new Error("A trigger must be the first step.");
    visited.add(current.id);
    const outgoing = targets(current).sort(
      (a, b) => a.target.position.y - b.target.position.y,
    );
    if (outgoing.length > 2)
      throw new Error("A condition can only have two branches.");
    const yes =
      outgoing.find((edge) => edge.label === "Yes") ??
      outgoing.find((edge) => edge.label !== "No");
    const no = outgoing.find((edge) => edge !== yes);
    const whenTrue = chain(yes?.target);
    const whenFalse = chain(no?.target);
    if (whenTrue.current || whenFalse.current)
      throw new Error("Only reactions can follow a condition.");
    const { left, operator, right } = current.data.params;
    steps.push({
      type: "condition",
      predicate: {
        operator: operator ?? "contains",
        input: left ?? "",
        value: right ?? "",
      },
      whenTrue: whenTrue.reactions,
      whenFalse: whenFalse.reactions,
    });
  }

  const last = steps.at(-1);
  const destination = last?.type === "condition" ? last.whenTrue : steps;
  for (const node of nodes) {
    if (!visited.has(node.id)) destination.push(reaction(node));
  }
  return { version: 1, trigger: workflowNode(trigger, connections), steps };
}

export function availableData(id: string, nodes: StepNode[], edges: Edge[]) {
  const found = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const current = stack.pop();
    for (const edge of edges) {
      if (edge.target === current && !found.has(edge.source)) {
        found.add(edge.source);
        stack.push(edge.source);
      }
    }
  }

  return nodes
    .filter((node) => found.has(node.id))
    .map((node) => {
      const item = catalogItem(node.data.catalogId);
      return {
        ref: node.id,
        label: `${node.id} · ${item.label}`,
        keys: item.outputs,
      };
    })
    .filter((data) => data.keys.length > 0);
}
