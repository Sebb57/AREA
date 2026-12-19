import { isDeepStrictEqual } from 'node:util';
import {
    ConflictException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { prisma } from '../auth/auth.js';
import { Prisma, type Workflow } from '../generated/prisma/client.js';
import { ComponentError } from '../services/component.js';
import { hasUsableCredentials } from '../services/connections/connection-store.js';
import { ConnectionsService } from '../services/connections/connections.service.js';
import { componentFor } from '../services/registry.js';
import {
    graphNodes,
    invalid,
    record,
    validateGraph,
    workflowNodes,
    type WorkflowGraph,
} from './workflow-graph.js';

const workflowSummaryFields = {
    id: true,
    name: true,
    lifecycleState: true,
    updatedAt: true,
} as const;

const workflowDetailFields = {
    ...workflowSummaryFields,
    graph: true,
} as const;

type WorkflowDetail = Pick<Workflow, keyof typeof workflowDetailFields>;

@Injectable()
export class WorkflowsService {
    constructor(
        @Inject(ConnectionsService)
        private readonly connections: ConnectionsService,
    ) {}

    async findAll(userId: string) {
        const workflows = await prisma.workflow.findMany({
            where: { userId, lifecycleState: { not: 'deleted' } },
            select: workflowDetailFields,
            orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        });
        const connections = await this.connectionStatus(userId, workflows);
        return workflows.map((workflow) =>
            this.summary(workflow, this.blockedReason(workflow, connections)),
        );
    }

    async findOne(userId: string, workflowId: string) {
        const workflow = await this.findOwnedWorkflow(userId, workflowId);
        return this.detail(userId, workflow);
    }

    async create(userId: string, body: unknown) {
        const input = record(body);
        const name = this.validateName(input?.name);
        let graph: WorkflowGraph | { version: number; steps: never[] };
        if (input?.graph === undefined) {
            graph = { version: 1, steps: [] };
        } else {
            graph = validateGraph(input.graph);
            await this.validateTargets(userId, graph, false);
        }
        const workflow = await prisma.workflow.create({
            data: { userId, name, graph },
            select: workflowDetailFields,
        });
        return this.detail(userId, workflow);
    }

    async update(userId: string, workflowId: string, body: unknown) {
        const { name, graph, enabled } = record(body) ?? {};
        if (
            name === undefined &&
            graph === undefined &&
            enabled === undefined
        ) {
            invalid('body', 'Supply name, graph or enabled');
        }
        if (enabled !== undefined && typeof enabled !== 'boolean') {
            invalid('enabled', 'Expected a boolean');
        }

        const nextName =
            name === undefined ? undefined : this.validateName(name);
        const nextGraph =
            graph === undefined ? undefined : validateGraph(graph);
        const current = await this.findOwnedWorkflow(userId, workflowId);
        const wasEnabled = current.lifecycleState === 'enabled';
        const nowEnabled = enabled ?? wasEnabled;
        if (nextGraph || enabled === true) {
            await this.validateTargets(
                userId,
                nextGraph ?? validateGraph(current.graph),
                nowEnabled,
            );
        }

        const triggerChanged =
            nextGraph &&
            !isDeepStrictEqual(
                nextGraph.trigger,
                record(current.graph)?.trigger,
            );
        const restartHook = nowEnabled && (!wasEnabled || triggerChanged);
        const [workflow] = await prisma.workflow.updateManyAndReturn({
            where: {
                id: workflowId,
                userId,
                lifecycleState: current.lifecycleState,
                hookGeneration: current.hookGeneration,
                ...((nextGraph || enabled === true) && {
                    graph: { equals: current.graph as Prisma.InputJsonValue },
                }),
            },
            data: {
                name: nextName,
                graph: nextGraph,
                lifecycleState: nowEnabled ? 'enabled' : 'disabled',
                updatedAt: new Date(),
                ...(restartHook && {
                    hookGeneration: { increment: 1 },
                    listenFrom: new Date(),
                    hookCursor: Prisma.DbNull,
                }),
                ...(enabled === false && {
                    listenFrom: null,
                    hookCursor: Prisma.DbNull,
                }),
            },
            select: workflowDetailFields,
        });
        if (!workflow) {
            await this.findOwnedWorkflow(userId, workflowId);
            throw new ConflictException({
                code: 'WORKFLOW_CHANGED',
                message: 'Reload the workflow and retry',
            });
        }
        return this.detail(userId, workflow);
    }

    async remove(userId: string, workflowId: string) {
        const { count } = await prisma.workflow.updateMany({
            where: {
                id: workflowId,
                userId,
                lifecycleState: { not: 'deleted' },
            },
            data: { lifecycleState: 'deleted', updatedAt: new Date() },
        });
        if (!count) throw new NotFoundException();
    }

    private async findOwnedWorkflow(userId: string, workflowId: string) {
        const workflow = await prisma.workflow.findUnique({
            where: {
                id: workflowId,
                userId,
                lifecycleState: { not: 'deleted' },
            },
            select: { ...workflowDetailFields, hookGeneration: true },
        });
        if (!workflow) throw new NotFoundException();
        return workflow;
    }

    private validateName(value: unknown) {
        if (typeof value !== 'string' || !value.trim())
            invalid('name', 'A workflow name is required');
        return value.trim();
    }

    private async validateTargets(
        userId: string,
        graph: WorkflowGraph,
        enabling: boolean,
    ) {
        for (const node of workflowNodes(graph)) {
            const entry = componentFor(node.componentId);
            if (!entry) invalid('graph', 'Unknown component');
            try {
                await this.connections.target(
                    userId,
                    node.connectionId,
                    entry.serviceId,
                    node.componentId,
                    node.params,
                );
            } catch (error) {
                if (!(error instanceof ComponentError)) throw error;
                if (enabling) {
                    throw new ConflictException({
                        code: 'WORKFLOW_BLOCKED',
                        reason: error.code,
                        nodeId: node.id,
                    });
                }
                invalid('graph', `${node.id}: ${error.message}`);
            }
        }
    }

    private async connectionStatus(
        userId: string,
        workflows: WorkflowDetail[],
    ) {
        if (
            workflows.some((workflow) => workflow.lifecycleState === 'enabled')
        ) {
            try {
                return await this.connections.forUser(userId);
            } catch (error) {
                if (!(error instanceof ComponentError)) throw error;
            }
        }
        return {};
    }

    private blockedReason(
        workflow: WorkflowDetail,
        connections: Awaited<ReturnType<ConnectionsService['forUser']>>,
    ) {
        if (workflow.lifecycleState !== 'enabled') return;
        for (const node of graphNodes(workflow.graph)) {
            const entry =
                typeof node.componentId === 'string' &&
                componentFor(node.componentId);
            const connection = entry ? connections[entry.serviceId] : undefined;
            if (
                !connection?.credentials ||
                connection.id !== node.connectionId
            ) {
                return 'CONNECTION_UNAVAILABLE';
            }
            if (!hasUsableCredentials(connection.credentials)) {
                return 'CONNECTION_EXPIRED';
            }
        }
    }

    private summary(
        { id, name, lifecycleState, updatedAt }: WorkflowDetail,
        blockedReason?: string,
    ) {
        const enabled = lifecycleState === 'enabled';
        return {
            id,
            name,
            enabled,
            status: enabled
                ? blockedReason
                    ? 'blocked'
                    : 'active'
                : 'disabled',
            updatedAt,
        };
    }

    private async detail(userId: string, workflow: WorkflowDetail) {
        const connections = await this.connectionStatus(userId, [workflow]);
        const blockedReason = this.blockedReason(workflow, connections);
        return {
            ...this.summary(workflow, blockedReason),
            graph: workflow.graph,
            ...(blockedReason && { blockedReason }),
        };
    }
}
