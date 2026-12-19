import { useCallback, useEffect, useState, type DragEvent } from "react";
import { useParams } from "react-router";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  useNodesState,
  useEdgesState,
  useReactFlow,
  addEdge,
  type Edge,
  type Connection,
  type XYPosition,
} from "@xyflow/react";
import { ApiError } from "../../lib/api";
import {
  connectedAccount,
  getConnections,
  type Connection as ServiceConnection,
} from "../../lib/connections";
import {
  getWorkflow,
  updateWorkflow,
  type Workflow,
} from "../../lib/workflows";
import { Inspector } from "./feature/components/Inspector";
import { Library, DRAG_MIME } from "./feature/components/Library";
import { WorkflowToolbar } from "./feature/components/WorkflowToolbar";
import { CATALOG, updateField } from "./feature/catalog";
import {
  availableData,
  graphFromFlow,
  graphToFlow,
  makeNode,
  nextId,
  type StepNode,
} from "./feature/graph";
import type { CatalogItem, StepKind } from "./feature/types";
import "@xyflow/react/dist/style.css";
import "./feature/workflow.css";

function WorkflowEditor() {
  const { id } = useParams();
  const [nodes, setNodes, onNodesChange] = useNodesState<StepNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState(false);
  const [connections, setConnections] = useState<ServiceConnection[]>([]);
  const [workflow, setWorkflow] = useState<Workflow>();
  const { screenToFlowPosition } = useReactFlow();
  const disabledKinds: StepKind[] = [];

  useEffect(() => {
    if (!id) return;

    let active = true;

    getWorkflow(id)
      .then((workflow) => {
        if (!active) return;
        const flow = graphToFlow(workflow.graph);
        setWorkflow(workflow);
        setNodes(flow.nodes);
        setEdges(flow.edges);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, setEdges, setNodes]);

  useEffect(() => {
    getConnections()
      .then(setConnections)
      .catch(() => setConnections([]));
  }, []);

  if (nodes.some((n) => n.data.kind === "trigger"))
    disabledKinds.push("trigger");
  if (nodes.some((n) => n.data.kind === "condition"))
    disabledKinds.push("condition");

  function addNode(item: CatalogItem, position?: XYPosition) {
    if (disabledKinds.includes(item.kind)) return;
    const pos = position ?? {
      x: 0,
      y: nodes.length ? Math.max(...nodes.map((n) => n.position.y)) + 120 : 0,
    };
    setNodes((current) => [
      ...current,
      makeNode(nextId(current, item), item, pos),
    ]);
  }

  async function saveWorkflow(enabled?: boolean) {
    if (!id) return;
    const graph =
      enabled === false ? undefined : graphFromFlow(nodes, edges, connections);
    try {
      setWorkflow(await updateWorkflow(id, graph, enabled));
    } catch (error) {
      if (
        !(error instanceof ApiError) ||
        error.code !== "SERVICE_ACCESS_DENIED"
      )
        throw error;
      const step = nodes.find((node) => node.id === error.nodeId);
      if (step?.data.service === "github") {
        const permission =
          step.data.catalogId === "github.add_label"
            ? " and permission to manage labels"
            : "";
        throw new Error(
          `${step.data.label} (${step.id}) — Check that Issues are enabled and your account has repository access${permission}.`,
        );
      }
      if (step?.data.service !== "discord") throw error;
      const permission =
        step.data.catalogId === "discord.send_message"
          ? "View Channel and Send Messages"
          : "View Channel";
      throw new Error(
        `${step.data.label} (${step.id}) — Choose a server you manage. Check that you and the AREA bot have ${permission} in the selected channel.`,
      );
    }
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
    setNodes((nodes) =>
      nodes.map((node) => {
        if (node.id !== selected.id) return node;
        const params = updateField(node.data, key, value);
        return { ...node, data: { ...node.data, params } };
      }),
    );
  }

  function deleteSelected() {
    if (!selected) return;
    setNodes((nds) => nds.filter((n) => n.id !== selected.id));
    setEdges((eds) =>
      eds.filter((e) => e.source !== selected.id && e.target !== selected.id),
    );
  }

  return (
    <div className="wf-page">
      <Library onAdd={(item) => addNode(item)} disabledKinds={disabledKinds} />

      <main className="wf-canvas">
        {workflow && (
          <WorkflowToolbar workflow={workflow} onSave={saveWorkflow} />
        )}
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onDragOver={onDragOver}
          onDrop={onDrop}
          key={loading ? "loading" : "ready"}
          fitView
        >
          <Background variant={BackgroundVariant.Lines} gap={40} />
          <Controls />
        </ReactFlow>
        {loading && <p className="wf-empty">Loading workflow…</p>}
        {error && <p className="wf-empty">Unable to load this workflow.</p>}
        {!loading && !error && nodes.length === 0 && (
          <p className="wf-empty">Drag a trigger here to get started.</p>
        )}
      </main>

      <Inspector
        key={selected?.id}
        node={selected}
        connectionId={
          selected && connectedAccount(connections, selected.data.service)?.id
        }
        available={selected ? availableData(selected.id, nodes, edges) : []}
        onChange={updateParam}
        onDelete={deleteSelected}
      />
    </div>
  );
}

export function WorkflowPage() {
  const { id } = useParams();

  return (
    <ReactFlowProvider>
      <WorkflowEditor key={id ?? "new"} />
    </ReactFlowProvider>
  );
}
