
import { Pool, Client } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

// ============================================
// ОБЫЧНЫЙ ПУЛ СОЕДИНЕНИЙ
// ============================================

const pool = new Pool({
    connectionString: process.env.DATABASE_URL
});

// ============================================
// ЗАПРОСЫ ОТ ИМЕНИ ПОЛЬЗОВАТЕЛЯ
// ============================================

export async function queryAsUser(
    userId,
    text,
    params = [],
    role = null
) {
    if (!userId) {
        throw new Error('queryAsUser: userId is required');
    }

    const userIdNum = Number(userId);

    if (!Number.isSafeInteger(userIdNum) || userIdNum <= 0) {
        throw new Error('queryAsUser: userId must be a positive number');
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        if (role === 'player') {
            await client.query('SET LOCAL ROLE role_app_player');
        } else if (role === 'master') {
            await client.query('SET LOCAL ROLE role_app_master');
        }

        await client.query(
            "SELECT set_config('app.user_id', $1, true)",
            [String(userIdNum)]
        );

        const result = await client.query(text, params);

        await client.query('COMMIT');

        return result;

    } catch (err) {
        try {
            await client.query('ROLLBACK');
        } catch (rollbackError) {
            console.error('Ошибка ROLLBACK:', rollbackError);
        }

        throw err;

    } finally {
        client.release();
    }
}

// ============================================
// POSTGRESQL LISTEN / NOTIFY
// ============================================

export function startMapUpdateListener(onNotification) {
    let client = null;
    let reconnectTimer = null;
    let stopped = false;
    let connecting = false;

    const reconnectDelay = 3000;

    async function connectListener() {
        if (stopped || connecting) return;

        connecting = true;

        const nextClient = new Client({
            connectionString: process.env.DATABASE_URL
        });

        client = nextClient;

        nextClient.on('notification', message => {
            if (message.channel !== 'map_update') return;

            try {
                const payload = JSON.parse(message.payload || '{}');

                Promise.resolve(onNotification(payload))
                    .catch(err => {
                        console.error(
                            'Ошибка обработки map_update:',
                            err
                        );
                    });

            } catch (err) {
                console.error(
                    'Некорректное уведомление map_update:',
                    err
                );
            }
        });

        nextClient.on('error', err => {
            console.error('PostgreSQL LISTEN error:', err);

            scheduleReconnect(nextClient);
        });

        nextClient.on('end', () => {
            scheduleReconnect(nextClient);
        });

        try {
            await nextClient.connect();

            if (stopped) {
                await nextClient.end().catch(() => { });
                return;
            }

            await nextClient.query('LISTEN map_update');

            console.log(
                'PostgreSQL: подписка LISTEN map_update активна'
            );

        } catch (err) {
            console.error(
                'Не удалось подключиться к LISTEN map_update:',
                err
            );

            scheduleReconnect(nextClient);

        } finally {
            connecting = false;
        }
    }

    function scheduleReconnect(failedClient) {
        if (stopped) return;

        if (client !== failedClient) return;

        client = null;

        if (reconnectTimer) return;

        reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            void connectListener();
        }, reconnectDelay);
    }

    void connectListener();

    return async function stopListener() {
        stopped = true;

        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }

        if (client) {
            const currentClient = client;
            client = null;

            try {
                await currentClient.end();
            } catch (err) {
                console.error(
                    'Ошибка закрытия PostgreSQL LISTEN:',
                    err
                );
            }
        }
    };
}

export default pool;
