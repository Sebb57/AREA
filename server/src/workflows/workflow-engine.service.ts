import {
    Inject,
    Injectable,
    Logger,
    type OnApplicationBootstrap,
    type OnApplicationShutdown,
} from '@nestjs/common';
import { prisma } from '../auth/auth.js';
import {
    Prisma,
    type Workflow,
    type WorkflowRun,
} from '../generated/prisma/client.js';
import {
    ComponentError,
    type ActionMatch,
    type Outputs,
} from '../services/component.js';
import { ConnectionsService } from '../services/connections/connections.service.js';
import { messagePosted } from '../services/discord/actions/message-posted.js';
import { DiscordGateway } from '../services/discord/discord.gateway.js';
import { DiscordRestClient } from '../services/discord/discord.rest.js';
import type { DiscordMessageEvent } from '../services/discord/discord.types.js';
import { issueOpened } from '../services/github/actions/issue-opened.js';
import { GitHubRestClient } from '../services/github/github.rest.js';
import { parseRepository } from '../services/github/github.types.js';
import { componentFor } from '../services/registry.js';
import { outputReference, record, validateGraph } from './workflow-graph.js';

interface RunResult {
    branch?: boolean;
    reactions: {
        nodeId: string;
        status: 'succeeded' | 'failed';
        errorCode?: string;
    }[];
    warnings: { nodeId?: string; code: string }[];
    error?: { nodeId?: string; code: string };
}

const leaseMs = 120_000;
const githubPollOverlapMs = 120_000;

@Injectable()
export class WorkflowEngine
    implements OnApplicationBootstrap, OnApplicationShutdown
{
    private readonly logger = new Logger(WorkflowEngine.name);
    private readonly timers = new Set<ReturnType<typeof setTimeout>>();
    private readonly pending = new Set<Promise<void>>();
    private unsubscribe?: () => void;
    private stopped = false;

    constructor(
        @Inject(ConnectionsService)
        private readonly connections: ConnectionsService,
        @Inject(GitHubRestClient) private readonly github: GitHubRestClient,
        @Inject(DiscordRestClient) private readonly discord: DiscordRestClient,
        @Inject(DiscordGateway) private readonly gateway: DiscordGateway,
    ) {}

    onApplicationBootstrap() {
        if (!process.env.SERVICE_CONNECTIONS_KEY) return;
        this.unsubscribe = this.gateway.onMessage((event) =>
            this.track(() => this.receiveDiscord(event)),
        );
        this.schedule(5_000, () => this.pollGitHub());
        this.schedule(1_000, () => this.processQueue());
    }

    async onApplicationShutdown() {
        this.stopped = true;
        this.unsubscribe?.();
        for (const timer of this.timers) clearTimeout(timer);
        this.timers.clear();
        await Promise.allSettled(this.pending);
    }

    private schedule(interval: number, run: () => Promise<void>) {
        if (this.stopped) return;
        const timer = setTimeout(() => {
            this.timers.delete(timer);
            void this.track(run).finally(() => this.schedule(interval, run));
        }, interval);
        this.timers.add(timer);
    }

    private track(run: () => Promise<void>) {
        if (this.stopped) return Promise.resolve();
        const job = run().catch(() =>
            this.logger.warn('Workflow engine operation failed'),
        );
        this.pending.add(job);
        void job.finally(() => this.pending.delete(job));
        return job;
    }

    async pollGitHub() {
        const workflows = await this.activeWorkflows(issueOpened.id);
        for (const workflow of workflows) {
            if (this.stopped) return;
            try {
                await this.pollWorkflow(workflow);
            } catch (error) {
                this.logWorkflowError(workflow.id, error);
            }
        }
    }

    private async pollWorkflow(workflow: Workflow) {
        const { trigger } = validateGraph(workflow.graph);
        const repository = parseRepository(trigger.params.repository);
        if (!repository || !workflow.listenFrom) return;
        const listenFrom = workflow.listenFrom;
        const checkpoint =
            this.checkpoint(workflow) ?? workflow.listenFrom.toISOString();
        // GitHub may expose new issues after the poll that first covers their timestamp.
        const end = new Date();
        const since = new Date(
            Math.max(
                Date.parse(checkpoint) - githubPollOverlapMs,
                listenFrom.getTime() - 1000,
            ),
        ).toISOString();
        await this.connections.withToken(
            workflow.userId,
            trigger.connectionId,
            'github',
            async (token) => {
                const matches: ActionMatch[] = [];
                for (let page = 1; ; page++) {
                    if (this.stopped) return;
                    const issues = await this.github.listIssues(
                        token,
                        repository,
                        since,
                        page,
                    );
                    for (const issue of issues) {
                        const created = new Date(issue.created_at);
                        if (created < listenFrom || created > end) continue;
                        const match = issueOpened.match(
                            { repository: trigger.params.repository, issue },
                            trigger.params,
                        );
                        if (match) matches.push(match);
                    }
                    if (issues.length < 100) break;
                }
                await this.enqueue(workflow, matches, end.toISOString());
            },
        );
    }

    async receiveDiscord(event: DiscordMessageEvent) {
        const workflows = await this.activeWorkflows(messagePosted.id);
        for (const workflow of workflows) {
            if (this.stopped) return;
            if (
                !workflow.listenFrom ||
                Date.parse(event.message.timestamp) <
                    workflow.listenFrom.getTime()
            )
                continue;
            try {
                const { trigger } = validateGraph(workflow.graph);
                const match = messagePosted.match(event, trigger.params);
                if (!match) continue;
                await this.connections.target(
                    workflow.userId,
                    trigger.connectionId,
                    'discord',
                    trigger.componentId,
                    trigger.params,
                );
                await this.enqueue(workflow, [match]);
            } catch (error) {
                this.logWorkflowError(workflow.id, error);
            }
        }
    }

    private activeWorkflows(componentId: string) {
        return prisma.workflow.findMany({
            where: {
                lifecycleState: 'enabled',
                graph: {
                    path: ['trigger', 'componentId'],
                    equals: componentId,
                },
            },
        });
    }

    private checkpoint(workflow: Pick<Workflow, 'hookCursor'>) {
        const since = record(workflow.hookCursor)?.since;
        return typeof since === 'string' ? since : undefined;
    }

    private async enqueue(
        workflow: Workflow,
        matches: ActionMatch[],
        checkpoint?: string,
    ) {
        await prisma.$transaction(async (transaction) => {
            // Serialize run insertion with activation, pause, deletion and cursor changes.
            await transaction.$queryRaw`SELECT id FROM workflow WHERE id = ${workflow.id}::uuid FOR UPDATE`;
            const current = await transaction.workflow.findUnique({
                where: { id: workflow.id },
                select: {
                    graph: true,
                    lifecycleState: true,
                    hookGeneration: true,
                    hookCursor: true,
                },
            });
            if (
                current?.lifecycleState !== 'enabled' ||
                current.hookGeneration !== workflow.hookGeneration
            )
                return;
            if (
                checkpoint &&
                this.checkpoint(current) !== this.checkpoint(workflow)
            )
                return;

            if (matches.length) {
                await transaction.workflowRun.createMany({
                    data: matches.map(({ eventKey, outputs }) => ({
                        workflowId: workflow.id,
                        eventKey,
                        hookGeneration: current.hookGeneration,
                        graphSnapshot: current.graph as Prisma.InputJsonValue,
                        triggerOutputs: outputs,
                    })),
                    skipDuplicates: true,
                });
            }
            if (checkpoint)
                await transaction.workflow.update({
                    where: { id: workflow.id },
                    data: { hookCursor: { since: checkpoint } },
                });
        });
    }

    async processQueue() {
        await prisma.$executeRaw`
            UPDATE workflow_run
            SET status = 'failed', finished_at = now(), trigger_outputs = NULL,
                lease_expires_at = NULL, result = result || '{"error":{"code":"WORKER_INTERRUPTED"}}'::jsonb
            WHERE status = 'running' AND lease_expires_at <= now()
        `;
        const run = await prisma.$transaction(async (transaction) => {
            const [key] = await transaction.$queryRaw<
                { workflowId: string; eventKey: string }[]
            >`
                SELECT workflow_id AS "workflowId", event_key AS "eventKey"
                FROM workflow_run
                WHERE status = 'queued'
                ORDER BY created_at, workflow_id, event_key
                LIMIT 1
                FOR UPDATE SKIP LOCKED
            `;
            if (!key) return;
            return transaction.workflowRun.update({
                where: { workflowId_eventKey: key },
                data: {
                    status: 'running',
                    leaseExpiresAt: new Date(Date.now() + leaseMs),
                },
                include: { workflow: { select: { userId: true } } },
            });
        });
        if (run) await this.executeRun(run, run.workflow.userId);
    }

    private logWorkflowError(workflowId: string, error: unknown) {
        const code =
            error instanceof ComponentError
                ? error.code
                : 'WORKFLOW_EVENT_FAILED';
        this.logger.warn(`Workflow ${workflowId}: ${code}`);
    }

    private runFilter(run: WorkflowRun) {
        return {
            workflowId: run.workflowId,
            eventKey: run.eventKey,
            status: 'running',
            leaseExpiresAt: { gt: new Date() },
        };
    }

    private async renew(run: WorkflowRun) {
        const { count } = await prisma.workflowRun.updateMany({
            where: {
                ...this.runFilter(run),
                workflow: {
                    lifecycleState: 'enabled',
                    hookGeneration: run.hookGeneration,
                },
            },
            data: { leaseExpiresAt: new Date(Date.now() + leaseMs) },
        });
        if (!count)
            throw new ComponentError(
                'WORKFLOW_INACTIVE',
                'The workflow is no longer active',
            );
    }

    private async executeRun(run: WorkflowRun, userId: string) {
        const result: RunResult = { reactions: [], warnings: [] };
        let nodeId: string | undefined;
        try {
            await this.renew(run);
            const graph = validateGraph(run.graphSnapshot);
            const trigger = componentFor(graph.trigger.componentId);
            if (!trigger)
                throw new ComponentError('INVALID_WORKFLOW', 'Unknown trigger');
            await this.connections.target(
                userId,
                graph.trigger.connectionId,
                trigger.serviceId,
                graph.trigger.componentId,
                graph.trigger.params,
            );
            const outputs = new Map<string, Outputs>([
                [graph.trigger.id, (run.triggerOutputs ?? {}) as Outputs],
            ]);
            const resolve = (template: string, affectedNode?: string) =>
                template.replace(
                    outputReference,
                    (_match: string, id: string, field: string) => {
                        const value = outputs.get(id)?.[field];
                        if (value !== undefined && value !== null) return value;
                        const warning = {
                            ...(affectedNode && { nodeId: affectedNode }),
                            code: 'MISSING_OUTPUT',
                        };
                        if (
                            !result.warnings.some(
                                (entry) =>
                                    entry.nodeId === affectedNode &&
                                    entry.code === warning.code,
                            )
                        ) {
                            result.warnings.push(warning);
                        }
                        return '';
                    },
                );

            const react = async (node: typeof graph.trigger) => {
                await this.renew(run);
                nodeId = node.id;
                const params = Object.fromEntries(
                    Object.entries(node.params).map(([key, value]) => [
                        key,
                        resolve(value, node.id),
                    ]),
                );
                const entry = componentFor(node.componentId);
                if (!entry || entry.component.kind !== 'reaction')
                    throw new ComponentError(
                        'INVALID_WORKFLOW',
                        'Unknown reaction',
                    );
                const token = await this.connections.target(
                    userId,
                    node.connectionId,
                    entry.serviceId,
                    node.componentId,
                    params,
                );
                await this.renew(run);
                try {
                    const output =
                        entry.serviceId === 'github'
                            ? await entry.component.execute(params, {
                                  rest: this.github,
                                  accessToken: token,
                              })
                            : await entry.component.execute(params, {
                                  rest: this.discord,
                              });
                    outputs.set(node.id, output);
                } catch (error) {
                    await this.connections.recordRejectedToken(
                        userId,
                        node.connectionId,
                        entry.serviceId,
                        token,
                        error,
                    );
                    throw error;
                }
                result.reactions.push({ nodeId: node.id, status: 'succeeded' });
                await prisma.workflowRun.updateMany({
                    where: this.runFilter(run),
                    data: {
                        result: result as unknown as Prisma.InputJsonValue,
                    },
                });
                nodeId = undefined;
            };

            for (const step of graph.steps) {
                if (step.type === 'reaction') {
                    await react(step);
                } else {
                    const warningsBefore = result.warnings.length;
                    const value = resolve(step.predicate.input);
                    result.branch =
                        warningsBefore === result.warnings.length &&
                        value.includes(step.predicate.value);
                    for (const reaction of result.branch
                        ? step.whenTrue
                        : step.whenFalse)
                        await react(reaction);
                }
            }
        } catch (error) {
            const code =
                error instanceof ComponentError
                    ? error.code
                    : 'WORKFLOW_EXECUTION_FAILED';
            if (
                nodeId &&
                !result.reactions.some((reaction) => reaction.nodeId === nodeId)
            ) {
                result.reactions.push({
                    nodeId,
                    status: 'failed',
                    errorCode: code,
                });
            }
            result.error = { ...(nodeId && { nodeId }), code };
        }

        await prisma.workflowRun.updateMany({
            where: this.runFilter(run),
            data: {
                status: result.error ? 'failed' : 'succeeded',
                result: result as unknown as Prisma.InputJsonValue,
                finishedAt: new Date(),
                triggerOutputs: Prisma.DbNull,
                leaseExpiresAt: null,
            },
        });
    }
}
