import { createHash } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { prisma } from '../auth/auth.js';
import type { WorkflowRun } from '../generated/prisma/client.js';
import { graphNodes, record } from '../workflows/workflow-graph.js';

function publicCode(value: unknown) {
    return typeof value === 'string' && /^[A-Z][A-Z_0-9]{0,79}$/.test(value)
        ? value
        : undefined;
}

@Injectable()
export class RunsService {
    async list(userId: string, workflowId: string) {
        const workflow = await prisma.workflow.findUnique({
            where: {
                id: workflowId,
                userId,
                lifecycleState: { not: 'deleted' },
            },
            select: {
                runs: {
                    take: 20,
                    orderBy: [{ createdAt: 'desc' }, { eventKey: 'desc' }],
                    select: {
                        eventKey: true,
                        status: true,
                        createdAt: true,
                        finishedAt: true,
                        result: true,
                        graphSnapshot: true,
                    },
                },
            },
        });
        if (!workflow) throw new NotFoundException();
        return workflow.runs.map((run) => formatRun(workflowId, run));
    }
}

function formatRun(
    workflowId: string,
    run: Pick<
        WorkflowRun,
        | 'eventKey'
        | 'status'
        | 'createdAt'
        | 'finishedAt'
        | 'result'
        | 'graphSnapshot'
    >,
) {
    const result = record(run.result);
    const componentsByNode = new Map(
        graphNodes(run.graphSnapshot).map((node) => [
            node.id,
            node.componentId,
        ]),
    );

    const reactions = [];
    if (Array.isArray(result?.reactions)) {
        for (const value of result.reactions as unknown[]) {
            const outcome = record(value);
            if (!outcome) continue;

            const { nodeId, status } = outcome;
            const componentId = componentsByNode.get(nodeId);
            if (typeof componentId !== 'string') continue;
            if (status !== 'succeeded' && status !== 'failed') continue;

            const errorCode = publicCode(outcome.errorCode);
            reactions.push({
                nodeId,
                componentId,
                status,
                ...(errorCode && { errorCode }),
            });
        }
    }

    const warnings = [];
    if (Array.isArray(result?.warnings)) {
        for (const value of result.warnings as unknown[]) {
            const warning = record(value);
            const code = publicCode(warning?.code);
            if (!code) continue;

            const nodeId = warning?.nodeId;
            warnings.push({
                code,
                ...(componentsByNode.has(nodeId) && { nodeId }),
            });
        }
    }

    const error = record(result?.error);
    const errorCode = publicCode(error?.code);
    const errorNodeId = error?.nodeId;
    return {
        id: createHash('sha256')
            .update(JSON.stringify([workflowId, run.eventKey]))
            .digest('hex'),
        status: run.status,
        createdAt: run.createdAt,
        ...(run.finishedAt && { finishedAt: run.finishedAt }),
        ...(typeof result?.branch === 'boolean' && { branch: result.branch }),
        reactions,
        warnings,
        ...(errorCode && {
            error: {
                code: errorCode,
                ...(componentsByNode.has(errorNodeId) && {
                    nodeId: errorNodeId,
                }),
            },
        }),
    };
}
