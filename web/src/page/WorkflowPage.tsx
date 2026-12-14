import { useCallback, type DragEvent } from "react";
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Controls, useNodesState, useEdgesState, useReactFlow, addEdge, type Node, type Edge, type Connection, type XYPosition,} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./features/workflow/workflow.css";
import { Library, DRAG_MIME } from "./features/workflow/components/Library";
import { CATALOG } from "./features/workflow/catalog";
import type { CatalogItem, StepData, StepKind } from "./features/workflow/types";

type StepNode = Node<StepData>;

function makeNode(item: CatalogItem, position: XYPosition): StepNode {
  return {
    id: crypto.randomUUID(),
    position,
    data: { catalogId: item.id, kind: item.kind, service: item.service, label: item.label },
  };
}

function WorkflowEditor() {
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
    setNodes((nds) => [...nds, makeNode(item, pos)]);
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
          <Background variant={BackgroundVariant.Lines} gap={40} color="#EFE5F1" />
          <Controls />
        </ReactFlow>
        {nodes.length === 0 && (
          <p className="wf-empty">Glissez un déclencheur ici pour commencer.</p>
        )}
      </main>

      <aside className="wf-panel wf-inspector" aria-label="Réglages de l’étape">
        <h2 className="wf-panel__title">Réglages</h2>
        <p className="wf-hint">Sélectionnez une étape pour la configurer.</p>
      </aside>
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
