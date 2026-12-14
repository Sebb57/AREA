import { useCallback } from "react";
import { ReactFlow, Background, Controls, useNodesState, useEdgesState, addEdge, type Node, type Edge, type Connection, } from "@xyflow/react";
import "@xyflow/react/dist/style.css";

const initialNodes: Node[] = [
  { id: "trigger", position: { x: 0, y: 0 }, data: { label: "GitHub · Issue ouverte" } },
  { id: "r1", position: { x: 0, y: 120 }, data: { label: "Discord · Envoyer un message" } },
];
const initialEdges: Edge[] = [{ id: "e1", source: "trigger", target: "r1" }];

export function WorkflowPage() {
  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  const onConnect = useCallback(
    (c: Connection) => setEdges((eds) => addEdge(c, eds)),
    [setEdges],
  );

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      <aside style={{ width: 260 }}>Bibliothèque</aside>
      <div style={{ flex: 1 }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
        >
          <Background />
          <Controls />
        </ReactFlow>
      </div>
      <aside style={{ width: 340 }}>Réglages</aside>
    </div>
  );
}