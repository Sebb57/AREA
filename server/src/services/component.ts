export interface ParamDescriptor {
    key: string;
    name: string;
    description: string;
    type: 'string' | 'text';
    required: boolean;
    optionsKey?: string;
    dependsOn?: string;
}

export interface ComponentDefinition {
    id: string;
    name: string;
    description: string;
    params: readonly ParamDescriptor[];
    outputs: readonly string[];
    scopes: readonly string[];
}

export type Params = Readonly<Record<string, string>>;
export type Outputs = Record<string, string>;

export interface ActionMatch {
    eventKey: string;
    outputs: Outputs;
}

export interface ActionDefinition<Event> extends ComponentDefinition {
    kind: 'action';
    match(event: Event, params: Params): ActionMatch | undefined;
}

export interface ReactionDefinition<Context> extends ComponentDefinition {
    kind: 'reaction';
    execute(params: Params, context: Context): Promise<Outputs>;
}

export class ComponentError extends Error {
    constructor(
        readonly code: string,
        message: string,
    ) {
        super(message);
        this.name = 'ComponentError';
    }
}
