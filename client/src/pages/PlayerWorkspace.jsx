
import { useState, useEffect, useRef } from 'react';
import api from '../services/api.js';
import { createMapSocket } from '../services/socket.js';
import PlayerSidebar from './PlayerSidebar.jsx';
import DiceModal from '../components/DiceModal.jsx';
import MapDrawingLayer from '../components/MapDrawingLayer.jsx';

const SERVER_ORIGIN = 'http://localhost:3001';

function resolveImageUrl(path) {
    if (!path) return '';
    if (/^https?:\/\//.test(path)) return path;
    return SERVER_ORIGIN + (path.startsWith('/') ? path : '/' + path);
}

function mapStrokePath(stroke) {
    return (stroke.points || []).map((point, index) =>
        `${index ? 'L' : 'M'} ${point.x} ${point.y}`
    ).join(' ');
}

function Icon({ path, size = 22, color = '#d4c5b0' }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {path}
        </svg>
    );
}

const ICONS = {
    dice: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1" fill="currentColor" /><circle cx="15.5" cy="8.5" r="1" fill="currentColor" /><circle cx="8.5" cy="15.5" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>,
    brush: <><path d="M9.06 11.9l8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08" /><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z" /></>,
    close: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>,
    timer: <><circle cx="12" cy="13" r="8" /><polyline points="12 9 12 13 14 15" /><line x1="10" y1="2" x2="14" y2="2" /></>,
};

export default function PlayerWorkspace({ worldId, campaignId, campaignName }) {
    const [activeTool, setActiveTool] = useState('select');
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [mapData, setMapData] = useState(null);
    const [myCharIds, setMyCharIds] = useState(new Set());
    const [loading, setLoading] = useState(true);
    const [mapName, setMapName] = useState('');
    const [diceModalOpen, setDiceModalOpen] = useState(false);

    const [combat, setCombat] = useState(null);
    const [trackerVisible, setTrackerVisible] = useState(true);

    const viewportRef = useRef(null);
    const dragRef = useRef(null);
    const tokenDragRef = useRef(null);
    const mapCanvasRef = useRef(null);
    const [hoveredTokenId, setHoveredTokenId] = useState(null);
    const [panMode, setPanMode] = useState(false);
    const lastDragRef = useRef(false);
    const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 });
    const [imageSize, setImageSize] = useState(null);
    const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
    const [panning, setPanning] = useState(false);

    const imageUrl = mapData?.map?.background_image_path
        ? new URL(mapData.map.background_image_path, api.defaults.baseURL).href
        : null;

    // ============================================
    // ЗАГРУЗКА ИЗОБРАЖЕНИЯ КАРТЫ
    // ============================================

    useEffect(() => {
        setCamera({ x: 0, y: 0, zoom: 1 });
        setPanMode(false);
        dragRef.current = null;
        setPanning(false);
        setImageSize(null);

        if (!imageUrl) return;

        const image = new Image();

        image.onload = () => setImageSize({
            width: image.naturalWidth,
            height: image.naturalHeight
        });

        image.src = imageUrl;

        return () => {
            image.onload = null;
        };
    }, [mapData?.map?.id, imageUrl]);

    // ============================================
    // РАЗМЕР РАБОЧЕЙ ОБЛАСТИ
    // ============================================

    useEffect(() => {
        const el = viewportRef.current;

        const observer = new ResizeObserver(() => {
            setViewportSize({
                width: el.clientWidth,
                height: el.clientHeight
            });
        });

        observer.observe(el);

        return () => observer.disconnect();
    }, []);

    // ============================================
    // ОТМЕНА ПЕРЕМЕЩЕНИЯ КАРТЫ
    // ============================================

    useEffect(() => {
        const cancel = () => {
            const drag = dragRef.current;
            dragRef.current = null;

            const el = viewportRef.current;

            if (drag && el?.hasPointerCapture(drag.id)) {
                el.releasePointerCapture(drag.id);
            }

            setPanning(false);
            setPanMode(false);
        };

        const down = e => {
            if (e.key === 'Escape') cancel();
        };

        window.addEventListener('keydown', down);
        window.addEventListener('blur', cancel);

        return () => {
            window.removeEventListener('keydown', down);
            window.removeEventListener('blur', cancel);
        };
    }, []);

    useEffect(() => {
        setPanMode(false);
    }, [activeTool]);

    // ============================================
    // ПЕРЕМЕЩЕНИЕ КАРТЫ ПО ДВОЙНОМУ КЛИКУ
    // ============================================

    const togglePan = e => {
        if (
            !imageSize ||
            lastDragRef.current ||
            e.target.closest?.('[data-map-token], button, input, textarea, select')
        ) {
            return;
        }

        e.preventDefault();
        e.stopPropagation();

        setPanMode(mode => !mode);
    };

    // ============================================
    // МАСШТАБИРОВАНИЕ
    // ============================================

    useEffect(() => {
        const el = viewportRef.current;

        const wheel = e => {
            if (!imageSize) return;

            e.preventDefault();

            const rect = el.getBoundingClientRect();

            const x = e.clientX - rect.left - rect.width / 2;
            const y = e.clientY - rect.top - rect.height / 2;

            setCamera(c => {
                const zoom = Math.max(
                    0.25,
                    Math.min(
                        8,
                        c.zoom * Math.exp(
                            -e.deltaY *
                            (e.deltaMode === 1
                                ? 16
                                : e.deltaMode === 2
                                    ? rect.height
                                    : 1
                            ) * 0.0015
                        )
                    )
                );

                const ratio = zoom / c.zoom;

                return {
                    zoom,
                    x: x - (x - c.x) * ratio,
                    y: y - (y - c.y) * ratio
                };
            });
        };

        el.addEventListener('wheel', wheel, { passive: false });

        return () => el.removeEventListener('wheel', wheel);
    }, [imageSize]);

    const startPan = e => {
        lastDragRef.current = false;

        if (!imageSize || !panMode || e.button !== 0) return;

        e.preventDefault();
        e.stopPropagation();

        dragRef.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY
        };

        e.currentTarget.setPointerCapture(e.pointerId);
        setPanning(true);
    };

    const movePan = e => {
        const drag = dragRef.current;

        if (!drag || drag.id !== e.pointerId) return;

        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;

        if (dx || dy) lastDragRef.current = true;

        drag.x = e.clientX;
        drag.y = e.clientY;

        setCamera(c => ({
            ...c,
            x: c.x + dx,
            y: c.y + dy
        }));
    };

    const stopPan = e => {
        if (dragRef.current?.id !== e.pointerId) return;

        dragRef.current = null;
        setPanning(false);

        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
    };

    const fitScale = imageSize
        ? Math.max(
            viewportSize.width / imageSize.width,
            viewportSize.height / imageSize.height
        )
        : 1;

    const battleMode = combat?.active ?? false;
    const round = combat?.round ?? 0;

    const initiative = (combat?.participants ?? []).map(
        (participant, index) => ({
            ...participant,
            isCurrent: index === combat.currentTurnIndex
        })
    );

    // ============================================
    // WEBSOCKET И СИНХРОНИЗАЦИЯ КАРТЫ
    // ============================================

    useEffect(() => {
        let cancelled = false;

        // Номер последнего запроса.
        // Защищает от применения устаревших ответов API.
        let revision = 0;

        setMapData(null);
        setLoading(true);
        setMyCharIds(new Set());

        if (!campaignId) {
            setLoading(false);
            return;
        }

        const socket = createMapSocket(campaignId);

        // ========================================
        // ЗАГРУЗКА ОПУБЛИКОВАННОЙ КАРТЫ
        // ========================================

        const loadMap = async (showLoading = false) => {
            const request = ++revision;

            if (showLoading) {
                setLoading(true);
            }

            try {
                const { data } = await api.get(
                    `/player/campaigns/${campaignId}/map`
                );

                if (cancelled || request !== revision) return;

                // Если сервер не вернул опубликованную карту,
                // очищаем рабочую область игрока.
                if (!data?.map) {
                    setMapData(null);
                } else {
                    setMapData(data);
                }

                setLoading(false);

            } catch (err) {
                if (cancelled || request !== revision) return;

                console.error('Ошибка загрузки карты:', err);

                if ([401, 403, 404].includes(err.response?.status)) {
                    setMapData(null);
                }

                setLoading(false);
            }
        };

        // ========================================
        // ПОЛУЧЕНИЕ СОБЫТИЯ О СОСТОЯНИИ КАРТ
        // ========================================

        socket.on('maps:snapshot', maps => {
            if (cancelled) return;

            // Сервер передаёт игроку только опубликованные карты.
            // Пустой массив означает, что мастер скрыл карту.
            if (Array.isArray(maps) && maps.length === 0) {
                // Отменяем результаты всех старых запросов.
                revision++;

                // Немедленно очищаем карту и токены.
                setMapData(null);
                setLoading(false);

                return;
            }

            // Появилась активная карта.
            // Запрашиваем её актуальное состояние через API.
            void loadMap();
        });

        // Изменились токены на карте. Сам payload не содержит данных
        // токенов: получаем актуальный разрешённый снимок через API.
        socket.on('tokens:refresh', payload => {
            if (cancelled) return;

            const eventMapId = Number(payload?.map_id);

            if (!Number.isSafeInteger(eventMapId) || eventMapId <= 0) {
                console.warn('Некорректное событие tokens:refresh:', payload);
                return;
            }

            void loadMap();
        });

        socket.on('maps:error', message => {
            console.error('Синхронизация карты:', message);
        });

        socket.on('connect_error', err => {
            console.error('WebSocket:', err.message);
        });

        // После восстановления соединения проверяем состояние.
        socket.on('connect', () => {
            if (!cancelled) {
                void loadMap();
            }
        });

        socket.connect();

        // Первоначальное получение карты.
        void loadMap(true);

        // ========================================
        // ПОЛУЧЕНИЕ ПЕРСОНАЖЕЙ ИГРОКА
        // ========================================

        api.get(`/player/campaigns/${campaignId}/characters`)
            .then(({ data }) => {
                if (!cancelled) {
                    setMyCharIds(
                        new Set((data || []).map(c => String(c.id)))
                    );
                }
            })
            .catch(err => {
                console.error('Ошибка загрузки персонажей:', err);
            });

        return () => {
            cancelled = true;
            revision++;

            socket.removeAllListeners();
            socket.disconnect();
        };
    }, [campaignId]);

    // ============================================
    // СИНХРОНИЗАЦИЯ БОЕВОЙ СИСТЕМЫ
    // ============================================

    useEffect(() => {
        let cancelled = false;
        let timeoutId;
        let wasActive = false;

        setCombat(null);
        setTrackerVisible(true);

        if (!campaignId) return;

        const loadCombat = async () => {
            try {
                const { data } = await api.get(
                    `/campaigns/${campaignId}/combat`
                );

                if (cancelled) return;

                setCombat(data);

                if (data.active && !wasActive) {
                    setTrackerVisible(true);
                }

                wasActive = data.active;

            } catch (err) {
                if (cancelled) return;

                console.error('Ошибка загрузки боя:', err);

                if ([401, 403, 404].includes(
                    err.response?.status
                )) {
                    setCombat(null);
                    wasActive = false;
                }

            } finally {
                if (!cancelled) {
                    timeoutId = setTimeout(loadCombat, 1000);
                }
            }
        };

        loadCombat();

        return () => {
            cancelled = true;
            clearTimeout(timeoutId);
        };
    }, [campaignId]);

    // ============================================
    // ПОДГОТОВКА ДАННЫХ КАРТЫ
    // ============================================

    const fogRects = Array.isArray(mapData?.map?.fog_of_war)
        ? mapData.map.fog_of_war
        : [];

    const normalizeToken = (t) => {
        const label =
            t.display_name ||
            t.label ||
            t.name ||
            (t.character_id ? 'П' : t.npc_id ? 'Н' : '?');

        const isMine =
            t.character_id != null &&
            myCharIds.has(String(t.character_id));

        const color =
            t.entity_type === 'creature' || t.creature_id != null
                ? '#8b0000'
                : '#4a7c59';

        return {
            ...t,
            id: Number(t.id),
            x: Number(t.x),
            y: Number(t.y),
            size: Number(t.size),
            version: Number(t.version),
            label,
            isMine,
            color
        };
    };

    const startTokenDrag = (e, token) => {
        if (
            !token.isMine ||
            panMode ||
            e.button !== 0
        ) return;

        e.preventDefault();
        e.stopPropagation();

        tokenDragRef.current = {
            pointerId: e.pointerId,
            tokenId: token.id,
            startX: e.clientX,
            startY: e.clientY,
            x: token.x,
            y: token.y,
            version: Number(token.version),
            moved: false
        };

        viewportRef.current?.setPointerCapture(e.pointerId);
    };

    const moveToken = e => {
        const drag = tokenDragRef.current;

        if (!drag || drag.pointerId !== e.pointerId) return;

        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;

        if (Math.abs(dx) + Math.abs(dy) > 3) {
            drag.moved = true;
        }

        if (!drag.moved) return;

        const rect = mapCanvasRef.current?.getBoundingClientRect();

        if (!rect || !rect.width || !rect.height) return;

        drag.x = Math.max(
            0,
            Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)
        );

        drag.y = Math.max(
            0,
            Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)
        );

        setMapData(current => ({
            ...current,
            tokens: current.tokens.map(token =>
                String(token.id) === String(drag.tokenId)
                    ? {
                        ...token,
                        x: drag.x,
                        y: drag.y
                    }
                    : token
            )
        }));
    };

    const finishTokenDrag = async e => {
        const drag = tokenDragRef.current;

        if (!drag || drag.pointerId !== e.pointerId) return;

        tokenDragRef.current = null;

        if (viewportRef.current?.hasPointerCapture(e.pointerId)) {
            viewportRef.current.releasePointerCapture(e.pointerId);
        }

        if (!drag.moved) return;

        try {
            await api.patch(
                `/player/campaigns/${campaignId}/maps/${mapData.map.id}/tokens/${drag.tokenId}`,
                {
                    x: Number(drag.x.toFixed(2)),
                    y: Number(drag.y.toFixed(2)),
                    version: drag.version
                }
            );

        } catch (err) {
            console.error('Ошибка перемещения персонажа:', err);

            try {
                const { data } = await api.get(
                    `/player/campaigns/${campaignId}/map`
                );

                setMapData(data);

            } catch (reloadError) {
                console.error('Ошибка обновления карты:', reloadError);
            }
        }
    };

    const tokens = (mapData?.tokens || []).map(normalizeToken);

    // ============================================
    // ОТОБРАЖЕНИЕ
    // ============================================

    return (
        <div style={{
            display: 'flex',
            height: 'calc(100vh - 121px)',
            minHeight: '500px',
            position: 'relative'
        }}>

            {/* ЛЕВАЯ ПАНЕЛЬ ИНСТРУМЕНТОВ */}
            <div style={{
                width: '64px',
                background: 'var(--panel-dark)',
                borderRight: '2px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                padding: '0.75rem 0',
                gap: '0.5rem',
                flexShrink: 0,
                zIndex: 10
            }}>
                <button
                    onClick={() => setDiceModalOpen(true)}
                    title="Бросок кубиков"
                    style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '8px',
                        border: '1px solid var(--border)',
                        background: 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#d4c5b0'
                    }}
                >
                    <Icon path={ICONS.dice} />
                </button>

                <button
                    onClick={() => setActiveTool(
                        activeTool === 'brush' ? 'select' : 'brush'
                    )}
                    title="Кисть (общий слой)"
                    style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '8px',
                        border: activeTool === 'brush'
                            ? '2px solid var(--accent)'
                            : '1px solid var(--border)',
                        background: activeTool === 'brush'
                            ? 'rgba(139, 90, 43, 0.3)'
                            : 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: activeTool === 'brush'
                            ? '#fff'
                            : '#d4c5b0'
                    }}
                >
                    <Icon path={ICONS.brush} />
                </button>

                <div style={{
                    marginTop: 'auto',
                    width: '40px',
                    height: '1px',
                    background: 'var(--border)',
                    margin: '0.25rem 0'
                }} />

                <button
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    title={sidebarOpen ? 'Скрыть панель' : 'Показать панель'}
                    style={{
                        width: '48px',
                        height: '40px',
                        borderRadius: '6px',
                        border: '1px solid var(--border)',
                        background: 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#d4c5b0'
                    }}
                >
                    <Icon
                        path={
                            <polyline points={
                                sidebarOpen
                                    ? '9 18 15 12 9 6'
                                    : '15 18 9 12 15 6'
                            } />
                        }
                        size={18}
                    />
                </button>
            </div>

            {/* КАРТА */}
            <div style={{
                flex: 1,
                position: 'relative',
                overflow: 'hidden'
            }}>
                {loading && (
                    <div style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#d4c5b0',
                        zIndex: 5
                    }}>
                        Загрузка карты…
                    </div>
                )}

                {!loading && !mapData?.map && (
                    <div style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#d4c5b0',
                        background: 'var(--panel-dark)'
                    }}>
                        <div className="panel" style={{
                            textAlign: 'center',
                            padding: '2rem'
                        }}>
                            Мастер ещё не выбрал активную карту.
                        </div>
                    </div>
                )}

                <div
                    ref={viewportRef}
                    onPointerDownCapture={startPan}
                    onPointerMove={e => {
                        movePan(e);
                        moveToken(e);
                    }}
                    onPointerUp={e => {
                        stopPan(e);
                        void finishTokenDrag(e);
                    }}
                    onPointerCancel={e => {
                        stopPan(e);
                        void finishTokenDrag(e);
                    }}
                    onLostPointerCapture={stopPan}
                    onDoubleClick={togglePan}
                    style={{
                        position: 'absolute',
                        inset: 0,
                        overflow: 'hidden',
                        cursor: panning
                            ? 'grabbing'
                            : panMode
                                ? 'grab'
                                : undefined,
                        userSelect: 'none',
                        pointerEvents: mapData?.map
                            ? 'auto'
                            : 'none'
                    }}
                >
                    {mapData?.map && (
                        <div
                            ref={mapCanvasRef}
                            style={{
                                position: 'absolute',
                                left: '50%',
                                top: '50%',
                                width: imageSize?.width || viewportSize.width,
                                height: imageSize?.height || viewportSize.height,
                                transformOrigin: 'center',
                                transform: `translate(-50%, -50%) translate(${camera.x}px, ${camera.y}px) scale(${fitScale * camera.zoom})`
                            }}>
                            <div style={{
                                position: 'absolute',
                                inset: 0,
                                backgroundImage: `url(${resolveImageUrl(mapData.map.background_image_path)})`,
                                backgroundSize: '100% 100%',
                                backgroundPosition: 'center',
                                filter: 'brightness(0.85)'
                            }} />

                            {/* ТУМАН ВОЙНЫ СТАРОГО ФОРМАТА */}
                            {fogRects.filter(r => Number.isFinite(Number(r.x)) && Number.isFinite(Number(r.y)) && Number.isFinite(Number(r.w)) && Number.isFinite(Number(r.h))).map((r, i) => (
                                <div
                                    key={i}
                                    style={{
                                        position: 'absolute',
                                        left: `${r.x}%`,
                                        top: `${r.y}%`,
                                        width: `${r.w}%`,
                                        height: `${r.h}%`,
                                        background: '#000',
                                        pointerEvents: 'none',
                                        zIndex: 2
                                    }}
                                />
                            ))}

                            {/* ТОКЕНЫ */}
                            {tokens.map(t => {
                                const image = resolveImageUrl(t.image_path);

                                return (
                                    <div
                                        key={t.id}
                                        data-map-token
                                        onPointerDown={e => startTokenDrag(e, t)}
                                        onMouseEnter={() => setHoveredTokenId(t.id)}
                                        onMouseLeave={() => setHoveredTokenId(null)}
                                        style={{
                                            position: 'absolute',
                                            left: `${t.x}%`,
                                            top: `${t.y}%`,
                                            width: `${t.size || 40}px`,
                                            height: `${t.size || 40}px`,
                                            transform: 'translate(-50%, -50%)',
                                            borderRadius: '50%',
                                            border: '2px solid #fff',
                                            boxShadow: t.isMine
                                                ? '0 0 0 3px var(--accent), 0 2px 8px rgba(0,0,0,0.5)'
                                                : '0 2px 8px rgba(0,0,0,0.5)',
                                            background: t.color,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            color: '#fff',
                                            fontWeight: 'bold',
                                            fontSize: '0.8rem',
                                            cursor: t.isMine && !panMode
                                                ? 'grab'
                                                : 'default',
                                            opacity: 1,
                                            touchAction: 'none',
                                            overflow: 'visible',
                                            zIndex: hoveredTokenId === t.id ? 10 : 1
                                        }}
                                    >
                                        {image ? (
                                            <img
                                                src={image}
                                                alt=""
                                                draggable="false"
                                                style={{
                                                    position: 'absolute',
                                                    inset: 0,
                                                    width: '100%',
                                                    height: '100%',
                                                    borderRadius: '50%',
                                                    objectFit: 'cover',
                                                    pointerEvents: 'none'
                                                }}
                                            />
                                        ) : (
                                            <span>
                                                {(t.label || '?').charAt(0).toUpperCase()}
                                            </span>
                                        )}

                                        {hoveredTokenId === t.id && (
                                            <div
                                                style={{
                                                    position: 'absolute',
                                                    top: 'calc(100% + 5px)',
                                                    left: '50%',
                                                    transform: 'translateX(-50%)',
                                                    background: 'rgba(42, 29, 25, 0.96)',
                                                    color: '#f5ebdc',
                                                    border: '1px solid var(--border)',
                                                    borderRadius: '4px',
                                                    padding: '2px 7px',
                                                    fontSize: '11px',
                                                    lineHeight: 1.4,
                                                    whiteSpace: 'nowrap',
                                                    pointerEvents: 'none',
                                                    zIndex: 20
                                                }}
                                            >
                                                {t.label}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            <MapDrawingLayer
                                map={mapData.map}
                            campaignId={campaignId}
                            activeTool={activeTool}
                            activeLayer="drawing"
                            isMaster={false}
                            onClose={() => setActiveTool('select')}
                            onSaved={data => {
                                if (Array.isArray(data?.drawing_layer)) {
                                    setMapData(current => current ? {
                                        ...current,
                                        map: { ...current.map, drawing_layer: data.drawing_layer }
                                    } : current);
                                }
                            }}
                            />
                        </div>
                    )}
                </div>

                {mapData?.map && (
                    <>
                        {/* ИНДИКАТОР КАРТЫ */}
                        <div style={{
                            position: 'absolute',
                            top: '1rem',
                            left: '1rem',
                            zIndex: 10
                        }}>
                            <div style={{
                                background: 'var(--panel-dark)',
                                color: '#d4c5b0',
                                padding: '0.4rem 0.8rem',
                                borderRadius: '6px',
                                fontSize: '0.85rem',
                                border: '1px solid var(--border)'
                            }}>
                                {mapData.map.name}
                                {battleMode && ` • Раунд ${round}`}
                            </div>
                        </div>
                    </>
                )}

                {/* ТРЕКЕР ИНИЦИАТИВЫ */}
                {battleMode && (
                    <div
                        className="workspace-scroll"
                        style={{
                            position: 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            background: 'var(--panel-dark)',
                            borderTop: '2px solid var(--border)',
                            zIndex: 10,
                            maxHeight: '40%',
                            overflowY: 'auto'
                        }}
                    >
                        {/* ЗАГОЛОВОК ТРЕКЕРА */}
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '1rem',
                            padding: '0.5rem 1rem',
                            borderBottom: trackerVisible
                                ? '1px solid var(--border)'
                                : 'none'
                        }}>
                            <strong style={{
                                fontFamily: "'PT Serif', serif",
                                color: '#d4c5b0',
                                fontSize: '1rem'
                            }}>
                                Трекер инициативы
                            </strong>

                            <span style={{
                                fontSize: '0.85rem',
                                opacity: 0.7,
                                color: '#d4c5b0'
                            }}>
                                Раунд {round}
                            </span>

                            <button
                                onClick={() =>
                                    setTrackerVisible(prev => !prev)
                                }
                                title={trackerVisible
                                    ? 'Свернуть трекер'
                                    : 'Развернуть трекер'}
                                aria-expanded={trackerVisible}
                                style={{
                                    marginLeft: 'auto',
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#d4c5b0',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center'
                                }}
                            >
                                <Icon
                                    path={
                                        <polyline points={
                                            trackerVisible
                                                ? '6 9 12 15 18 9'
                                                : '6 15 12 9 18 15'
                                        } />
                                    }
                                    size={18}
                                />
                            </button>
                        </div>

                        {trackerVisible && (
                            <>
                                {/* УЧАСТНИКИ БОЯ */}
                                <div
                                    className="workspace-scroll"
                                    style={{
                                        display: 'flex',
                                        gap: '0.5rem',
                                        padding: '0.5rem 1rem',
                                        overflowX: 'auto'
                                    }}
                                >
                                    {initiative.map(p => (
                                        <div
                                            key={p.id}
                                            style={{
                                                minWidth: '120px',
                                                flexShrink: 0,
                                                padding: '0.75rem',
                                                borderRadius: '6px',
                                                border: p.isCurrent
                                                    ? '2px solid var(--accent)'
                                                    : '1px solid var(--border)',
                                                background: p.isCurrent
                                                    ? 'rgba(139, 90, 43, 0.3)'
                                                    : 'var(--panel-medium)',
                                                position: 'relative',
                                                textAlign: 'center'
                                            }}
                                        >
                                            {p.isCurrent && (
                                                <div style={{
                                                    position: 'absolute',
                                                    top: '-6px',
                                                    right: '-6px',
                                                    width: '16px',
                                                    height: '16px',
                                                    borderRadius: '50%',
                                                    background: 'var(--accent)',
                                                    border: '2px solid white'
                                                }} />
                                            )}

                                            <strong style={{
                                                fontSize: '0.95rem',
                                                color: '#d4c5b0',
                                                fontFamily: "'PT Serif', serif"
                                            }}>
                                                {p.name}
                                            </strong>

                                            <span style={{
                                                marginLeft: '0.5rem',
                                                fontSize: '0.75rem',
                                                color: '#d4c5b0',
                                                opacity: 0.7
                                            }}>
                                                {p.initiative}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                {/* ТАЙМЕРЫ БОЯ */}
                                {combat?.timers?.length > 0 && (
                                    <div style={{
                                        display: 'flex',
                                        flexWrap: 'wrap',
                                        gap: '0.5rem',
                                        padding: '0.5rem 1rem',
                                        borderTop: '1px solid var(--border)'
                                    }}>
                                        {combat.timers.map(timer => (
                                            <div
                                                key={timer.id}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '0.5rem',
                                                    padding: '0.3rem 0.6rem',
                                                    border: `1px solid ${timer.color}`,
                                                    borderRadius: '4px',
                                                    fontSize: '0.85rem',
                                                    color: '#d4c5b0'
                                                }}
                                            >
                                                <Icon
                                                    path={ICONS.timer}
                                                    size={16}
                                                    color={timer.color}
                                                />

                                                <span>{timer.name}</span>

                                                <strong style={{
                                                    color: timer.color
                                                }}>
                                                    {timer.remainingTurns}
                                                </strong>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}
            </div>

            {sidebarOpen && (
                <PlayerSidebar
                    campaignId={campaignId}
                    worldId={worldId}
                />
            )}

            {/* МОДАЛКА КУБИКОВ */}
            {diceModalOpen && (
                <DiceModal
                    onClose={() => setDiceModalOpen(false)}
                />
            )}
        </div>
    );
}
