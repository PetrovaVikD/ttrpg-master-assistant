
import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach
} from 'vitest';

import jwt from 'jsonwebtoken';

import {
    authMiddleware,
    masterOnly,
    playerOnly
} from '../../src/middleware/auth.js';

const TEST_SECRET = 'test-secret-key';

// Создание имитации объектов HTTP-запроса и ответа
function createMocks(authorization) {
    const req = {
        headers: {}
    };

    if (authorization !== undefined) {
        req.headers.authorization = authorization;
    }

    const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn()
    };

    const next = vi.fn();

    return { req, res, next };
}

beforeEach(() => {
    vi.stubEnv('JWT_SECRET', TEST_SECRET);
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('UT-01. Проверка JWT', () => {

    it('UT-01-01. Корректный токен', () => {
        const token = jwt.sign(
            { id: '1', role: 'master' },
            TEST_SECRET,
            { expiresIn: '1h' }
        );

        const { req, res, next } =
            createMocks(`Bearer ${token}`);

        authMiddleware(req, res, next);

        expect(req.user).toEqual({
            id: 1,
            role: 'master'
        });

        expect(next).toHaveBeenCalledTimes(1);
        expect(res.status).not.toHaveBeenCalled();
    });

    it('UT-01-02. Отсутствие заголовка Authorization', () => {
        const { req, res, next } = createMocks();

        authMiddleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({
            error: 'No token provided'
        });

        expect(next).not.toHaveBeenCalled();
    });

    it('UT-01-03. Некорректная схема авторизации', () => {
        const { req, res, next } =
            createMocks('Basic token');

        authMiddleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it('UT-01-04. Пустой токен', () => {
        const { req, res, next } =
            createMocks('Bearer ');

        authMiddleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it('UT-01-05. Некорректный токен', () => {
        const { req, res, next } =
            createMocks('Bearer invalid-token');

        authMiddleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({
            error: 'Invalid or expired token'
        });

        expect(next).not.toHaveBeenCalled();
    });

    it('UT-01-06. Истёкший срок действия токена', () => {
        const token = jwt.sign(
            { id: 1, role: 'player' },
            TEST_SECRET,
            { expiresIn: -1 }
        );

        const { req, res, next } =
            createMocks(`Bearer ${token}`);

        authMiddleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it('UT-01-07. Токен подписан другим ключом', () => {
        const token = jwt.sign(
            { id: 1, role: 'master' },
            'incorrect-secret'
        );

        const { req, res, next } =
            createMocks(`Bearer ${token}`);

        authMiddleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });
});

describe('UT-02. Проверка роли мастера', () => {

    it('UT-02-01. Доступ мастера', () => {
        const { req, res, next } = createMocks();

        req.user = { id: 1, role: 'master' };

        masterOnly(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(res.status).not.toHaveBeenCalled();
    });

    it('UT-02-02. Попытка доступа игрока', () => {
        const { req, res, next } = createMocks();

        req.user = { id: 2, role: 'player' };

        masterOnly(req, res, next);

        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith({
            error: 'Access denied: masters only'
        });

        expect(next).not.toHaveBeenCalled();
    });

    it('UT-02-03. Неизвестная роль', () => {
        const { req, res, next } = createMocks();

        req.user = { id: 3, role: 'unknown' };

        masterOnly(req, res, next);

        expect(res.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });
});

describe('UT-03. Проверка роли игрока', () => {

    it('UT-03-01. Доступ игрока', () => {
        const { req, res, next } = createMocks();

        req.user = { id: 2, role: 'player' };

        playerOnly(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(res.status).not.toHaveBeenCalled();
    });

    it('UT-03-02. Попытка доступа мастера', () => {
        const { req, res, next } = createMocks();

        req.user = { id: 1, role: 'master' };

        playerOnly(req, res, next);

        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith({
            error: 'Access denied: players only'
        });

        expect(next).not.toHaveBeenCalled();
    });

    it('UT-03-03. Неизвестная роль', () => {
        const { req, res, next } = createMocks();

        req.user = { id: 3, role: 'unknown' };

        playerOnly(req, res, next);

        expect(res.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });
});


describe('UT-01. Проверка содержимого JWT', () => {

    it('UT-01-08. Корректный токен игрока', () => {
        const token = jwt.sign(
            { id: 2, role: 'player' },
            TEST_SECRET,
            { expiresIn: '1h' }
        );

        const { req, res, next } =
            createMocks(`Bearer ${token}`);

        authMiddleware(req, res, next);

        expect(req.user).toEqual({
            id: 2,
            role: 'player'
        });

        expect(next).toHaveBeenCalledTimes(1);
        expect(res.status).not.toHaveBeenCalled();
    });

    it.each([
        [
            'UT-01-09. Отсутствие идентификатора',
            { role: 'master' }
        ],
        [
            'UT-01-10. Нечисловой идентификатор',
            { id: 'abc', role: 'master' }
        ],
        [
            'UT-01-11. Нулевой идентификатор',
            { id: 0, role: 'master' }
        ],
        [
            'UT-01-12. Отрицательный идентификатор',
            { id: -1, role: 'master' }
        ],
        [
            'UT-01-13. Дробный идентификатор',
            { id: 1.5, role: 'master' }
        ],
        [
            'UT-01-14. Идентификатор с посторонними символами',
            { id: '15abc', role: 'master' }
        ],
        [
            'UT-01-15. Отсутствие роли',
            { id: 1 }
        ],
        [
            'UT-01-16. Неизвестная роль',
            { id: 1, role: 'unknown' }
        ],
        [
            'UT-01-17. Логический идентификатор',
            { id: true, role: 'master' }
        ],
        [
            'UT-01-18. Пустая строка идентификатора',
            { id: '', role: 'master' }
        ],
        [
            'UT-01-19. Идентификатор null',
            { id: null, role: 'master' }
        ],
        [
            'UT-01-20. Превышение безопасного диапазона',
            {
                id: Number.MAX_SAFE_INTEGER + 1,
                role: 'master'
            }
        ],
        [
            'UT-01-21. Идентификатор в виде массива',
            { id: [1], role: 'master' }
        ]
    ])('%s', (testName, payload) => {

        const token = jwt.sign(
            payload,
            TEST_SECRET,
            { expiresIn: '1h' }
        );

        const { req, res, next } =
            createMocks(`Bearer ${token}`);

        authMiddleware(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
        expect(req.user).toBeUndefined();
    });
});
