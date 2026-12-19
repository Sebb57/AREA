import {
    ConflictException,
    HttpStatus,
    NotFoundException,
    RequestMethod,
    UnprocessableEntityException,
} from '@nestjs/common';
import {
    HTTP_CODE_METADATA,
    METHOD_METADATA,
    PATH_METADATA,
} from '@nestjs/common/constants';
import { Test, type TestingModule } from '@nestjs/testing';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { RunsController } from '../src/runs/runs.controller.js';
import { RunsService } from '../src/runs/runs.service.js';
import { WorkflowsController } from '../src/workflows/workflows.controller.js';
import { WorkflowsService } from '../src/workflows/workflows.service.js';

vi.mock('../src/auth/auth.js', () => ({ prisma: {} }));

describe('Workflow routes', () => {
    const session = { user: { id: 'owner' } } as UserSession;
    const workflowId = '00000000-0000-4000-8000-000000000001';
    const definition = {
        name: 'Label new issues',
        graph: {
            trigger: {
                id: 'issue',
                componentId: 'github.issue_opened',
                connectionId: 'conn_github',
                params: { repository: 'team/app' },
            },
            steps: [
                {
                    id: 'label',
                    type: 'reaction',
                    componentId: 'github.add_label',
                    connectionId: 'conn_github',
                    params: {
                        repository: 'team/app',
                        number: '{{ issue.number }}',
                        label: 'triage',
                    },
                },
            ],
        },
    };
    const savedWorkflow = { id: workflowId, ...definition, enabled: false };
    const workflows = {
        findAll: vi.fn(),
        create: vi.fn(),
        findOne: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
    };
    const runs = { list: vi.fn() };
    let module: TestingModule;
    let workflowController: WorkflowsController;
    let runsController: RunsController;

    beforeEach(async () => {
        vi.resetAllMocks();
        module = await Test.createTestingModule({
            controllers: [WorkflowsController, RunsController],
            providers: [
                { provide: WorkflowsService, useValue: workflows },
                { provide: RunsService, useValue: runs },
            ],
        }).compile();
        workflowController = module.get(WorkflowsController);
        runsController = module.get(RunsController);
    });

    afterEach(async () => {
        await module.close();
    });

    it.each([
        ['GET /workflows', WorkflowsController, 'list', RequestMethod.GET],
        ['POST /workflows', WorkflowsController, 'create', RequestMethod.POST],
        [
            'GET /workflows/:workflowId',
            WorkflowsController,
            'detail',
            RequestMethod.GET,
        ],
        [
            'PATCH /workflows/:workflowId',
            WorkflowsController,
            'update',
            RequestMethod.PATCH,
        ],
        [
            'DELETE /workflows/:workflowId',
            WorkflowsController,
            'remove',
            RequestMethod.DELETE,
        ],
        [
            'GET /workflows/:workflowId/runs',
            RunsController,
            'list',
            RequestMethod.GET,
        ],
    ] as const)(
        'maps %s to the expected handler',
        (route, controller, handler, method) => {
            const handlerMethod = Object.getOwnPropertyDescriptor(
                controller.prototype,
                handler,
            )?.value;
            const controllerPath = Reflect.getMetadata(
                PATH_METADATA,
                controller,
            );
            const handlerPath = Reflect.getMetadata(
                PATH_METADATA,
                handlerMethod,
            );
            const fullPath = [controllerPath, handlerPath]
                .filter((segment) => segment && segment !== '/')
                .join('/');

            expect(Reflect.getMetadata(METHOD_METADATA, handlerMethod)).toBe(
                method,
            );
            expect(route).toBe(`${RequestMethod[method]} /${fullPath}`);
        },
    );

    it('lists workflows for the signed-in user', async () => {
        workflows.findAll.mockResolvedValue([savedWorkflow]);
        await expect(workflowController.list(session)).resolves.toEqual([
            savedWorkflow,
        ]);
        expect(workflows.findAll).toHaveBeenCalledWith(session.user.id);
    });

    it('passes the submitted definition to the workflow service', async () => {
        workflows.create.mockResolvedValue(savedWorkflow);
        await expect(
            workflowController.create(session, definition),
        ).resolves.toEqual(savedWorkflow);
        expect(workflows.create).toHaveBeenCalledWith(
            session.user.id,
            definition,
        );
    });

    it('reads a workflow using the signed-in user and the route ID', async () => {
        workflows.findOne.mockResolvedValue(savedWorkflow);
        await expect(
            workflowController.detail(session, workflowId),
        ).resolves.toEqual(savedWorkflow);
        expect(workflows.findOne).toHaveBeenCalledWith(
            session.user.id,
            workflowId,
        );
    });

    it('passes workflow changes to the service', async () => {
        const changes = { enabled: false };
        workflows.update.mockResolvedValue(savedWorkflow);
        await expect(
            workflowController.update(session, workflowId, changes),
        ).resolves.toEqual(savedWorkflow);
        expect(workflows.update).toHaveBeenCalledWith(
            session.user.id,
            workflowId,
            changes,
        );
    });

    it('removes a workflow and declares a 204 response', async () => {
        workflows.remove.mockResolvedValue(undefined);
        await expect(
            workflowController.remove(session, workflowId),
        ).resolves.toBeUndefined();
        expect(workflows.remove).toHaveBeenCalledWith(
            session.user.id,
            workflowId,
        );
        const handler = Object.getOwnPropertyDescriptor(
            WorkflowsController.prototype,
            'remove',
        )?.value;
        expect(Reflect.getMetadata(HTTP_CODE_METADATA, handler)).toBe(
            HttpStatus.NO_CONTENT,
        );
    });

    it('returns an empty history for a workflow with no runs', async () => {
        runs.list.mockResolvedValue([]);
        await expect(runsController.list(session, workflowId)).resolves.toEqual(
            [],
        );
        expect(runs.list).toHaveBeenCalledWith(session.user.id, workflowId);
    });

    it('preserves the error for an invalid definition', async () => {
        const error = new UnprocessableEntityException({
            code: 'INVALID_WORKFLOW',
        });
        workflows.create.mockRejectedValue(error);
        await expect(
            workflowController.create(session, { ...definition, graph: {} }),
        ).rejects.toBe(error);
    });

    it('preserves the error when a workflow cannot be activated', async () => {
        const error = new ConflictException({ code: 'WORKFLOW_BLOCKED' });
        workflows.update.mockRejectedValue(error);
        await expect(
            workflowController.update(session, workflowId, { enabled: true }),
        ).rejects.toBe(error);
    });

    it('preserves the error when the history is unavailable to the user', async () => {
        const error = new NotFoundException();
        runs.list.mockRejectedValue(error);
        await expect(runsController.list(session, workflowId)).rejects.toBe(
            error,
        );
    });
});
