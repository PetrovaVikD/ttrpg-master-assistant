
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';

import pool, {
    queryAsUser,
    startMapUpdateListener
} from '../db.js';

export function attachSocketServer(server) {
    const io = new Server(server, {
        cors: {
            origin: 'http://localhost:5173',
            credentials: true
        }
    });

    // ========================================
    // АВТОРИЗАЦИЯ
    // ========================================

    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                throw new Error('Missing token');
            }

            const decoded = jwt.verify(
                token,
                process.env.JWT_SECRET
            );

            const id = Number(decoded.id);

            if (
                !Number.isSafeInteger(id) ||
                id <= 0 ||
                !['master', 'player'].includes(decoded.role)
            ) {
                throw new Error('Invalid user');
            }

            socket.data.user = {
                id,
                role: decoded.role
            };

            socket.data.token = token;

            next();

        } catch {
            next(new Error('Unauthorized'));
        }
    });

    // ========================================
    // ПОДКЛЮЧЕНИЕ ПОЛЬЗОВАТЕЛЯ
    // ========================================

    io.on('connection', socket => {
        const raw = socket.handshake.auth?.campaignId;
        const campaignId = Number(raw);

        if (
            !/^\d+$/.test(String(raw)) ||
            !Number.isSafeInteger(campaignId) ||
            campaignId <= 0 ||
            campaignId > 2147483647
        ) {
            socket.disconnect(true);
            return;
        }

        const { id, role } = socket.data.user;
        const room = `campaign:${campaignId}`;

        let running = false;
        let pending = false;
        let authorized = false;

        // ====================================
        // ОБНОВЛЕНИЕ СПИСКА КАРТ
        // ====================================

        async function refreshMaps() {
            pending = true;

            if (running || !socket.connected) {
                return;
            }

            running = true;

            try {
                while (pending && socket.connected) {
                    pending = false;

                    try {
                        jwt.verify(
                            socket.data.token,
                            process.env.JWT_SECRET
                        );
                    } catch {
                        socket.disconnect(true);
                        return;
                    }

                    const result = await queryAsUser(
                        id,
                        `
                            SELECT
                                CASE
                                    WHEN $3 = 'master' THEN EXISTS (
                                        SELECT 1
                                        FROM campaigns c
                                        JOIN worlds w
                                            ON w.id = c.world_id
                                        WHERE c.id = $1
                                          AND w.owner_id = $2
                                    )

                                    ELSE EXISTS (
                                        SELECT 1
                                        FROM campaign_participants
                                        WHERE campaign_id = $1
                                          AND user_id = $2
                                          AND status = 'approved'
                                    )
                                END AS allowed,

                                COALESCE(
                                    (
                                        SELECT jsonb_agg(
                                            to_jsonb(m)
                                            ORDER BY m.id
                                        )
                                        FROM (
                                            SELECT
                                                id,
                                                campaign_id,
                                                name,
                                                background_image_path,
                                                CASE WHEN $3 = 'master' THEN master_layer ELSE NULL END AS master_layer,
                                                drawing_layer,
                                                fog_of_war,
                                                is_active,
                                                version
                                            FROM maps
                                            WHERE campaign_id = $1
                                              AND (
                                                  $3 = 'master'
                                                  OR is_active = TRUE
                                              )
                                        ) m
                                    ),
                                    '[]'::jsonb
                                ) AS maps
                        `,
                        [campaignId, id, role]
                    );

                    if (!socket.connected) {
                        return;
                    }

                    const row = result.rows[0];

                    if (!row?.allowed) {
                        socket.emit(
                            'maps:error',
                            'Нет доступа к кампании'
                        );

                        socket.disconnect(true);
                        return;
                    }

                    if (!authorized) {
                        await socket.join(room);

                        authorized = true;
                        socket.data.authorizedRoom = room;
                    }

                    const maps = Array.isArray(row.maps)
                        ? row.maps
                        : [];

                    socket.emit('maps:snapshot', maps);
                }

            } catch (err) {
                console.error('Map sync:', err);

                if (socket.connected) {
                    socket.emit(
                        'maps:error',
                        'Не удалось синхронизировать карты'
                    );
                }

            } finally {
                running = false;

                if (pending && socket.connected) {
                    void refreshMaps();
                }
            }
        }

        socket.data.refreshMaps = refreshMaps;

        void refreshMaps();

        socket.on('disconnect', () => {
            delete socket.data.refreshMaps;
            delete socket.data.authorizedRoom;

            if (authorized) {
                socket.leave(room);
            }
        });
    });

    // ========================================
    // POSTGRESQL LISTEN / NOTIFY
    // ========================================

    startMapUpdateListener(async payload => {
        const table = payload?.table;
        const operation = payload?.operation ?? null;

        let notificationCampaignId = Number(
            payload?.campaign_id
        );

        const mapId = Number(payload?.map_id);

        if (
            !Number.isSafeInteger(notificationCampaignId) ||
            notificationCampaignId <= 0
        ) {
            if (
                !Number.isSafeInteger(mapId) ||
                mapId <= 0
            ) {
                console.warn(
                    'Уведомление без map_id:',
                    payload
                );

                return;
            }

            const result = await pool.query(
                `
                    SELECT campaign_id
                    FROM maps
                    WHERE id = $1
                `,
                [mapId]
            );

            notificationCampaignId = Number(
                result.rows[0]?.campaign_id
            );
        }

        if (
            !Number.isSafeInteger(notificationCampaignId) ||
            notificationCampaignId <= 0
        ) {
            console.warn(
                'Не удалось определить кампанию:',
                payload
            );

            return;
        }

        const room = `campaign:${notificationCampaignId}`;

        // ====================================
        // ИЗМЕНЕНИЕ ТОКЕНОВ
        // ====================================

        if (table === 'map_tokens') {
            if (
                !Number.isSafeInteger(mapId) ||
                mapId <= 0
            ) {
                console.warn(
                    'Некорректный map_id в уведомлении токена:',
                    payload
                );

                return;
            }

            io.to(room).emit('tokens:refresh', {
                map_id: mapId,
                operation
            });

            return;
        }

        // ====================================
        // ИЗМЕНЕНИЕ КАРТ
        // ====================================

        for (const socket of io.sockets.sockets.values()) {
            if (
                socket.connected &&
                socket.data.authorizedRoom === room &&
                typeof socket.data.refreshMaps === 'function'
            ) {
                void socket.data.refreshMaps();
            }
        }
    });

    console.log(
        'Socket.IO: PostgreSQL LISTEN/NOTIFY подключён'
    );

    return io;
}
