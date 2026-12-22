
import { useState, useEffect, useRef } from 'react';
import api from '../services/api.js';
import { createMapSocket } from '../services/socket.js';
import DiceModal from '../components/DiceModal.jsx';
import CombatSetupModal from '../components/CombatSetupModal.jsx';
import CombatTimerModal from '../components/CombatTimerModal.jsx';
import NpcsList from './NpcsList.jsx';
import CharactersList from './CharactersList.jsx';
import LocationsList from './LocationsList.jsx';
import BestiaryList from './BestiaryList.jsx';
import ItemsList from './ItemsList.jsx';
import MapTokensLayer from '../components/MapTokensLayer.jsx';
import MapDrawingLayer from '../components/MapDrawingLayer.jsx';

function HeartIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#d4c5b0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
    );
}

function ShieldIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#d4c5b0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
    );
}

function Icon({ path, size = 22, color = '#d4c5b0' }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {path}
        </svg>
    );
}

const ICONS = {
    battle: <path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2" />,
    dice: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1" fill="currentColor" /><circle cx="15.5" cy="8.5" r="1" fill="currentColor" /><circle cx="8.5" cy="15.5" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>,
    upload: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></>,
    token: <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="3" fill="currentColor" /></>,
    fog: <><path d="M2 12s4-8 10-8 10 8 10 8-4 8-11 8-11-8-11-8z" /><path d="M4 4l16 16" /></>,
    brush: <><path d="M9.06 11.9l8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08" /><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z" /></>,
    layers: <><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" /></>,
    finishTurn: <><polyline points="13 17 18 12 13 7" /><polyline points="6 17 11 12 6 7" /></>,
    timer: <><circle cx="12" cy="13" r="8" /><polyline points="12 9 12 13 14 15" /><line x1="10" y1="2" x2="14" y2="2" /></>,
    close: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>,
    map: <><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" /><line x1="8" y1="2" x2="8" y2="18" /><line x1="16" y1="6" x2="16" y2="22" /></>,
    chevronRight: <polyline points="9 18 15 12 9 6" />,
    chevronLeft: <polyline points="15 18 9 12 15 6" />,
};

export default function MapWorkspace({ campaignId, worldId, isMaster }) {
    const [activeTool, setActiveTool] = useState('select');
    const [activeLayer, setActiveLayer] = useState('tokens');
    const [mapRefreshKey, setMapRefreshKey] = useState(0);
    const [layersDropdownOpen, setLayersDropdownOpen] = useState(false);
    const [trackerVisible, setTrackerVisible] = useState(false);

    const [maps, setMaps] = useState([]);
    const [mapsDropdownOpen, setMapsDropdownOpen] = useState(false);

    // Карта, которую мастер сейчас открыл для просмотра и подготовки.
    const [activeMap, setActiveMap] = useState(null);

    const [mapsBusy, setMapsBusy] = useState(false);
    const [mapsError, setMapsError] = useState('');
    const [menuPosition, setMenuPosition] = useState({ left: 0, top: 0 });

    const fileInput = useRef(null);
    const mapContext = useRef(null);
    const viewportRef = useRef(null);
    const dragRef = useRef(null);

    const [panMode, setPanMode] = useState(false);
    const lastDragRef = useRef(false);

    const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 });
    const [imageSize, setImageSize] = useState(null);
    const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
    const [panning, setPanning] = useState(false);

    const imageUrl = activeMap?.background_image_path
        ? new URL(activeMap.background_image_path, api.defaults.baseURL).href
        : null;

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
    }, [activeMap?.id, imageUrl]);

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

        if (
            !imageSize ||
            !panMode ||
            e.button !== 0 ||
            e.target.closest?.(
                '[data-map-token], button, input, textarea, select'
            )
        ) return;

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

    const mapsUrl = `/campaigns/${campaignId}/maps`;

    // ============================================
    // WEBSOCKET: СИНХРОНИЗАЦИЯ СПИСКА КАРТ
    // ============================================

    useEffect(() => {
        const context = {};
        mapContext.current = context;

        setMaps([]);
        setActiveMap(null);
        setMapsError('');
        setMapsBusy(false);
        setMapsDropdownOpen(false);

        if (!campaignId) return;

        const socket = createMapSocket(campaignId);

        const current = () => mapContext.current === context;

        socket.on('maps:snapshot', data => {
            if (!current()) return;

            setMaps(data);
            setMapRefreshKey(value => value + 1);

            setActiveMap(previous => {
                // Не переключаем мастера с подготавливаемой карты
                // при обычном обновлении состояния через WebSocket.
                const stillExists = previous && data.find(
                    map => String(map.id) === String(previous.id)
                );

                if (stillExists) return stillExists;

                // При первом подключении открываем опубликованную карту.
                // Если публикации нет, мастер открывает первую доступную
                // карту только для подготовки.
                return data.find(map => map.is_active) ??
                    (isMaster ? data[0] ?? null : null);
            });

            setMapsError('');
        });

        // Изменились токены на любой карте этой кампании.
        // MapTokensLayer получает новый refreshKey и повторно
        // запрашивает токены через свой авторизованный API.
        // Сами данные токенов через WebSocket не передаются.
        socket.on('tokens:refresh', payload => {
            if (!current()) return;

            const changedMapId = Number(payload?.map_id);

            if (!Number.isSafeInteger(changedMapId) || changedMapId <= 0) {
                return;
            }

            setMapRefreshKey(value => value + 1);
        });

        socket.on('maps:error', message => {
            if (current()) setMapsError(message);
        });

        socket.on('connect_error', () => {
            if (current()) {
                setMapsError('Нет соединения с сервером карты');
            }
        });

        socket.on('disconnect', () => {
            if (current()) {
                setMapsError('Соединение с картой потеряно');
            }
        });

        socket.on('connect', () => {
            if (current()) setMapsError('');
        });

        socket.connect();

        return () => {
            if (current()) mapContext.current = null;

            socket.removeAllListeners();
            socket.disconnect();
        };
    }, [campaignId, isMaster]);

    // ============================================
    // ЗАГРУЗКА НОВОЙ КАРТЫ
    // ============================================

    const handleMapUpload = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';

        if (!file || !isMaster || !campaignId || mapsBusy) return;

        if (
            !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name) ||
            !file.type.startsWith('image/')
        ) {
            alert('Выберите изображение PNG, JPEG, WebP, GIF, BMP или AVIF.');
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            alert('Размер изображения не должен превышать 5 МБ.');
            return;
        }

        const name = window.prompt(
            'Название карты',
            file.name.replace(/\.[^.]+$/, '').slice(0, 100)
        );

        if (name === null) return;

        if (!name.trim() || name.trim().length > 100) {
            alert('Название должно содержать от 1 до 100 символов.');
            return;
        }

        const context = mapContext.current;

        setMapsBusy(true);
        setMapsError('');

        try {
            const form = new FormData();
            form.append('file', file);

            const { data: uploaded } = await api.post(
                '/upload?type=maps',
                form
            );

            if (mapContext.current !== context) return;

            const { data: map } = await api.post(mapsUrl, {
                name: name.trim(),
                background_image_path: uploaded.path,
                is_active: false
            });

            if (mapContext.current !== context) return;

            // Новая карта открывается мастеру,
            // но не публикуется игрокам.
            setMaps(prev => [map, ...prev]);
            setActiveMap(map);
            setMapsDropdownOpen(false);

        } catch (err) {
            if (mapContext.current === context) {
                setMapsError(
                    err.response?.data?.error ||
                    'Не удалось загрузить карту'
                );
            }
        } finally {
            if (mapContext.current === context) {
                setMapsBusy(false);
            }
        }
    };

    // ============================================
    // УДАЛЕНИЕ КАРТЫ
    // ============================================

    const handleMapDelete = async (map) => {
        if (!isMaster || !campaignId || mapsBusy) return;

        if (!window.confirm(
            `Удалить карту «${map.name}»? Это действие нельзя отменить.`
        )) {
            return;
        }

        const context = mapContext.current;

        setMapsBusy(true);
        setMapsError('');

        try {
            await api.delete(`${mapsUrl}/${map.id}`);

            if (mapContext.current !== context) return;

            const { data } = await api.get(mapsUrl);

            if (mapContext.current !== context) return;

            setMaps(data);

            setActiveMap(previous => {
                // Если удалена не открытая карта,
                // оставляем мастера на прежней карте.
                if (
                    previous &&
                    String(previous.id) !== String(map.id)
                ) {
                    return data.find(
                        item => String(item.id) === String(previous.id)
                    ) ??
                        data.find(item => item.is_active) ??
                        data[0] ??
                        null;
                }

                // Если удалена открытая карта,
                // показываем опубликованную или первую доступную.
                // Публикацию другой карты не меняем.
                return data.find(item => item.is_active) ??
                    data[0] ??
                    null;
            });

        } catch (err) {
            if (mapContext.current === context) {
                setMapsError(
                    err.response?.data?.error ||
                    'Не удалось удалить карту или обновить список карт'
                );
            }
        } finally {
            if (mapContext.current === context) {
                setMapsBusy(false);
            }
        }
    };

    // ============================================
    // ОТКРЫТИЕ КАРТЫ ДЛЯ МАСТЕРА
    // ============================================

    // Открытие карты не меняет её публикацию.
    const handleMapSelect = (map) => {
        if (!isMaster || mapsBusy) return;

        setActiveMap(map);
        setMapsDropdownOpen(false);
    };

    // ============================================
    // ПУБЛИКАЦИЯ / СНЯТИЕ ПУБЛИКАЦИИ
    // ============================================

    const handleMapActivate = async (map, isActive) => {
        if (!isMaster || mapsBusy) return;

        const context = mapContext.current;

        setMapsBusy(true);
        setMapsError('');

        try {
            const { data } = await api.patch(
                `${mapsUrl}/${map.id}/activate`,
                {
                    is_active: isActive
                }
            );

            if (mapContext.current !== context) return;

            setMaps(prev => prev.map(item => {
                if (String(item.id) === String(data.id)) {
                    return data;
                }

                // При публикации новой карты снимаем публикацию
                // с предыдущей. При снятии галочки другие карты
                // не изменяются.
                return isActive
                    ? { ...item, is_active: false }
                    : item;
            }));

        } catch (err) {
            if (mapContext.current === context) {
                setMapsError(
                    err.response?.data?.error ||
                    'Не удалось изменить публикацию карты'
                );
            }
        } finally {
            if (mapContext.current === context) {
                setMapsBusy(false);
            }
        }
    };

    const openMenu = (event, type) => {
        const rect = event.currentTarget.getBoundingClientRect();

        setMenuPosition({
            left: rect.right + 8,
            top: rect.top
        });

        setMapsDropdownOpen(
            type === 'maps' && !mapsDropdownOpen
        );

        setLayersDropdownOpen(
            type === 'layers' && !layersDropdownOpen
        );
    };

    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [sidebarTab, setSidebarTab] = useState('npcs');
    const [diceModalOpen, setDiceModalOpen] = useState(false);

    const [combat, setCombat] = useState(null);
    const [combatBusy, setCombatBusy] = useState(false);

    const [combatSetupOpen, setCombatSetupOpen] = useState(false);
    const [availableParticipants, setAvailableParticipants] = useState([]);
    const [selectedParticipants, setSelectedParticipants] = useState([]);

    const [timerModalOpen, setTimerModalOpen] = useState(false);
    const [timerName, setTimerName] = useState('');
    const [timerColor, setTimerColor] = useState('#d4a574');
    const [timerDuration, setTimerDuration] = useState(3);

    const combatUrl = `/campaigns/${campaignId}/combat`;

    const battleMode = combat?.active ?? false;
    const round = combat?.round ?? 0;

    const initiative = (combat?.participants ?? []).map(
        (participant, index) => ({
            ...participant,
            isCurrent: index === combat.currentTurnIndex
        })
    );

    useEffect(() => {
        let cancelled = false;

        setCombat(null);
        setTrackerVisible(false);

        if (campaignId) {
            api.get(combatUrl)
                .then(({ data }) => {
                    if (!cancelled) {
                        setCombat(data);
                        setTrackerVisible(data.active);
                    }
                })
                .catch(err => {
                    console.error('Ошибка загрузки боя:', err);
                });
        }

        return () => {
            cancelled = true;
        };
    }, [campaignId]);

    const executeCombatAction = async (action) => {
        if (combatBusy) return false;

        setCombatBusy(true);

        try {
            const { data } = await action();
            setCombat(data);

            return true;

        } catch (err) {
            console.error(err);

            alert(
                err.response?.data?.error ||
                'Не удалось выполнить действие.'
            );

            return false;

        } finally {
            setCombatBusy(false);
        }
    };

    const handleBattleToggle = async () => {
        if (combatBusy) return;

        if (battleMode) {
            if (!window.confirm('Завершить текущий бой?')) {
                return;
            }

            const success = await executeCombatAction(
                () => api.post(`${combatUrl}/end`)
            );

            if (success) {
                setTrackerVisible(false);
            }

            return;
        }

        setCombatBusy(true);

        try {
            const { data } = await api.get(
                `${combatUrl}/available-participants`
            );

            setAvailableParticipants(data);
            setSelectedParticipants([]);
            setCombatSetupOpen(true);

        } catch (err) {
            console.error(err);
            alert('Не удалось загрузить участников боя.');

        } finally {
            setCombatBusy(false);
        }
    };

    const handleAddParticipant = (participant) => {
        setSelectedParticipants(prev => [
            ...prev,
            {
                ...participant,
                localId: crypto.randomUUID(),
                initiative: 0
            }
        ]);
    };

    const handleRemoveParticipant = (localId) => {
        setSelectedParticipants(prev =>
            prev.filter(p => p.localId !== localId)
        );
    };

    const handleSetupInitiative = (localId, value) => {
        setSelectedParticipants(prev =>
            prev.map(p =>
                p.localId === localId
                    ? { ...p, initiative: value }
                    : p
            )
        );
    };

    const handleStartCombat = async () => {
        if (!selectedParticipants.length) return;

        const participants = selectedParticipants.map(p => ({
            sourceId: p.sourceId,
            sourceType: p.sourceType,
            initiative: Number(p.initiative)
        }));

        if (participants.some(p =>
            !Number.isSafeInteger(p.initiative)
        )) {
            alert('Инициатива должна быть целым числом.');
            return;
        }

        const success = await executeCombatAction(
            () => api.post(`${combatUrl}/start`, {
                participants
            })
        );

        if (success) {
            setCombatSetupOpen(false);
            setTrackerVisible(true);
        }
    };

    const handleNextTurn = () => {
        return executeCombatAction(
            () => api.post(`${combatUrl}/next-turn`)
        );
    };

    const handleInitiativeChange = async (participantId, value) => {
        const initiative = Number(value);

        if (
            String(value).trim() === '' ||
            !Number.isSafeInteger(initiative)
        ) {
            alert('Инициатива должна быть целым числом.');
            return;
        }

        await executeCombatAction(
            () => api.patch(`${combatUrl}/initiative`, {
                participantId,
                initiative
            })
        );
    };

    const handleAddTimer = async () => {
        const remainingTurns = Number(timerDuration);

        if (
            !timerName.trim() ||
            !Number.isSafeInteger(remainingTurns) ||
            remainingTurns < 1
        ) {
            alert('Укажи название и длительность таймера.');
            return;
        }

        const success = await executeCombatAction(
            () => api.post(`${combatUrl}/timers`, {
                name: timerName,
                color: timerColor,
                remainingTurns
            })
        );

        if (success) {
            setTimerModalOpen(false);
            setTimerName('');
            setTimerDuration(3);
        }
    };

    const tools = [
        {
            id: 'battle',
            icon: ICONS.battle,
            label: 'Режим боя',
            active: battleMode,
            onClick: handleBattleToggle
        },
        {
            id: 'dice',
            icon: ICONS.dice,
            label: 'Бросок кубиков',
            onClick: () => setDiceModalOpen(true)
        },
        {
            id: 'upload',
            icon: ICONS.upload,
            label: 'Загрузить карту',
            onClick: () => fileInput.current?.click(),
            disabled: !isMaster || mapsBusy || !campaignId
        },
        {
            id: 'token',
            icon: ICONS.token,
            label: 'Добавить токен',
            active: activeTool === 'token',
            onClick: () => setActiveTool(
                activeTool === 'token' ? 'select' : 'token'
            )
        },
        {
            id: 'fog',
            icon: ICONS.fog,
            label: 'Туман войны',
            active: activeTool === 'fog',
            onClick: () => setActiveTool(
                activeTool === 'fog' ? 'select' : 'fog'
            )
        },
        {
            id: 'brush',
            icon: ICONS.brush,
            label: 'Кисть',
            active: activeTool === 'brush',
            onClick: () => setActiveTool(
                activeTool === 'brush' ? 'select' : 'brush'
            )
        },
    ];

    const layers = [
        { id: 'bg', label: 'Фон' },
        { id: 'master', label: 'Слой мастера' },
        { id: 'tokens', label: 'Слой токенов' },
    ];

    const sidebarTabs = [
        { id: 'npcs', label: 'НПС', items: [] },
        { id: 'mps', label: 'МПС', items: [] },
        { id: 'locations', label: 'Локации', items: [] },
        { id: 'creatures', label: 'Бестиарий', items: [] },
        { id: 'items', label: 'Предметы', items: [] },
    ];

    const scrollbarStyles = `
  .sidebar-scroll {
    scrollbar-width: thin;
    scrollbar-color: rgba(212, 197, 176, 0.3) transparent;
  }
  .sidebar-scroll::-webkit-scrollbar {
    width: 4px;
    height: 4px;
  }
  .sidebar-scroll::-webkit-scrollbar-track {
    background: transparent;
  }
  .sidebar-scroll::-webkit-scrollbar-thumb {
    background: rgba(212, 197, 176, 0.3);
    border-radius: 4px;
  }
  .sidebar-scroll::-webkit-scrollbar-thumb:hover {
    background: rgba(212, 197, 176, 0.6);
  }
`;

    return (
        <div style={{
            display: 'flex',
            height: 'calc(100vh - 121px)',
            minHeight: '500px',
            position: 'relative'
        }}>
            <style>{scrollbarStyles}</style>

            <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif"
                onChange={handleMapUpload}
                style={{ display: 'none' }}
            />

            {/* ЛЕВАЯ ПАНЕЛЬ ИНСТРУМЕНТОВ */}
            <div className="workspace-scroll" style={{
                width: '64px',
                background: 'var(--panel-dark)',
                borderRight: '2px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                padding: '0.75rem 0',
                gap: '0.5rem',
                flexShrink: 0,
                minHeight: 0,
                overflowY: 'auto',
                overflowX: 'hidden',
                position: 'relative',
                zIndex: 30
            }}>

                {/* Кнопка переключения карт */}
                <div style={{
                    position: 'relative',
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'center'
                }}>
                    <button
                        onClick={event => openMenu(event, 'maps')}
                        title={`Карта: ${activeMap?.name ?? 'Нет карты'}`}
                        style={{
                            width: '48px',
                            height: '48px',
                            flexShrink: 0,
                            borderRadius: '8px',
                            border: mapsDropdownOpen
                                ? '2px solid var(--accent)'
                                : '1px solid var(--border)',
                            background: mapsDropdownOpen
                                ? 'rgba(139, 90, 43, 0.3)'
                                : 'transparent',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#d4c5b0'
                        }}
                    >
                        <Icon path={ICONS.map} />
                    </button>

                    {mapsDropdownOpen && (
                        <div style={{
                            position: 'fixed',
                            left: menuPosition.left,
                            top: menuPosition.top,
                            maxHeight: `calc(100vh - ${menuPosition.top}px - 8px)`,
                            overflowY: 'auto',
                            background: 'var(--panel-dark)',
                            border: '1px solid var(--border)',
                            borderRadius: '6px',
                            padding: '0.5rem',
                            minWidth: '220px',
                            zIndex: 100,
                            boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                        }}>
                            <div style={{
                                fontSize: '0.75rem',
                                color: 'var(--text-light)',
                                marginBottom: '0.5rem',
                                textTransform: 'uppercase',
                                letterSpacing: '0.05em'
                            }}>
                                Карты кампании
                            </div>

                            {maps.length === 0 && (
                                <div style={{
                                    color: '#d4c5b0',
                                    fontSize: '0.85rem'
                                }}>
                                    {mapsBusy
                                        ? 'Загрузка...'
                                        : isMaster
                                            ? 'Нет карт'
                                            : 'Нет активной карты'}
                                </div>
                            )}

                            {maps.map(map => (
                                <div
                                    key={map.id}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.35rem',
                                        marginBottom: '0.25rem',
                                        borderRadius: '4px',
                                        border: activeMap?.id === map.id
                                            ? '1px solid var(--accent)'
                                            : '1px solid transparent',
                                        background: activeMap?.id === map.id
                                            ? 'rgba(139, 90, 43, 0.2)'
                                            : 'transparent'
                                    }}
                                >
                                    {/* Название открывает карту мастеру,
                                        но не публикует её. */}
                                    <button
                                        type="button"
                                        onClick={() => handleMapSelect(map)}
                                        disabled={mapsBusy || !isMaster}
                                        aria-current={
                                            activeMap?.id === map.id
                                                ? 'true'
                                                : undefined
                                        }
                                        title="Открыть карту для подготовки (не меняет видимость для игроков)"
                                        style={{
                                            flex: 1,
                                            minWidth: 0,
                                            padding: '0.5rem',
                                            border: 'none',
                                            background: 'transparent',
                                            color: '#d4c5b0',
                                            cursor: mapsBusy ? 'default' : 'pointer',
                                            textAlign: 'left',
                                            fontFamily: 'inherit',
                                            fontSize: '0.9rem',
                                            overflowWrap: 'anywhere'
                                        }}
                                    >
                                        {map.name}
                                    </button>

                                    {/* Галочка отдельно управляет публикацией. */}
                                    {isMaster && (
                                        <label
                                            title={map.is_active
                                                ? 'Карта опубликована для игроков'
                                                : 'Опубликовать карту для игроков'}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                flexShrink: 0,
                                                width: '30px',
                                                cursor: mapsBusy ? 'default' : 'pointer'
                                            }}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={Boolean(map.is_active)}
                                                disabled={mapsBusy}
                                                aria-label={`${map.is_active
                                                    ? 'Снять публикацию'
                                                    : 'Опубликовать'} карты «${map.name}»`}
                                                onChange={event => handleMapActivate(
                                                    map,
                                                    event.target.checked
                                                )}
                                                style={{
                                                    width: '16px',
                                                    height: '16px',
                                                    accentColor: 'var(--accent)',
                                                    cursor: mapsBusy
                                                        ? 'default'
                                                        : 'pointer'
                                                }}
                                            />
                                        </label>
                                    )}

                                    {isMaster && (
                                        <button
                                            type="button"
                                            title={`Удалить карту «${map.name}»`}
                                            aria-label={`Удалить карту «${map.name}»`}
                                            disabled={mapsBusy}
                                            onClick={() => handleMapDelete(map)}
                                            style={{
                                                flexShrink: 0,
                                                width: '30px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                padding: 0,
                                                border: 'none',
                                                background: 'transparent',
                                                cursor: mapsBusy ? 'default' : 'pointer'
                                            }}
                                        >
                                            <Icon
                                                size={16}
                                                path={
                                                    <>
                                                        <path d="M3 6h18M8 6V4h8v2M5 6l1 14h12l1-14M10 10v6M14 10v6" />
                                                    </>
                                                }
                                            />
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div style={{
                    width: '40px',
                    height: '1px',
                    flexShrink: 0,
                    background: 'var(--border)',
                    margin: '0.25rem 0'
                }} />

                {/* Основные инструменты */}
                {tools.map(tool => (
                    <button
                        key={tool.id}
                        onClick={tool.onClick}
                        disabled={tool.disabled}
                        title={tool.label}
                        style={{
                            width: '48px',
                            height: '48px',
                            borderRadius: '8px',
                            border: tool.active
                                ? '2px solid var(--accent)'
                                : '1px solid var(--border)',
                            background: tool.active
                                ? 'rgba(139, 90, 43, 0.3)'
                                : 'transparent',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: tool.active ? '#fff' : '#d4c5b0',
                            transition: 'all 0.2s'
                        }}
                    >
                        <Icon path={tool.icon} />
                    </button>
                ))}

                <div style={{
                    width: '40px',
                    height: '1px',
                    background: 'var(--border)',
                    margin: '0.25rem 0'
                }} />

                {/* Кнопка слоёв */}
                <div style={{
                    position: 'relative',
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'center'
                }}>
                    <button
                        onClick={event => openMenu(event, 'layers')}
                        title={`Слой: ${layers.find(l => l.id === activeLayer)?.label}`}
                        style={{
                            width: '48px',
                            height: '48px',
                            borderRadius: '8px',
                            border: layersDropdownOpen || activeLayer !== 'bg'
                                ? '2px solid var(--accent)'
                                : '1px solid var(--border)',
                            background: layersDropdownOpen
                                ? 'rgba(139, 90, 43, 0.3)'
                                : 'transparent',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: layersDropdownOpen ? '#fff' : '#d4c5b0'
                        }}
                    >
                        <Icon path={ICONS.layers} />
                    </button>

                    {layersDropdownOpen && (
                        <div style={{
                            position: 'fixed',
                            left: menuPosition.left,
                            top: menuPosition.top,
                            maxHeight: `calc(100vh - ${menuPosition.top}px - 8px)`,
                            overflowY: 'auto',
                            background: 'var(--panel-dark)',
                            border: '1px solid var(--border)',
                            borderRadius: '6px',
                            padding: '0.5rem',
                            minWidth: '200px',
                            zIndex: 100,
                            boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                        }}>
                            <div style={{
                                fontSize: '0.75rem',
                                opacity: 0.7,
                                marginBottom: '0.5rem',
                                textTransform: 'uppercase',
                                letterSpacing: '0.05em'
                            }}>
                                Слои карты
                            </div>

                            {layers.map(layer => (
                                <button
                                    key={layer.id}
                                    onClick={() => {
                                        setActiveLayer(layer.id);
                                        setLayersDropdownOpen(false);
                                    }}
                                    style={{
                                        display: 'block',
                                        width: '100%',
                                        padding: '0.5rem',
                                        marginBottom: '0.25rem',
                                        borderRadius: '4px',
                                        border: activeLayer === layer.id
                                            ? '1px solid var(--accent)'
                                            : '1px solid transparent',
                                        background: activeLayer === layer.id
                                            ? 'rgba(139, 90, 43, 0.2)'
                                            : 'transparent',
                                        color: '#d4c5b0',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        fontFamily: 'inherit',
                                        fontSize: '0.9rem'
                                    }}
                                >
                                    {layer.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Дополнительные кнопки боя */}
                {battleMode && (
                    <>
                        <div style={{
                            width: '40px',
                            height: '1px',
                            background: 'var(--border)',
                            margin: '0.25rem 0'
                        }} />

                        <button
                            title="Завершить ход"
                            onClick={handleNextTurn}
                            disabled={combatBusy}
                            style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '8px',
                                border: '1px solid var(--border)',
                                background: '#2e7d32',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: 'white'
                            }}
                        >
                            <Icon path={ICONS.finishTurn} color="white" />
                        </button>

                        <button
                            title="Добавить таймер"
                            onClick={() => setTimerModalOpen(true)}
                            disabled={combatBusy}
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
                            <Icon path={ICONS.timer} />
                        </button>
                    </>
                )}

                {/* Кнопка сворачивания правой панели */}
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
                        path={sidebarOpen ? ICONS.chevronRight : ICONS.chevronLeft}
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
                <div
                    ref={viewportRef}
                    onPointerDownCapture={startPan}
                    onPointerMove={movePan}
                    onPointerUp={stopPan}
                    onPointerCancel={stopPan}
                    onLostPointerCapture={stopPan}
                    onDoubleClick={togglePan}
                    style={{
                        position: 'absolute',
                        inset: 0,
                        overflow: 'hidden',
                        background: 'var(--panel-dark)',
                        cursor: panning
                            ? 'grabbing'
                            : panMode
                                ? 'grab'
                                : undefined,
                        userSelect: 'none'
                    }}
                >
                    <div style={{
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
                            backgroundImage: activeMap?.background_image_path
                                ? `url("${new URL(activeMap.background_image_path, api.defaults.baseURL).href}")`
                                : 'none',
                            backgroundColor: 'var(--panel-dark)',
                            backgroundSize: '100% 100%',
                            backgroundPosition: 'center',
                            filter: 'brightness(0.85)'
                        }} />

                        {activeMap && activeLayer === 'master' && (
                            <div style={{
                                position: 'absolute',
                                inset: 0,
                                background: 'repeating-linear-gradient(45deg, transparent, transparent 20px, rgba(139, 0, 0, 0.1) 20px, rgba(139, 0, 0, 0.1) 40px)',
                                pointerEvents: 'none'
                            }} />
                        )}

                        <MapTokensLayer
                            map={activeMap}
                            worldId={worldId}
                            activeTool={activeTool}
                            activeLayer={activeLayer}
                            isMaster={isMaster}
                            panMode={panMode}
                            viewportElement={viewportRef.current}
                            refreshKey={mapRefreshKey}
                        />
                        {activeMap && (
                            <MapDrawingLayer
                                map={activeMap}
                                campaignId={campaignId}
                                activeTool={activeTool}
                                activeLayer={activeLayer}
                                isMaster={isMaster}
                                onSaved={data => {
                                    setActiveMap(current => current ? {
                                        ...current,
                                        drawing_layer: data?.drawing_layer ?? current.drawing_layer,
                                        master_layer: data?.master_layer ?? current.master_layer,
                                        fog_of_war: data?.fog_of_war ?? current.fog_of_war
                                    } : current);
                                }}
                            />
                        )}
                    </div>
                </div>

                {!activeMap && (
                    <div style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--text-light)',
                        pointerEvents: 'none'
                    }}>
                        {mapsBusy
                            ? 'Загрузка карты...'
                            : isMaster
                                ? 'Загрузите карту'
                                : 'Мастер ещё не активировал карту'}
                    </div>
                )}

                {mapsError && (
                    <div
                        role="alert"
                        style={{
                            position: 'absolute',
                            top: '4rem',
                            left: '1rem',
                            right: '1rem',
                            padding: '0.5rem',
                            background: 'var(--panel-dark)',
                            color: '#ffb4a9',
                            zIndex: 11
                        }}
                    >
                        {mapsError}
                    </div>
                )}

                {/* Индикаторы вверху карты */}
                <div style={{
                    position: 'absolute',
                    top: '1rem',
                    left: '1rem',
                    display: 'flex',
                    gap: '0.5rem',
                    zIndex: 10
                }}>
                    {battleMode && (
                        <div style={{
                            background: '#8b0000',
                            color: 'white',
                            padding: '0.4rem 0.8rem',
                            borderRadius: '6px',
                            fontSize: '0.85rem',
                            fontWeight: 'bold',
                            fontFamily: "'PT Serif', serif"
                        }}>
                            БОЙ • Раунд {round}
                        </div>
                    )}

                    <div style={{
                        background: 'var(--panel-dark)',
                        color: '#d4c5b0',
                        padding: '0.4rem 0.8rem',
                        borderRadius: '6px',
                        fontSize: '0.85rem',
                        border: '1px solid var(--border)'
                    }}>
                        {activeMap?.name ?? 'Нет карты'} • Слой: {layers.find(l => l.id === activeLayer)?.label}
                    </div>
                </div>

                {/* Трекер инициативы */}
                {battleMode && (
                    <div className="workspace-scroll" style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        background: 'var(--panel-dark)',
                        borderTop: '2px solid var(--border)',
                        zIndex: 10,
                        maxHeight: '40%',
                        overflowY: 'auto'
                    }}>
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '0.5rem 1rem',
                            borderBottom: trackerVisible
                                ? '1px solid var(--border)'
                                : 'none',
                        }}>
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '1rem'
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
                            </div>

                            <div style={{
                                display: 'flex',
                                gap: '0.5rem'
                            }}>
                                <button
                                    onClick={handleNextTurn}
                                    disabled={combatBusy}
                                    style={{
                                        padding: '0.3rem 0.75rem',
                                        borderRadius: '4px',
                                        border: '1px solid var(--border)',
                                        background: 'transparent',
                                        color: '#d4c5b0',
                                        cursor: 'pointer',
                                        fontFamily: 'inherit',
                                        fontSize: '0.85rem'
                                    }}
                                >
                                    След. ход
                                </button>

                                <button
                                    onClick={() => setTrackerVisible(prev => !prev)}
                                    title={trackerVisible
                                        ? 'Свернуть трекер'
                                        : 'Развернуть трекер'}
                                    aria-expanded={trackerVisible}
                                    style={{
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
                        </div>

                        {trackerVisible && (
                            <>
                                <div className="workspace-scroll" style={{
                                    display: 'flex',
                                    gap: '0.5rem',
                                    padding: '0.5rem 1rem',
                                    overflowX: 'auto'
                                }}>
                                    {initiative.map(p => (
                                        <div
                                            key={p.id}
                                            style={{
                                                minWidth: '190px',
                                                flexShrink: 0,
                                                padding: '0.5rem',
                                                borderRadius: '6px',
                                                border: p.isCurrent
                                                    ? '2px solid var(--accent)'
                                                    : '1px solid var(--border)',
                                                background: p.isCurrent
                                                    ? 'rgba(139, 90, 43, 0.3)'
                                                    : 'var(--panel-medium)',
                                                position: 'relative'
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

                                            <div style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'baseline',
                                                gap: '0.5rem',
                                                marginBottom: '0.25rem'
                                            }}>
                                                <strong style={{
                                                    fontSize: '0.9rem',
                                                    color: '#d4c5b0',
                                                    flex: 1,
                                                    minWidth: 0,
                                                    overflowWrap: 'break-word',
                                                    wordBreak: 'normal'
                                                }}>
                                                    {p.name}
                                                </strong>

                                                <input
                                                    key={`${p.id}-${p.initiative}`}
                                                    type="number"
                                                    step="1"
                                                    title="Инициатива"
                                                    defaultValue={p.initiative}
                                                    disabled={combatBusy}
                                                    onBlur={e => {
                                                        if (e.target.value !== String(p.initiative)) {
                                                            handleInitiativeChange(
                                                                p.id,
                                                                e.target.value
                                                            );
                                                        }
                                                    }}
                                                    onKeyDown={e => {
                                                        if (e.key === 'Enter') {
                                                            e.currentTarget.blur();
                                                        }
                                                    }}
                                                    style={{
                                                        width: '48px',
                                                        minWidth: 0,
                                                        boxSizing: 'border-box',
                                                        flexShrink: 0,
                                                        padding: '0.25rem',
                                                        fontSize: '0.75rem',
                                                        color: '#d4c5b0',
                                                        background: 'transparent',
                                                        border: '1px solid var(--border)',
                                                        borderRadius: '4px',
                                                        textAlign: 'center',
                                                        fontFamily: 'inherit'
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Таймеры боя */}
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
                                                    fontSize: '0.85rem'
                                                }}
                                            >
                                                <Icon
                                                    path={ICONS.timer}
                                                    size={16}
                                                    color={timer.color}
                                                />

                                                <span style={{ color: '#d4c5b0' }}>
                                                    {timer.name}
                                                </span>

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

            {/* ПРАВАЯ БОКОВАЯ ПАНЕЛЬ */}
            {sidebarOpen && (
                <div style={{
                    width: '33%',
                    minWidth: '320px',
                    background: 'var(--panel-dark)',
                    borderLeft: '2px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    flexShrink: 0,
                    zIndex: 10
                }}>
                    {/* Вкладки */}
                    <div style={{
                        display: 'flex',
                        borderBottom: '2px solid var(--border)',
                        background: 'rgba(0,0,0,0.2)'
                    }}>
                        {sidebarTabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setSidebarTab(tab.id)}
                                style={{
                                    flex: 1,
                                    padding: '0.9rem 0.5rem',
                                    background: sidebarTab === tab.id
                                        ? 'var(--panel-medium)'
                                        : 'transparent',
                                    border: 'none',
                                    borderBottom: sidebarTab === tab.id
                                        ? '3px solid var(--accent)'
                                        : 'none',
                                    color: sidebarTab === tab.id
                                        ? '#fff'
                                        : '#d4c5b0',
                                    cursor: 'pointer',
                                    fontFamily: 'inherit',
                                    fontSize: '0.95rem'
                                }}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div
                        className="sidebar-scroll"
                        style={{
                            flex: 1,
                            overflowY: 'auto',
                            padding: '0.75rem',
                            minWidth: 0
                        }}
                    >
                        {isMaster && (
                            <>
                                {sidebarTab === 'npcs' && (
                                    <NpcsList
                                        key={worldId}
                                        worldId={worldId}
                                        isMaster={isMaster}
                                        compact
                                    />
                                )}

                                {sidebarTab === 'mps' && (
                                    <CharactersList
                                        key={worldId}
                                        worldId={worldId}
                                        isMaster={isMaster}
                                        characterType="mpc"
                                        compact
                                    />
                                )}

                                {sidebarTab === 'locations' && (
                                    <LocationsList
                                        key={worldId}
                                        worldId={worldId}
                                        isMaster={isMaster}
                                        compact
                                    />
                                )}

                                {sidebarTab === 'creatures' && (
                                    <BestiaryList
                                        key={worldId}
                                        worldId={worldId}
                                        isMaster={isMaster}
                                        compact
                                    />
                                )}

                                {sidebarTab === 'items' && (
                                    <ItemsList
                                        key={worldId}
                                        worldId={worldId}
                                        isMaster={isMaster}
                                        compact
                                    />
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* МОДАЛКА КУБИКОВ */}
            {diceModalOpen && (
                <DiceModal
                    onClose={() => setDiceModalOpen(false)}
                />
            )}

            {combatSetupOpen && (
                <CombatSetupModal
                    available={availableParticipants}
                    selected={selectedParticipants}
                    onAdd={handleAddParticipant}
                    onRemove={handleRemoveParticipant}
                    onInitiativeChange={handleSetupInitiative}
                    onStart={handleStartCombat}
                    onClose={() => setCombatSetupOpen(false)}
                    busy={combatBusy}
                />
            )}

            {timerModalOpen && (
                <CombatTimerModal
                    name={timerName}
                    color={timerColor}
                    duration={timerDuration}
                    onNameChange={setTimerName}
                    onColorChange={setTimerColor}
                    onDurationChange={setTimerDuration}
                    onAdd={handleAddTimer}
                    onClose={() => setTimerModalOpen(false)}
                    busy={combatBusy}
                />
            )}
        </div>
    );
}
