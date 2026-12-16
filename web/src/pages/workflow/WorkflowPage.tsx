import { Link, useParams } from "react-router";
import { useCallback, type DragEvent } from "react";
import { Inspector, type AvailableData } from "./feature/components/Inspector";
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Controls, useNodesState, useEdgesState, useReactFlow, addEdge, type Node, type Edge, type Connection, type XYPosition,} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./feature/workflow.css";
import { Library, DRAG_MIME } from "./feature/components/Library";
import { CATALOG } from "./feature/catalog";
import type { CatalogItem, StepData, StepKind } from "./feature/types";

type StepNode = Node<StepData>;

function nextId(nodes: StepNode[], item: CatalogItem) {
  if (item.kind === "trigger") return "trigger";
  const nums = nodes.map((n) => Number(n.id.replace("node_", ""))).filter((n) => !isNaN(n));
  return `node_${nums.length ? Math.max(...nums) + 1 : 1}`;
}

function makeNode(id: string, item: CatalogItem, position: XYPosition): StepNode {
  return {
    id,
    position,
    data: { catalogId: item.id, kind: item.kind, service: item.service, label: item.label, params: {} },
  };
}

function WorkflowEditor() {
  const { id } = useParams();
  const isNew = id === undefined;
  const [nodes, setNodes, onNodesChange] = useNodesState<StepNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const { screenToFlowPosition } = useReactFlow();
  const disabledKinds: StepKind[] = [];
  
  if (nodes.some((n) => n.data.kind === "trigger")) disabledKinds.push("trigger");
  if (nodes.some((n) => n.data.kind === "condition")) disabledKinds.push("condition");

  function addNode(item: CatalogItem, position?: XYPosition) {
    if (disabledKinds.includes(item.kind)) return;
    const pos = position ?? {
      x: 0,
      y: nodes.length ? Math.max(...nodes.map((n) => n.position.y)) + 120 : 0,
    };
    setNodes((nds) => [...nds, makeNode(nextId(nds, item), item, pos)]);
  }

  const onConnect = useCallback(
    (c: Connection) => setEdges((eds) => addEdge(c, eds)),
    [setEdges],
  );

  function onDragOver(event: DragEvent) {
    if (!event.dataTransfer.types.includes(DRAG_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    const id = event.dataTransfer.getData(DRAG_MIME);
    const item = CATALOG.find((i) => i.id === id);
    if (!item) return;
    const p = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    addNode(item, { x: p.x - 75, y: p.y - 20 });
  }

  const selected = nodes.find((n) => n.selected);

  function updateParam(key: string, value: string) {
    if (!selected) return;
    setNodes((nds) =>
      nds.map((n) =>
        n.id === selected.id
          ? { ...n, data: { ...n.data, params: { ...n.data.params, [key]: value } } }
          : n,
      ),
    );
  }

  function deleteSelected() {
    if (!selected) return;
    setNodes((nds) => nds.filter((n) => n.id !== selected.id));
    setEdges((eds) => eds.filter((e) => e.source !== selected.id && e.target !== selected.id));
  }

  function previousNodes(id: string): StepNode[] {
    const found = new Set<string>();
    const stack = [id];
    while (stack.length) {
      const current = stack.pop()!;
      for (const e of edges) {
        if (e.target === current && !found.has(e.source)) {
          found.add(e.source);
          stack.push(e.source);
        }
      }
    }
    return nodes.filter((n) => found.has(n.id));
  }

  const available: AvailableData[] = selected
    ? previousNodes(selected.id)
        .map((n) => {
          const item = CATALOG.find((i) => i.id === n.data.catalogId)!;
          return { ref: n.id, label: `${n.id} · ${item.label}`, keys: item.outputs };
        })
        .filter((a) => a.keys.length > 0)
    : [];

  return (
    <div className="wf-page">
      <Library onAdd={(item) => addNode(item)} disabledKinds={disabledKinds} />

      <main className="wf-canvas">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onDragOver={onDragOver}
          onDrop={onDrop}
          fitView
        >
          <Background variant={BackgroundVariant.Lines} gap={40} />
          <Controls />
        </ReactFlow>
        {nodes.length === 0 && (
          <p className="wf-empty">Glissez un déclencheur ici pour commencer.</p>
        )}
      </main>

      <Inspector
        key={selected?.id}
        node={selected}
        available={available}
        onChange={updateParam}
        onDelete={deleteSelected}
      />
    </div>
  );
}

export function WorkflowPage() {
  return (
    <ReactFlowProvider>
      <WorkflowEditor />
    </ReactFlowProvider>
  );
}
