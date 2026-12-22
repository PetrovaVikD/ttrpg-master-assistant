
import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from 'vitest';

const mocks = vi.hoisted(() => ({
    connect: vi.fn(),
    query: vi.fn(),
    release: vi.fn()
}));

vi.mock('pg', () => ({
    Pool: class {
        connect = mocks.connect;
    }
}));

import { queryAsUser } from '../../src/db.js';

const SQL = 'SELECT * FROM worlds WHERE id = $1';
const PARAMS = [1];

const RESULT = {
    rows: [{ id: 1, name: 'Test world' }],
    rowCount: 1
};

beforeEach(() => {
    vi.resetAllMocks();

    mocks.connect.mockResolvedValue({
        query: mocks.query,
        release: mocks.release
    });

    mocks.query.mockImplementation(async (sql) => {
        if (sql === SQL) {
            return RESULT;
        }

        return { rows: [] };
    });
});

describe('UT-04. Выполнение запросов в контексте пользователя', () => {

    it('UT-04-01. Выполнение запроса от имени мастера', async () => {
        const result = await queryAsUser(
            1, SQL, PARAMS, 'master'
        );

        expect(mocks.query.mock.calls).toEqual([
            ['BEGIN'],
            ['SET LOCAL ROLE role_app_master'],
            ["SET LOCAL app.user_id = '1'"],
            [SQL, PARAMS],
            ['COMMIT']
        ]);

        expect(result).toEqual(RESULT);
        expect(mocks.release).toHaveBeenCalledTimes(1);
    });

    it('UT-04-02. Выполнение запроса от имени игрока', async () => {
        const result = await queryAsUser(
            2, SQL, PARAMS, 'player'
        );

        expect(mocks.query.mock.calls).toEqual([
            ['BEGIN'],
            ['SET LOCAL ROLE role_app_player'],
            ["SET LOCAL app.user_id = '2'"],
            [SQL, PARAMS],
            ['COMMIT']
        ]);

        expect(result).toEqual(RESULT);
        expect(mocks.release).toHaveBeenCalledTimes(1);
    });

    it('UT-04-03. Выполнение запроса без указания роли', async () => {
        await queryAsUser(1, SQL, PARAMS);

        expect(mocks.query.mock.calls).toEqual([
            ['BEGIN'],
            ["SET LOCAL app.user_id = '1'"],
            [SQL, PARAMS],
            ['COMMIT']
        ]);

        expect(mocks.release).toHaveBeenCalledTimes(1);
    });

    it('UT-04-04. Строковый идентификатор', async () => {
        await queryAsUser('15', SQL, PARAMS, 'master');

        expect(mocks.query).toHaveBeenCalledWith(
            "SET LOCAL app.user_id = '15'"
        );
    });

    it('UT-04-05. Отсутствие идентификатора', async () => {
        await expect(
            queryAsUser(undefined, SQL, PARAMS)
        ).rejects.toThrow(
            'queryAsUser: userId is required'
        );

        expect(mocks.connect).not.toHaveBeenCalled();
    });

    it('UT-04-06. Нечисловой идентификатор', async () => {
        await expect(
            queryAsUser('abc', SQL, PARAMS)
        ).rejects.toThrow(
            'queryAsUser: userId must be a number'
        );

        expect(mocks.connect).not.toHaveBeenCalled();
    });

    it('UT-04-07. Передача параметров SQL-запроса', async () => {
        const sql = 'SELECT * FROM users WHERE email = $1';
        const params = ['test@example.com'];

        await queryAsUser(1, sql, params, 'master');

        expect(mocks.query).toHaveBeenCalledWith(
            sql, params
        );
    });

    it('UT-04-08. Ошибка выполнения SQL-запроса', async () => {
        const error = new Error('SQL query failed');

        mocks.query.mockImplementation(async (sql) => {
            if (sql === SQL) {
                throw error;
            }

            return { rows: [] };
        });

        await expect(
            queryAsUser(1, SQL, PARAMS, 'master')
        ).rejects.toBe(error);

        expect(mocks.query).toHaveBeenLastCalledWith(
            'ROLLBACK'
        );

        expect(mocks.query).not.toHaveBeenCalledWith(
            'COMMIT'
        );

        expect(mocks.release).toHaveBeenCalledTimes(1);
    });

    it('UT-04-09. Ошибка установки роли', async () => {
        const error = new Error('Role assignment failed');

        mocks.query.mockImplementation(async (sql) => {
            if (sql === 'SET LOCAL ROLE role_app_player') {
                throw error;
            }

            return { rows: [] };
        });

        await expect(
            queryAsUser(2, SQL, PARAMS, 'player')
        ).rejects.toBe(error);

        expect(mocks.query).toHaveBeenLastCalledWith(
            'ROLLBACK'
        );

        expect(mocks.query).not.toHaveBeenCalledWith(
            SQL, PARAMS
        );

        expect(mocks.release).toHaveBeenCalledTimes(1);
    });

    it('UT-04-10. Ошибка получения подключения', async () => {
        const error = new Error('Connection failed');

        mocks.connect.mockRejectedValueOnce(error);

        await expect(
            queryAsUser(1, SQL, PARAMS)
        ).rejects.toBe(error);

        expect(mocks.query).not.toHaveBeenCalled();
        expect(mocks.release).not.toHaveBeenCalled();
    });

    it('UT-04-11. Ошибка подтверждения транзакции', async () => {
        const error = new Error('Commit failed');

        mocks.query.mockImplementation(async (sql) => {
            if (sql === 'COMMIT') {
                throw error;
            }

            return { rows: [] };
        });

        await expect(
            queryAsUser(1, SQL, PARAMS)
        ).rejects.toBe(error);

        expect(mocks.query).toHaveBeenLastCalledWith(
            'ROLLBACK'
        );

        expect(mocks.release).toHaveBeenCalledTimes(1);
    });

    it('UT-04-12. Отсутствие параметров SQL-запроса', async () => {
        await queryAsUser(1, SQL);

        expect(mocks.query).toHaveBeenCalledWith(
            SQL, []
        );
    });
});
