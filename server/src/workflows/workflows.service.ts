import {
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { prisma } from '../auth/auth.js';
import type { Workflow } from '../generated/prisma/client.js';
import { invalid, record, validateGraph } from './workflow-graph.js';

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

const blockedReason = 'CONNECTION_UNAVAILABLE';

@Injectable()
export class WorkflowsService {
    async findAll(userId: string) {
        const workflows = await prisma.workflow.findMany({
            where: { userId, lifecycleState: { not: 'deleted' } },
            select: workflowSummaryFields,
            orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        });
        return workflows.map((workflow) => this.summary(workflow));
    }

    async findOne(userId: string, workflowId: string) {
        const workflow = await this.findOwnedWorkflow(userId, workflowId);
        return this.detail(workflow);
    }

    async create(userId: string, body: unknown) {
        const input = record(body);
        const name = this.validateName(input?.name);
        const graph = validateGraph(input?.graph);
        const workflow = await prisma.workflow.create({
            data: { userId, name, graph },
            select: workflowDetailFields,
        });
        return this.detail(workflow);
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
        const excludedStates = ['deleted'];
        // Changes to an enabled graph require the same checks as activation.
        if (nextGraph && enabled === undefined) excludedStates.push('enabled');

        if (enabled !== true) {
            const [workflow] = await prisma.workflow.updateManyAndReturn({
                where: {
                    id: workflowId,
                    userId,
                    lifecycleState: { notIn: excludedStates },
                },
                data: {
                    name: nextName,
                    graph: nextGraph,
                    lifecycleState: enabled === false ? 'disabled' : undefined,
                    updatedAt: new Date(),
                },
                select: workflowDetailFields,
            });
            if (workflow) return this.detail(workflow);
        }

        await this.findOwnedWorkflow(userId, workflowId);
        throw new ConflictException({
            code: 'WORKFLOW_BLOCKED',
            reason: blockedReason,
        });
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
            select: workflowDetailFields,
        });
        if (!workflow) throw new NotFoundException();
        return workflow;
    }

    private validateName(value: unknown) {
        if (typeof value !== 'string' || !value.trim())
            invalid('name', 'A workflow name is required');
        return value.trim();
    }

    private summary(
        workflow: Pick<Workflow, keyof typeof workflowSummaryFields>,
    ) {
        const { id, name, lifecycleState, updatedAt } = workflow;
        const enabled = lifecycleState === 'enabled';
        return {
            id,
            name,
            enabled,
            status: enabled ? 'blocked' : 'disabled',
            updatedAt,
        };
    }

    private detail(
        workflow: Pick<Workflow, keyof typeof workflowDetailFields>,
    ) {
        const summary = this.summary(workflow);
        return {
            ...summary,
            graph: workflow.graph,
            ...(summary.enabled && { blockedReason }),
        };
    }
}
