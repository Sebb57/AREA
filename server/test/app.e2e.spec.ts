import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';

describe('AppController (e2e)', () => {
    let app: INestApplication<App>;

    beforeAll(async () => {
        vi.stubEnv(
            'DATABASE_URL',
            'postgresql://test:test@localhost:5432/area_test',
        );
        vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000');
        vi.stubEnv(
            'BETTER_AUTH_SECRET',
            'test-only-f61b4f59eddd40b6afc3137e32',
        );
        vi.stubEnv('SMTP_URL', 'smtp://localhost:1025');
        vi.stubEnv('SMTP_FROM', 'no-reply@example.test');
        vi.stubEnv('GOOGLE_CLIENT_ID', '');
        vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
        vi.stubEnv('DISCORD_BOT_TOKEN', '');
        const { AppModule } = await import('../src/app.module.js');

        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = moduleFixture.createNestApplication({ bodyParser: false });
        await app.init();
    });

    it('/ (GET)', () => {
        return request(app.getHttpServer())
            .get('/')
            .expect(200)
            .expect('Hello World!');
    });

    it('mounts the public Better Auth session endpoint', async () => {
        const client = request(app.getHttpServer());
        await client.get('/api/auth/get-session').expect(200).expect('null');
        await client.post('/api/auth/admin/ban-user').expect(404);
    });

    afterAll(async () => {
        try {
            await app?.close();
        } finally {
            vi.unstubAllEnvs();
        }
    });
});
