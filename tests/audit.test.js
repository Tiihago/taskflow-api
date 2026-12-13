const { spawnSync } = require('node:child_process');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const { createPostgresPool } = require('../src/db');
const { createTasksService } = require('../src/modules/tasks/tasks.service');
const { createTestApp, registerAndLogin } = require('./helpers');

const user = { name: 'Ana', email: 'ana@example.com', password: 'senhaSegura123' };

describe('Inicialização e banco', () => {
  test('em produção, não inicia sem DATABASE_URL', () => {
    const result = spawnSync(process.execPath, ['src/server.js'], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: 'x', DATABASE_URL: '', PORT: '0' },
      encoding: 'utf8',
      timeout: 4000,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('DATABASE_URL');
  });

  test('conexão ociosa que cai não derruba a API', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const pool = createPostgresPool('postgres://localhost/teste');
    expect(() => pool.emit('error', new Error('conexão caiu'))).not.toThrow();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
    await pool.end();
  });
});

describe('Proteção do login', () => {
  test('compara a senha mesmo quando o e-mail não existe', async () => {
    const app = await createTestApp();
    const compare = jest.spyOn(bcrypt, 'compare');
    await request(app).post('/auth/login').send({ email: 'nao@existe.com', password: 'x' }).expect(401);
    expect(compare).toHaveBeenCalledTimes(1);
    compare.mockRestore();
  });

  test('bloqueia após 10 tentativas erradas', async () => {
    const app = await createTestApp();
    const tentar = () =>
      request(app).post('/auth/login').send({ email: 'nao@existe.com', password: 'x' });
    for (let i = 0; i < 10; i++) await tentar().expect(401);
    const res = await tentar().expect(429);
    expect(res.body.error).toMatch(/Muitas tentativas/);
  });
});

describe('Erros do cliente não viram erro 500', () => {
  test('dois cadastros simultâneos com o mesmo e-mail: um 201 e um 409', async () => {
    const app = await createTestApp();
    const cadastrar = () => request(app).post('/auth/register').send(user);
    const res = await Promise.all([cadastrar(), cadastrar()]);
    expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  // O banco em memória não informa o código 23503, então o erro do PostgreSQL é simulado.
  test('token de usuário que não existe mais: 401', async () => {
    const create = () => Promise.reject(Object.assign(new Error('fk'), { code: '23503' }));
    await expect(createTasksService({ create }).create(1, { title: 'x' })).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  test('corpo grande demais: 413, URL inválida: 400, ID acima do limite: 400', async () => {
    const app = await createTestApp();
    const { token } = await registerAndLogin(app);
    const get = (url) => request(app).get(url).set('Authorization', `Bearer ${token}`);

    await request(app).post('/auth/login').send({ password: 'x'.repeat(200000) }).expect(413);
    await get('/tasks/%E0%A4%A').expect(400);
    await get('/tasks/2147483648').expect(400);
  });
});
