
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import app from '../../src/app.js';
import pool from '../../src/db.js';

export const TEST_PASSWORD = 'TestPassword123!';

export function createTestEmail() {
    return `test-${randomUUID()}@example.test`;
}

export async function registerUser(
    role,
    email = createTestEmail(),
    password = TEST_PASSWORD
) {
    return request(app)
        .post('/api/auth/register')
        .send({ email, password, role });
}

export async function loginUser(
    email,
    password = TEST_PASSWORD
) {
    return request(app)
        .post('/api/auth/login')
        .send({ email, password });
}

export async function createTestUser(role) {
    const email = createTestEmail();

    const registration = await registerUser(role, email);

    if (registration.status !== 201) {
        throw new Error(
            `Registration failed: ${JSON.stringify(registration.body)}`
        );
    }

    const login = await loginUser(email);

    if (login.status !== 200) {
        throw new Error(
            `Login failed: ${JSON.stringify(login.body)}`
        );
    }

    return {
        ...registration.body,
        token: login.body.token,
        password: TEST_PASSWORD
    };
}

export async function deleteTestUsers(emails) {
    if (!emails.length) return;

    const result = await pool.query(
        'SELECT current_database() AS database'
    );

    if (result.rows[0].database !== 'ttrpg_test') {
        throw new Error('Unsafe database cleanup');
    }

    if (emails.some(email =>
        !email.startsWith('test-') ||
        !email.endsWith('@example.test')
    )) {
        throw new Error('Unsafe email cleanup');
    }

    await pool.query(
        'DELETE FROM users WHERE email = ANY($1::text[])',
        [emails]
    );
}
