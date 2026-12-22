
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll
} from 'vitest';

import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

import app from '../../src/app.js';
import pool from '../../src/db.js';

import {
    TEST_PASSWORD,
    createTestEmail,
    registerUser,
    loginUser,
    deleteTestUsers
} from '../helpers/authHelper.js';

const emails = [];

function testEmail() {
    const email = createTestEmail();
    emails.push(email);
    return email;
}

const masterEmail = testEmail();
const playerEmail = testEmail();

let master;
let player;
let masterToken;
let playerToken;

afterAll(async () => {
    try {
        await deleteTestUsers(emails);
    } finally {
        await pool.end();
    }
});

describe('IT-01 — Регистрация пользователей', () => {

    it('IT-01-01: регистрация мастера', async () => {
        const email = testEmail();
        const response = await registerUser('master', email);

        expect(response.status).toBe(201);
        expect(response.body).toMatchObject({
            email,
            role: 'master'
        });
        expect(response.body.id).toBeDefined();

        const result = await pool.query(
            'SELECT id, email, role FROM users WHERE email = $1',
            [email]
        );

        expect(result.rows).toHaveLength(1);
        expect(result.rows[0]).toMatchObject(response.body);
    });

    it('IT-01-02: регистрация игрока', async () => {
        const email = testEmail();
        const response = await registerUser('player', email);

        expect(response.status).toBe(201);
        expect(response.body).toMatchObject({
            email,
            role: 'player'
        });

        const result = await pool.query(
            'SELECT id, email, role FROM users WHERE email = $1',
            [email]
        );

        expect(result.rows).toHaveLength(1);
        expect(result.rows[0]).toMatchObject(response.body);
    });

    it('IT-01-03: повторная регистрация email', async () => {
        const email = testEmail();

        const first = await registerUser('master', email);
        expect(first.status).toBe(201);

        const second = await registerUser('player', email);
        expect(second.status).toBe(409);

        const result = await pool.query(
            'SELECT id, role FROM users WHERE email = $1',
            [email]
        );

        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].role).toBe('master');
    });

    it('IT-01-04: недопустимая роль', async () => {
        const email = testEmail();
        const response = await registerUser('admin', email);

        expect(response.status).toBe(400);

        const result = await pool.query(
            'SELECT id FROM users WHERE email = $1',
            [email]
        );

        expect(result.rows).toHaveLength(0);
    });

    it('IT-01-05: отсутствие роли', async () => {
        const email = testEmail();

        const response = await request(app)
            .post('/api/auth/register')
            .send({
                email,
                password: TEST_PASSWORD
            });

        expect(response.status).toBe(400);

        const result = await pool.query(
            'SELECT id FROM users WHERE email = $1',
            [email]
        );

        expect(result.rows).toHaveLength(0);
    });

    it('IT-01-06: пароль хранится в виде хеша', async () => {
        const email = testEmail();
        const response = await registerUser('player', email);

        expect(response.status).toBe(201);

        const result = await pool.query(
            'SELECT password_hash FROM users WHERE email = $1',
            [email]
        );

        const hash = result.rows[0].password_hash;

        expect(hash).not.toBe(TEST_PASSWORD);
        expect(await bcrypt.compare(TEST_PASSWORD, hash))
            .toBe(true);
        expect(bcrypt.getRounds(hash)).toBe(10);
    });

    it('IT-01-07: пароль отсутствует в ответе', async () => {
        const response = await registerUser(
            'player',
            testEmail()
        );

        expect(response.status).toBe(201);
        expect(response.body).not.toHaveProperty('password');
        expect(response.body).not.toHaveProperty('password_hash');
        expect(JSON.stringify(response.body))
            .not.toContain(TEST_PASSWORD);
    });
});

describe('IT-02 — Авторизация пользователей', () => {

    beforeAll(async () => {
        const masterRegistration = await registerUser(
            'master',
            masterEmail
        );

        const playerRegistration = await registerUser(
            'player',
            playerEmail
        );

        expect(masterRegistration.status).toBe(201);
        expect(playerRegistration.status).toBe(201);

        master = masterRegistration.body;
        player = playerRegistration.body;

        const masterLogin = await loginUser(masterEmail);
        const playerLogin = await loginUser(playerEmail);

        expect(masterLogin.status).toBe(200);
        expect(playerLogin.status).toBe(200);

        masterToken = masterLogin.body.token;
        playerToken = playerLogin.body.token;
    });

    it('IT-02-01: вход мастера', async () => {
        const response = await loginUser(masterEmail);

        expect(response.status).toBe(200);
        expect(response.body.token).toEqual(expect.any(String));
        expect(response.body.user).toMatchObject(master);
    });

    it('IT-02-02: вход игрока', async () => {
        const response = await loginUser(playerEmail);

        expect(response.status).toBe(200);
        expect(response.body.token).toEqual(expect.any(String));
        expect(response.body.user).toMatchObject(player);
    });

    it('IT-02-03: неверный пароль', async () => {
        const response = await loginUser(
            masterEmail,
            'WrongPassword!'
        );

        expect(response.status).toBe(401);
        expect(response.body).not.toHaveProperty('token');
    });

    it('IT-02-04: несуществующий пользователь', async () => {
        const response = await loginUser(createTestEmail());

        expect(response.status).toBe(401);
        expect(response.body).not.toHaveProperty('token');
    });

    it('IT-02-05: корректное содержимое JWT', () => {
        const masterPayload = jwt.verify(
            masterToken,
            process.env.JWT_SECRET
        );

        const playerPayload = jwt.verify(
            playerToken,
            process.env.JWT_SECRET
        );

        expect(masterPayload).toMatchObject({
            id: master.id,
            role: 'master'
        });

        expect(playerPayload).toMatchObject({
            id: player.id,
            role: 'player'
        });
    });

    it('IT-02-06: срок действия JWT составляет 7 суток', () => {
        const payload = jwt.verify(
            masterToken,
            process.env.JWT_SECRET
        );

        expect(payload.exp - payload.iat)
            .toBe(7 * 24 * 60 * 60);
    });

    it('IT-02-07: получение данных мастера', async () => {
        const response = await request(app)
            .get('/api/auth/me')
            .set('Authorization', `Bearer ${masterToken}`);

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject(master);
        expect(response.body.created_at).toBeDefined();
    });

    it('IT-02-08: получение данных игрока', async () => {
        const response = await request(app)
            .get('/api/auth/me')
            .set('Authorization', `Bearer ${playerToken}`);

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject(player);
        expect(response.body.created_at).toBeDefined();
    });

    it('IT-02-09: запрос без токена', async () => {
        const response = await request(app)
            .get('/api/auth/me');

        expect(response.status).toBe(401);
    });

    it('IT-02-10: недействительный токен', async () => {
        const response = await request(app)
            .get('/api/auth/me')
            .set('Authorization', 'Bearer invalid-token');

        expect(response.status).toBe(401);
    });

    it('IT-02-11: просроченный токен', async () => {
        const token = jwt.sign(
            { id: master.id, role: 'master' },
            process.env.JWT_SECRET,
            { expiresIn: -60 }
        );

        const response = await request(app)
            .get('/api/auth/me')
            .set('Authorization', `Bearer ${token}`);

        expect(response.status).toBe(401);
    });

    it('IT-02-12: пользователь из токена удалён', async () => {
        const email = testEmail();
        const registration = await registerUser('player', email);

        expect(registration.status).toBe(201);

        const login = await loginUser(email);
        expect(login.status).toBe(200);

        await deleteTestUsers([email]);

        const response = await request(app)
            .get('/api/auth/me')
            .set('Authorization', `Bearer ${login.body.token}`);

        expect(response.status).toBe(404);
    });

    it('IT-02-13: пароль отсутствует в ответе при входе', async () => {
        const response = await loginUser(masterEmail);

        expect(response.status).toBe(200);
        expect(response.body).not.toHaveProperty('password');
        expect(response.body).not.toHaveProperty('password_hash');
        expect(response.body.user).not.toHaveProperty('password');
        expect(response.body.user).not.toHaveProperty('password_hash');
        expect(JSON.stringify(response.body))
            .not.toContain(TEST_PASSWORD);
    });

    it('IT-02-14: пароль отсутствует в данных пользователя', async () => {
        const response = await request(app)
            .get('/api/auth/me')
            .set('Authorization', `Bearer ${masterToken}`);

        expect(response.status).toBe(200);
        expect(response.body).not.toHaveProperty('password');
        expect(response.body).not.toHaveProperty('password_hash');
    });
});


describe('IT-01 — Дополнительная проверка входных данных', () => {

    it('IT-01-08: регистрация с некорректным email', async () => {
        const response = await registerUser(
            'master',
            'invalid-email'
        );

        expect(response.status).toBe(400);
    });

    it('IT-01-09: регистрация без email', async () => {
        const response = await request(app)
            .post('/api/auth/register')
            .send({
                password: TEST_PASSWORD,
                role: 'master'
            });

        expect(response.status).toBe(400);
    });

    it('IT-01-10: регистрация с пустым email', async () => {
        const response = await registerUser('master', '');

        expect(response.status).toBe(400);
    });

    it('IT-01-11: регистрация без пароля', async () => {
        const response = await request(app)
            .post('/api/auth/register')
            .send({
                email: testEmail(),
                role: 'master'
            });

        expect(response.status).toBe(400);
    });

    it('IT-01-12: регистрация с пустым паролем', async () => {
        const response = await registerUser(
            'master',
            testEmail(),
            ''
        );

        expect(response.status).toBe(400);
    });

    it('IT-01-13: регистрация с паролем числового типа', async () => {
        const response = await registerUser(
            'master',
            testEmail(),
            12345678
        );

        expect(response.status).toBe(400);
    });
});

describe('IT-02 — Дополнительная проверка входных данных', () => {

    it('IT-02-15: вход без email', async () => {
        const response = await request(app)
            .post('/api/auth/login')
            .send({
                password: TEST_PASSWORD
            });

        expect(response.status).toBe(400);
    });

    it('IT-02-16: вход без пароля', async () => {
        const response = await request(app)
            .post('/api/auth/login')
            .send({
                email: masterEmail
            });

        expect(response.status).toBe(400);
    });

    it('IT-02-17: вход с пустым паролем', async () => {
        const response = await loginUser(masterEmail, '');

        expect(response.status).toBe(400);
    });

    it('IT-02-18: вход с паролем числового типа', async () => {
        const response = await loginUser(
            masterEmail,
            12345678
        );

        expect(response.status).toBe(400);
    });

    it('IT-02-19: вход с пустым email', async () => {
        const response = await loginUser('');

        expect(response.status).toBe(400);
    });
});


describe('IT-01 — Граничные условия валидации', () => {


    it('IT-01-14: email длиной 100 символов', async () => {
        const base = createTestEmail();

        const email = base.replace(
            '@',
            'a'.repeat(100 - base.length) + '@'
        );

        emails.push(email);

        expect(email.length).toBe(100);

        const response = await registerUser('master', email);

        expect(response.status).toBe(201);
    });


    it('IT-01-15: email длиной 101 символ', async () => {
        const email = createTestEmail().padStart(101, 'a');

        const response = await registerUser('master', email);

        expect(response.status).toBe(400);
    });

    it('IT-01-16: email числового типа', async () => {
        const response = await registerUser('master', 12345);

        expect(response.status).toBe(400);
    });

    it('IT-01-17: email содержит пробел', async () => {
        const response = await registerUser(
            'master',
            'invalid email@example.test'
        );

        expect(response.status).toBe(400);
    });

    it('IT-01-18: пароль состоит из пробелов', async () => {
        const response = await registerUser(
            'master',
            testEmail(),
            '     '
        );

        expect(response.status).toBe(400);
    });

    it('IT-01-19: пароль длиной 72 байта', async () => {
        const email = testEmail();
        const password = 'a'.repeat(72);

        const response = await registerUser(
            'master',
            email,
            password
        );

        expect(response.status).toBe(201);

        const login = await loginUser(email, password);
        expect(login.status).toBe(200);
    });

    it('IT-01-20: пароль длиной 73 байта', async () => {
        const response = await registerUser(
            'master',
            testEmail(),
            'a'.repeat(73)
        );

        expect(response.status).toBe(400);
    });

    it('IT-01-21: многобайтовый пароль длиной 72 байта', async () => {
        const email = testEmail();
        const password = 'я'.repeat(36);

        expect(Buffer.byteLength(password, 'utf8')).toBe(72);

        const response = await registerUser(
            'player',
            email,
            password
        );

        expect(response.status).toBe(201);

        const login = await loginUser(email, password);
        expect(login.status).toBe(200);
    });

    it('IT-01-22: многобайтовый пароль длиннее 72 байт', async () => {
        const password = 'я'.repeat(37);

        expect(Buffer.byteLength(password, 'utf8')).toBe(74);

        const response = await registerUser(
            'player',
            testEmail(),
            password
        );

        expect(response.status).toBe(400);
    });
});
