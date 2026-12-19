import { UnprocessableEntityException } from '@nestjs/common';

const components = {
    'github.issue_opened': {
        kind: 'trigger',
        required: ['repository'],
        optional: ['label'],
        outputs: ['number', 'title', 'body', 'url', 'author', 'labels'],
    },
    'discord.message_posted': {
        kind: 'trigger',
        required: ['guild_id', 'channel_id'],
        optional: ['contains'],
        outputs: [
            'message_id',
            'content',
            'author_name',
            'author_id',
            'channel_name',
            'url',
            'posted_at',
        ],
    },
    'github.add_label': {
        kind: 'reaction',
        required: ['repository', 'number', 'label'],
        optional: [],
        outputs: ['labels'],
    },
    'discord.send_message': {
        kind: 'reaction',
        required: ['guild_id', 'channel_id', 'content'],
        optional: [],
        outputs: ['message_id', 'url'],
    },
} satisfies Record<
    string,
    {
        kind: string;
        required: string[];
        optional: string[];
        outputs: string[];
    }
>;

export function record(value: unknown): Record<string, unknown> | undefined {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : undefined;
}

export function invalid(path: string, message: string): never {
    throw new UnprocessableEntityException({
        code: 'INVALID_WORKFLOW',
        path,
        message,
    });
}

export function graphNodes(value: unknown) {
    const graph = record(value);
    const nodes: unknown[] = [graph?.trigger];
    if (Array.isArray(graph?.steps)) {
        for (const step of graph.steps as unknown[]) {
            const node = record(step);
            if (node?.type === 'condition') {
                if (Array.isArray(node.whenTrue)) nodes.push(...node.whenTrue);
                if (Array.isArray(node.whenFalse))
                    nodes.push(...node.whenFalse);
            } else {
                nodes.push(step);
            }
        }
    }
    return nodes.map(record).filter((node) => node !== undefined);
}

type Component = (typeof components)[keyof typeof components];
type AvailableOutputs = Map<string, readonly string[]>;

const outputReference = /{{\s*([\w-]+)\.([\w-]+)\s*}}/g;
const singleOutputReference = /^{{\s*[\w-]+\.[\w-]+\s*}}$/;

function validateReferences(
    value: string,
    path: string,
    available: AvailableOutputs,
) {
    for (const [, nodeId, output] of value.matchAll(outputReference)) {
        if (!available.get(nodeId)?.includes(output)) {
            invalid(path, 'Unknown output on this execution path');
        }
    }
    if (/[{}]{2}/.test(value.replace(outputReference, ''))) {
        invalid(path, 'Invalid output reference');
    }
}

function validateParameters(
    value: unknown,
    component: Component,
    path: string,
    available: AvailableOutputs,
) {
    const params = record(value);
    if (!params) invalid(path, 'Expected a parameters object');
    const required: readonly string[] = component.required;
    const allowed = [...required, ...component.optional];
    for (const key of required) {
        if (params[key] === undefined || params[key] === '') {
            invalid(`${path}.${key}`, 'Required parameter');
        }
    }

    const settings: Record<string, string | number> = {};
    for (const [key, parameter] of Object.entries(params)) {
        const field = `${path}.${key}`;
        if (!allowed.includes(key))
            invalid(field, 'Invalid component parameter');
        if (typeof parameter !== 'string') {
            const validIssueNumber =
                key === 'number' &&
                typeof parameter === 'number' &&
                Number.isSafeInteger(parameter) &&
                parameter > 0;
            if (!validIssueNumber)
                invalid(field, 'Invalid component parameter');
            settings[key] = parameter;
            continue;
        }

        if (required.includes(key) && !parameter.trim()) {
            invalid(field, 'Required parameter');
        }
        if (
            ['repository', 'guild_id', 'channel_id'].includes(key) &&
            /[{}]/.test(parameter)
        ) {
            invalid(field, 'Expected a concrete provider target');
        }
        if (
            key === 'number' &&
            !/^[1-9]\d*$/.test(parameter) &&
            !singleOutputReference.test(parameter)
        ) {
            invalid(field, 'Expected an issue number');
        }
        if (component.kind === 'reaction') {
            validateReferences(parameter, field, available);
        } else if (parameter.includes('{{')) {
            invalid(field, 'A trigger cannot reference outputs');
        }
        settings[key] = parameter;
    }
    return settings;
}

export function validateGraph(value: unknown) {
    const graph = record(value);
    if (
        !graph ||
        !Array.isArray(graph.steps) ||
        (graph.version !== undefined && graph.version !== 1)
    ) {
        invalid('graph', 'Expected a trigger and an array of steps');
    }
    const stepValues: unknown[] = graph.steps;
    const nodeIds = new Set<string>();

    function validateNode(
        value: unknown,
        kind: 'trigger' | 'reaction',
        path: string,
        available: AvailableOutputs,
    ) {
        const input = record(value);
        if (
            !input ||
            typeof input.id !== 'string' ||
            !/^[\w-]+$/.test(input.id) ||
            nodeIds.has(input.id)
        ) {
            invalid(`${path}.id`, 'Expected a unique node ID');
        }
        if (kind === 'reaction' && input.type !== 'reaction')
            invalid(`${path}.type`, 'Expected a reaction');
        if (
            typeof input.componentId !== 'string' ||
            !Object.hasOwn(components, input.componentId)
        ) {
            invalid(`${path}.componentId`, 'Unknown component');
        }
        const component =
            components[input.componentId as keyof typeof components];
        if (component.kind !== kind)
            invalid(`${path}.componentId`, 'Component cannot run at this step');
        if (
            typeof input.connectionId !== 'string' ||
            !input.connectionId.trim()
        ) {
            invalid(`${path}.connectionId`, 'Connection ID is required');
        }
        const params = validateParameters(
            input.params,
            component,
            `${path}.params`,
            available,
        );
        nodeIds.add(input.id);
        available.set(input.id, component.outputs);
        return {
            id: input.id,
            componentId: input.componentId,
            connectionId: input.connectionId,
            params,
        };
    }

    const available = new Map<string, readonly string[]>();
    const trigger = validateNode(
        graph.trigger,
        'trigger',
        'graph.trigger',
        available,
    );
    const steps = stepValues.map((step, index) => {
        const path = `graph.steps[${index}]`;
        const condition = record(step);
        if (condition?.type !== 'condition')
            return {
                type: 'reaction' as const,
                ...validateNode(step, 'reaction', path, available),
            };
        if (index !== stepValues.length - 1)
            invalid(path, 'The condition must be the final step');
        const predicate = record(condition.predicate);
        if (
            !predicate ||
            predicate.operator !== 'contains' ||
            typeof predicate.input !== 'string' ||
            !singleOutputReference.test(predicate.input) ||
            typeof predicate.value !== 'string'
        ) {
            invalid(
                `${path}.predicate`,
                'Expected a contains predicate with an output reference and a string',
            );
        }
        validateReferences(
            predicate.input,
            `${path}.predicate.input`,
            available,
        );
        const validateBranch = (value: unknown, key: string) => {
            if (!Array.isArray(value))
                invalid(`${path}.${key}`, 'Expected a reaction list');
            const earlier = new Map(available);
            return value.map((reaction: unknown, index) => ({
                type: 'reaction',
                ...validateNode(
                    reaction,
                    'reaction',
                    `${path}.${key}[${index}]`,
                    earlier,
                ),
            }));
        };
        return {
            type: 'condition' as const,
            predicate: {
                operator: 'contains',
                input: predicate.input,
                value: predicate.value,
            },
            whenTrue: validateBranch(condition.whenTrue, 'whenTrue'),
            whenFalse: validateBranch(condition.whenFalse, 'whenFalse'),
        };
    });
    const hasReaction = steps.some(
        (step) =>
            step.type === 'reaction' ||
            step.whenTrue.length ||
            step.whenFalse.length,
    );
    if (!hasReaction)
        invalid('graph.steps', 'At least one reaction is required');
    return { version: 1, trigger, steps };
}
