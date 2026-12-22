
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../services/api.js';

// ============================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ============================================

function getTokenImage(path) {
    if (!path) return null;

    if (/^https?:\/\//i.test(path)) return path;

    return new URL(path, api.defaults.baseURL).href;
}

function normalizeToken(token) {
    return {
        ...token,
        x: Number(token.x),
        y: Number(token.y),
        size: Number(token.size),
        rotation: Number(token.rotation ?? 0),
        version: Number(token.version),
        is_visible_to_players: Boolean(token.is_visible_to_players)
    };
}

function getEntityKey(type, id) {
    return `${type}:${id}`;
}

// ============================================
// КОМПОНЕНТ
// ============================================

export default function MapTokensLayer({
    map,
    worldId,
    activeTool,
    activeLayer,
    isMaster,
    panMode = false,
    viewportElement,
    refreshKey = 0
}) {
    const [tokens, setTokens] = useState([]);
    const [selectedTokenId, setSelectedTokenId] = useState(null);
    const [hoveredTokenId, setHoveredTokenId] = useState(null);

    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);

    const [error, setError] = useState('');
    const [portalTarget, setPortalTarget] = useState(null);

    const [labelDraft, setLabelDraft] = useState('');
    const [sizeDraft, setSizeDraft] = useState('40');

    // Списки игровых объектов
    const [characters, setCharacters] = useState([]);
    const [npcs, setNpcs] = useState([]);
    const [creatures, setCreatures] = useState([]);

    const [entitiesLoading, setEntitiesLoading] = useState(false);
    const [selectedEntity, setSelectedEntity] = useState('');

    const fileInputRef = useRef(null);
    const layerRef = useRef(null);
    const dragRef = useRef(null);
    const movedRef = useRef(false);
    const requestRef = useRef(0);

    const selectedToken = tokens.find(
        token => String(token.id) === String(selectedTokenId)
    ) ?? null;

    // Токены видны на слое мастера как ориентиры.
    // Редактирование остаётся доступным только на слое токенов.
    const isTokenEditingLayer = activeLayer === 'tokens';
    const isMasterReferenceLayer = activeLayer === 'master';
    const shouldShowTokens =
        isTokenEditingLayer || isMasterReferenceLayer;

    const endpoint = map?.id
        ? `/maps/${map.id}/tokens`
        : null;

    // ========================================
    // PORTAL
    // ========================================

    useEffect(() => {
        setPortalTarget(viewportElement ?? null);
    }, [viewportElement]);

    // ========================================
    // ПЕРЕКЛЮЧЕНИЕ СЛОЯ
    // ========================================

    useEffect(() => {
        if (!isTokenEditingLayer) {
            setSelectedTokenId(null);
            dragRef.current = null;
            movedRef.current = false;
        }
    }, [isTokenEditingLayer]);

    // ========================================
    // ЗАГРУЗКА ТОКЕНОВ
    // ========================================

    const loadTokens = useCallback(async () => {
        if (!endpoint || !isMaster) {
            setTokens([]);
            setSelectedTokenId(null);
            return;
        }

        const requestId = ++requestRef.current;

        setLoading(true);
        setError('');

        try {
            const { data } = await api.get(endpoint);

            if (requestId !== requestRef.current) return;

            const nextTokens = (data.tokens ?? []).map(normalizeToken);

            setTokens(nextTokens);

            setSelectedTokenId(current =>
                nextTokens.some(
                    token => String(token.id) === String(current)
                ) ? current : null
            );

        } catch (err) {
            if (requestId !== requestRef.current) return;

            setTokens([]);
            setSelectedTokenId(null);

            setError(
                err.response?.data?.error ||
                'Не удалось загрузить токены карты'
            );

        } finally {
            if (requestId === requestRef.current) {
                setLoading(false);
            }
        }
    }, [endpoint, isMaster]);

    useEffect(() => {
        setTokens([]);
        setSelectedTokenId(null);
        setError('');

        dragRef.current = null;
        movedRef.current = false;

        void loadTokens();

        return () => {
            requestRef.current++;
        };
    }, [loadTokens]);

    useEffect(() => {
        if (refreshKey > 0) {
            void loadTokens();
        }
    }, [refreshKey, loadTokens]);

    // ========================================
    // ЗАГРУЗКА ИГРОВЫХ ОБЪЕКТОВ
    // ========================================

    useEffect(() => {
        if (!worldId || !isMaster) {
            setCharacters([]);
            setNpcs([]);
            setCreatures([]);
            return;
        }

        let cancelled = false;

        async function loadEntities() {
            setEntitiesLoading(true);

            try {
                const results = await Promise.all([
                    api.get(`/worlds/${worldId}/characters`),
                    api.get(`/worlds/${worldId}/npcs`),
                    api.get(`/worlds/${worldId}/creatures`)
                ]);

                if (cancelled) return;

                setCharacters(
                    Array.isArray(results[0].data)
                        ? results[0].data
                        : []
                );

                setNpcs(
                    Array.isArray(results[1].data)
                        ? results[1].data
                        : []
                );

                
                setCreatures(
                    Array.isArray(results[2].data)
                        ? results[2].data
                        : []
                );

            } catch (err) {
                if (!cancelled) {
                    console.error(
                        'Ошибка загрузки объектов для токенов:',
                        err
                    );

                    setError(
                        'Не удалось загрузить список персонажей и существ'
                    );
                }

            } finally {
                if (!cancelled) {
                    setEntitiesLoading(false);
                }
            }
        }

        void loadEntities();

        return () => {
            cancelled = true;
        };
    }, [worldId, isMaster]);

    // ========================================
    // ЗАКРЫТИЕ НАСТРОЕК ТОКЕНА
    // ========================================

    useEffect(() => {
        if (!selectedToken) return;

        const handleKeyDown = event => {
            if (event.key === 'Escape') {
                setSelectedTokenId(null);
            }
        };

        window.addEventListener('keydown', handleKeyDown);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [selectedTokenId, selectedToken]);

    // ========================================
    // ВЫБРАННЫЙ ТОКЕН
    // ========================================

    useEffect(() => {
        if (!selectedToken) {
            setLabelDraft('');
            setSizeDraft('40');
            setSelectedEntity('');
            return;
        }

        setLabelDraft(selectedToken.label ?? '');
        setSizeDraft(String(selectedToken.size ?? 40));

        let entity = '';

        if (selectedToken.character_id) {
            entity = getEntityKey(
                'character',
                selectedToken.character_id
            );
        } else if (selectedToken.npc_id) {
            entity = getEntityKey(
                'npc',
                selectedToken.npc_id
            );
        } else if (selectedToken.creature_id) {
            entity = getEntityKey(
                'creature',
                selectedToken.creature_id
            );
        }

        setSelectedEntity(entity);

    }, [
        selectedTokenId,
        selectedToken?.label,
        selectedToken?.size,
        selectedToken?.character_id,
        selectedToken?.npc_id,
        selectedToken?.creature_id
    ]);

    // ========================================
    // КООРДИНАТЫ
    // ========================================

    const getCoordinates = useCallback(event => {
        const rect = layerRef.current?.getBoundingClientRect();

        if (!rect || !rect.width || !rect.height) return null;

        const x = ((event.clientX - rect.left) / rect.width) * 100;
        const y = ((event.clientY - rect.top) / rect.height) * 100;

        return {
            x: Math.max(0, Math.min(100, Number(x.toFixed(2)))),
            y: Math.max(0, Math.min(100, Number(y.toFixed(2))))
        };
    }, []);

    // ========================================
    // СОЗДАНИЕ ТОКЕНА
    // ========================================

    const createToken = async event => {
        if (
            !endpoint ||
            !isMaster ||
            !isTokenEditingLayer ||
            activeTool !== 'token' ||
            panMode
        ) return;

        if (event.target.closest?.('[data-token-id]')) return;

        const position = getCoordinates(event);

        if (!position) return;

        setSaving(true);
        setError('');

        try {
            const { data } = await api.post(endpoint, {
                ...position,
                size: 40,
                rotation: 0,
                label: 'Новый токен',
                is_visible_to_players: false
            });

            const token = normalizeToken(data.token);

            setTokens(current => [...current, token]);
            setSelectedTokenId(token.id);

        } catch (err) {
            setError(
                err.response?.data?.error ||
                'Не удалось создать токен'
            );

        } finally {
            setSaving(false);
        }
    };

    // ========================================
    // ПЕРЕМЕЩЕНИЕ ТОКЕНА
    // ========================================

    const handlePointerDown = event => {
        if (
            !isMaster ||
            !isTokenEditingLayer ||
            event.button !== 0
        ) return;

        const tokenElement = event.target.closest?.('[data-token-id]');

        if (!tokenElement) return;

        const tokenId = tokenElement.dataset.tokenId;

        const token = tokens.find(
            item => String(item.id) === tokenId
        );

        if (!token) return;

        event.preventDefault();
        event.stopPropagation();

        // В инструментах, отличных от выбора/токена,
        // обычный клик открывает настройки без перетаскивания.
        if (activeTool !== 'select' && activeTool !== 'token') {
            setSelectedTokenId(token.id);
            return;
        }

        // Не открываем настройки в начале жеста:
        // пользователь может намереваться перетащить токен.
        setSelectedTokenId(null);
        movedRef.current = false;

        dragRef.current = {
            pointerId: event.pointerId,
            tokenId: token.id,
            version: token.version,
            startX: event.clientX,
            startY: event.clientY,
            x: token.x,
            y: token.y
        };

        layerRef.current?.setPointerCapture?.(event.pointerId);
    };

    const handlePointerMove = event => {
        const drag = dragRef.current;

        if (!drag || drag.pointerId !== event.pointerId) return;

        const deltaX = event.clientX - drag.startX;
        const deltaY = event.clientY - drag.startY;

        if (Math.abs(deltaX) + Math.abs(deltaY) > 2) {
            movedRef.current = true;
        }

        const position = getCoordinates(event);

        if (!position) return;

        drag.x = position.x;
        drag.y = position.y;

        setTokens(current => current.map(token =>
            String(token.id) === String(drag.tokenId)
                ? { ...token, ...position }
                : token
        ));
    };

    const handlePointerUp = async event => {
        const drag = dragRef.current;

        if (!drag || drag.pointerId !== event.pointerId) return;

        dragRef.current = null;

        if (layerRef.current?.hasPointerCapture(event.pointerId)) {
            layerRef.current.releasePointerCapture(event.pointerId);
        }

        // Если мышь почти не двигалась — это обычный клик:
        // открываем настройки только после отпускания кнопки.
        if (!movedRef.current) {
            if (event.type !== 'pointercancel') {
                setSelectedTokenId(drag.tokenId);
            }
            return;
        }

        // При настоящем перетаскивании модалка не открывается.
        const token = tokens.find(
            item => String(item.id) === String(drag.tokenId)
        );

        if (!token || !endpoint) return;

        setSaving(true);
        setError('');

        try {
            const { data } = await api.patch(
                `${endpoint}/${token.id}`,
                {
                    x: drag.x,
                    y: drag.y,
                    version: drag.version
                }
            );

            const updated = normalizeToken(data.token);

            setTokens(current => current.map(item =>
                String(item.id) === String(updated.id)
                    ? updated
                    : item
            ));

        } catch (err) {
            setError(
                err.response?.data?.error ||
                'Не удалось сохранить положение токена'
            );

            await loadTokens();

        } finally {
            setSaving(false);

            window.setTimeout(() => {
                movedRef.current = false;
            }, 0);
        }
    };

    // ========================================
    // ОБНОВЛЕНИЕ ТОКЕНА
    // ========================================

    const updateSelectedToken = async updates => {
        if (!selectedToken || !endpoint || saving) return null;

        setSaving(true);
        setError('');

        try {
            const { data } = await api.patch(
                `${endpoint}/${selectedToken.id}`,
                {
                    ...updates,
                    version: selectedToken.version
                }
            );

            const updated = normalizeToken(data.token);

            setTokens(current => current.map(token =>
                String(token.id) === String(updated.id)
                    ? updated
                    : token
            ));

            return updated;

        } catch (err) {
            setError(
                err.response?.data?.error ||
                'Не удалось сохранить токен'
            );

            await loadTokens();

            return null;

        } finally {
            setSaving(false);
        }
    };

    // ========================================
    // НАЗВАНИЕ И РАЗМЕР
    // ========================================

    const saveLabel = () => {
        const label = labelDraft.trim();

        if (
            !selectedToken ||
            !label ||
            label === selectedToken.label
        ) return;

        void updateSelectedToken({ label });
    };

    const saveSize = () => {
        const size = Number(sizeDraft);

        if (
            !selectedToken ||
            !Number.isFinite(size) ||
            size < 1 ||
            size > 500 ||
            size === selectedToken.size
        ) {
            setSizeDraft(String(selectedToken?.size ?? 40));
            return;
        }

        void updateSelectedToken({ size });
    };

    // ========================================
    // ВЫБОР ПЕРСОНАЖА / НПС / СУЩЕСТВА
    // ========================================

    const handleEntityChange = async event => {
        const value = event.target.value;

        setSelectedEntity(value);

        if (!value) {
            await updateSelectedToken({
                character_id: null,
                npc_id: null,
                creature_id: null
            });

            return;
        }

        const [type, rawId] = value.split(':');
        const id = Number(rawId);

        let entity = null;

        if (type === 'character') {
            entity = characters.find(
                item => Number(item.id) === id
            );
        }

        if (type === 'npc') {
            entity = npcs.find(
                item => Number(item.id) === id
            );
        }

        if (type === 'creature') {
            entity = creatures.find(
                item => Number(item.id) === id
            );
        }

        if (!entity) {
            setError('Не удалось найти выбранный объект');
            return;
        }

        const updates = {
            character_id: type === 'character' ? id : null,
            npc_id: type === 'npc' ? id : null,
            creature_id: type === 'creature' ? id : null,
            label: entity.name ?? selectedToken.label,
            image_path: entity.image_path ?? null
        };

        const updated = await updateSelectedToken(updates);

        if (updated) {
            setLabelDraft(updated.label ?? '');
        }
    };

    // ========================================
    // ЗАГРУЗКА СОБСТВЕННОГО ИЗОБРАЖЕНИЯ
    // ========================================

    const handleImageUpload = async event => {
        const file = event.target.files?.[0];

        // Сбрасываем input, чтобы можно было
        // повторно выбрать тот же файл.
        event.target.value = '';

        if (!file || !selectedToken) return;

        if (!file.type.startsWith('image/')) {
            setError('Можно загружать только изображения');
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setError('Размер изображения не должен превышать 5 МБ');
            return;
        }

        setUploading(true);
        setError('');

        try {
            const formData = new FormData();

            formData.append('file', file);

            const { data } = await api.post(
                '/upload?type=tokens',
                formData
            );

            if (!data.path) {
                throw new Error('Сервер не вернул путь изображения');
            }

            // Меняем только изображение токена.
            // Привязка к персонажу или существу сохраняется.
            await updateSelectedToken({
                image_path: data.path
            });

        } catch (err) {
            setError(
                err.response?.data?.error ||
                err.message ||
                'Не удалось загрузить изображение'
            );

        } finally {
            setUploading(false);
        }
    };

    const removeTokenImage = async () => {
        if (!selectedToken || !selectedToken.image_path) return;

        await updateSelectedToken({
            image_path: null
        });
    };

    // ========================================
    // УДАЛЕНИЕ ТОКЕНА
    // ========================================

    const deleteSelectedToken = async () => {
        if (!selectedToken || !endpoint || saving) return;

        if (!window.confirm(
            `Удалить токен «${selectedToken.label || 'Без названия'}»?`
        )) return;

        setSaving(true);
        setError('');

        try {
            await api.delete(
                `${endpoint}/${selectedToken.id}`,
                {
                    data: {
                        version: selectedToken.version
                    }
                }
            );

            setTokens(current => current.filter(
                token => String(token.id) !== String(selectedToken.id)
            ));

            setSelectedTokenId(null);

        } catch (err) {
            setError(
                err.response?.data?.error ||
                'Не удалось удалить токен'
            );

            await loadTokens();

        } finally {
            setSaving(false);
        }
    };

    // ========================================
    // ОТОБРАЖЕНИЕ
    // ========================================

    if (!isMaster || !map || !shouldShowTokens) {
        return null;
    }

    return (
        <>
            {/* ==================================
                СЛОЙ ТОКЕНОВ
            ================================== */}

            <div
                ref={layerRef}
                onClick={createToken}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                    position: 'absolute',
                    inset: 0,
                    zIndex: 5,
                    pointerEvents:
                        panMode || isMasterReferenceLayer || activeTool === 'brush' || activeTool === 'fog'
                            ? 'none'
                            : 'auto',
                    cursor: isTokenEditingLayer && activeTool === 'token'
                        ? 'crosshair'
                        : 'default'
                }}
            >

                {tokens.map(token => {
                    const image = getTokenImage(token.image_path);

                    const isSelected =
                        String(token.id) === String(selectedTokenId);

                    const isHovered =
                        String(token.id) === String(hoveredTokenId);

                    return (
                        <div
                            key={token.id}
                            data-token-id={token.id}
                            data-map-token
                            onPointerEnter={() => setHoveredTokenId(token.id)}
                            onPointerLeave={() => setHoveredTokenId(null)}
                            style={{
                                position: 'absolute',
                                left: `${token.x}%`,
                                top: `${token.y}%`,
                                width: `${token.size}px`,
                                height: `${token.size}px`,
                                transform: `translate(-50%, -50%) rotate(${token.rotation}deg)`,
                                overflow: 'visible',
                                zIndex: isHovered ? 20 : isSelected ? 10 : 1,
                                cursor: 'grab',
                                touchAction: 'none'
                            }}
                        >
                            {/* Сам токен */}
                            <div
                                style={{
                                    position: 'absolute',
                                    inset: 0,
                                    borderRadius: '50%',
                                    background: image
                                        ? 'var(--panel-medium)'
                                        : '#8d6e63',
                                    border: isSelected
                                        ? '3px solid #f5ebdc'
                                        : '2px solid rgba(245,235,220,0.9)',
                                    boxShadow: isSelected
                                        ? '0 0 0 3px var(--accent), 0 3px 10px rgba(0,0,0,0.55)'
                                        : '0 2px 8px rgba(0,0,0,0.5)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    overflow: 'hidden',
                                    color: '#f5ebdc',
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    opacity: token.is_visible_to_players ? 1 : 0.55,
                                    pointerEvents: 'none'
                                }}
                            >
                                {image ? (
                                    <img
                                        src={image}
                                        alt=""
                                        draggable="false"
                                        style={{
                                            width: '100%',
                                            height: '100%',
                                            objectFit: 'cover',
                                            pointerEvents: 'none'
                                        }}
                                    />
                                ) : (
                                    (token.label || '?')
                                        .trim()
                                        .charAt(0)
                                        .toUpperCase()
                                )}
                            </div>

                            {/* Имя токена при наведении */}
                            {isHovered && token.label && (
                                <div
                                    style={{
                                        position: 'absolute',
                                        top: 'calc(100% + 5px)',
                                        left: '50%',
                                        transform: 'translateX(-50%)',
                                        padding: '3px 8px',
                                        borderRadius: '4px',
                                        background: 'rgba(42, 29, 25, 0.96)',
                                        border: '1px solid var(--border)',
                                        color: '#f5ebdc',
                                        fontFamily: 'inherit',
                                        fontSize: '11px',
                                        fontWeight: 500,
                                        lineHeight: 1.4,
                                        whiteSpace: 'nowrap',
                                        pointerEvents: 'none',
                                        zIndex: 30,
                                        boxShadow: '0 2px 6px rgba(0,0,0,0.3)'
                                    }}
                                >
                                    {token.label}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* ==================================
                ПАНЕЛЬ НАСТРОЕК
            ================================== */}

            {portalTarget && createPortal(
                <>
                    {(loading || saving || uploading) && (
                        <div style={{
                            position: 'absolute',
                            top: '1rem',
                            right: '1rem',
                            zIndex: 40,
                            padding: '0.4rem 0.7rem',
                            borderRadius: '6px',
                            background: 'var(--panel-dark)',
                            border: '1px solid var(--border)',
                            color: 'var(--text-light)',
                            fontSize: '0.8rem'
                        }}>
                            {loading
                                ? 'Загрузка токенов…'
                                : uploading
                                    ? 'Загрузка изображения…'
                                    : 'Сохранение…'}
                        </div>
                    )}

                    {error && (
                        <div
                            role="alert"
                            style={{
                                position: 'absolute',
                                top: '3.5rem',
                                left: '1rem',
                                right: '1rem',
                                zIndex: 41,
                                padding: '0.6rem 0.8rem',
                                borderRadius: '6px',
                                background: 'var(--panel-dark)',
                                border: '1px solid #a94442',
                                color: '#ffb4a9',
                                fontSize: '0.85rem'
                            }}
                        >
                            {error}
                        </div>
                    )}

                    {selectedToken && isTokenEditingLayer && (
                        <div
                            onClick={() => setSelectedTokenId(null)}
                            style={{
                                position: 'absolute',
                                inset: 0,
                                zIndex: 42,
                                background: 'transparent'
                            }}
                        >
                            <div
                                className="workspace-scroll"
                                onClick={event => event.stopPropagation()}
                                onPointerDown={event => event.stopPropagation()}
                                onDoubleClick={event => event.stopPropagation()}
                                role="dialog"
                                aria-label="Настройки токена"
                                aria-modal="false"
                                style={{
                                    position: 'absolute',
                                    top: '1rem',
                                    right: '1rem',
                                    width: '290px',
                                    maxWidth: 'calc(100% - 2rem)',
                                    maxHeight: 'calc(100% - 2rem)',
                                    overflowY: 'auto',
                                    overflowX: 'hidden',
                                    boxSizing: 'border-box',
                                    padding: '0.9rem',
                                    borderRadius: '8px',
                                    background: 'var(--panel-dark)',
                                    border: '1px solid var(--border)',
                                    boxShadow: '0 5px 18px rgba(0,0,0,0.4)',
                                    color: 'var(--text-light)',
                                    display: 'grid',
                                    gap: '0.65rem'
                                }}
                            >
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '0.5rem'
                                }}>
                                    <strong style={{
                                        fontFamily: "'PT Serif', serif",
                                        fontSize: '1.1rem'
                                    }}>
                                        Настройки токена
                                    </strong>

                                    <button
                                        type="button"
                                        onClick={() => setSelectedTokenId(null)}
                                        title="Закрыть"
                                        style={{
                                            border: 0,
                                            background: 'transparent',
                                            color: 'var(--text-light)',
                                            cursor: 'pointer',
                                            fontSize: '1.1rem'
                                        }}
                                    >
                                        ×
                                    </button>
                                </div>

                                {/* ИЗОБРАЖЕНИЕ */}

                                <div style={{
                                    display: 'grid',
                                    justifyItems: 'center',
                                    gap: '0.5rem',
                                    padding: '0.6rem',
                                    background: 'var(--panel-medium)',
                                    borderRadius: '6px'
                                }}>
                                    {selectedToken.image_path ? (
                                        <img
                                            src={getTokenImage(selectedToken.image_path)}
                                            alt={selectedToken.label || 'Токен'}
                                            style={{
                                                width: '100px',
                                                height: '100px',
                                                objectFit: 'cover',
                                                borderRadius: '50%',
                                                border: '2px solid var(--bg-light)'
                                            }}
                                        />
                                    ) : (
                                        <div style={{
                                            width: '100px',
                                            height: '100px',
                                            borderRadius: '50%',
                                            background: 'var(--accent)',
                                            border: '2px solid var(--bg-light)',
                                            display: 'grid',
                                            placeItems: 'center',
                                            fontSize: '2rem'
                                        }}>
                                            {(selectedToken.label || '?')
                                                .trim()
                                                .charAt(0)
                                                .toUpperCase()}
                                        </div>
                                    )}

                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/*"
                                        hidden
                                        onChange={handleImageUpload}
                                    />

                                    <button
                                        type="button"
                                        disabled={saving || uploading}
                                        onClick={() => fileInputRef.current?.click()}
                                        style={{
                                            width: '100%',
                                            padding: '0.5rem',
                                            borderRadius: '5px',
                                            border: '1px solid var(--border)',
                                            background: 'var(--accent)',
                                            color: 'var(--text-light)',
                                            cursor: 'pointer',
                                            fontFamily: 'inherit'
                                        }}
                                    >
                                        Выбрать изображение
                                    </button>

                                    {selectedToken.image_path && (
                                        <button
                                            type="button"
                                            disabled={saving || uploading}
                                            onClick={removeTokenImage}
                                            style={{
                                                border: 0,
                                                background: 'transparent',
                                                color: '#e7b6a8',
                                                cursor: 'pointer',
                                                fontFamily: 'inherit',
                                                fontSize: '0.8rem'
                                            }}
                                        >
                                            Убрать изображение
                                        </button>
                                    )}
                                </div>

                                {/* ПРИВЯЗКА ОБЪЕКТА */}

                                <label style={{
                                    display: 'grid',
                                    gap: '0.3rem',
                                    fontSize: '0.85rem'
                                }}>
                                    Игровой объект

                                    <select
                                        value={selectedEntity}
                                        onChange={handleEntityChange}
                                        disabled={entitiesLoading || saving}
                                        style={{
                                            width: '100%',
                                            padding: '0.5rem',
                                            borderRadius: '4px',
                                            border: '1px solid var(--border)',
                                            background: 'var(--bg-light)',
                                            color: 'var(--text-dark)',
                                            fontFamily: 'inherit'
                                        }}
                                    >
                                        <option value="">
                                            Не привязан
                                        </option>

                                        <optgroup label="Персонажи">
                                            {characters.map(character => (
                                                <option
                                                    key={character.id}
                                                    value={getEntityKey(
                                                        'character',
                                                        character.id
                                                    )}
                                                >
                                                    {character.name}
                                                    {character.type === 'pc'
                                                        ? ' (ПС)'
                                                        : ' (МПС)'}
                                                </option>
                                            ))}
                                        </optgroup>

                                        <optgroup label="НПС">
                                            {npcs.map(npc => (
                                                <option
                                                    key={npc.id}
                                                    value={getEntityKey('npc', npc.id)}
                                                >
                                                    {npc.name}
                                                </option>
                                            ))}
                                        </optgroup>

                                        <optgroup label="Встроенный бестиарий">
                                            {creatures
                                                .filter(creature => creature.is_builtin === true)
                                                .map(creature => (
                                                    <option
                                                        key={creature.id}
                                                        value={getEntityKey('creature', creature.id)}
                                                    >
                                                        {creature.name}
                                                    </option>
                                                ))}
                                        </optgroup>

                                        <optgroup label="Мои существа">
                                            {creatures
                                                .filter(creature => creature.is_builtin !== true)
                                                .map(creature => (
                                                    <option
                                                        key={creature.id}
                                                        value={getEntityKey('creature', creature.id)}
                                                    >
                                                        {creature.name}
                                                    </option>
                                                ))}
                                        </optgroup>
                                    </select>

                                    <span style={{
                                        color: 'rgba(245,235,220,0.65)',
                                        fontSize: '0.75rem'
                                    }}>
                                        {entitiesLoading
                                            ? 'Загрузка игровых объектов…'
                                            : 'При выборе автоматически заполняются название и изображение.'}
                                    </span>
                                </label>

                                {/* НАЗВАНИЕ */}

                                <label style={{
                                    display: 'grid',
                                    gap: '0.25rem',
                                    fontSize: '0.85rem'
                                }}>
                                    Название

                                    <input
                                        value={labelDraft}
                                        maxLength={100}
                                        onChange={event =>
                                            setLabelDraft(event.target.value)
                                        }
                                        onBlur={saveLabel}
                                        onKeyDown={event => {
                                            if (event.key === 'Enter') {
                                                event.currentTarget.blur();
                                            }
                                        }}
                                        style={{
                                            width: '100%',
                                            padding: '0.45rem',
                                            borderRadius: '4px',
                                            border: '1px solid var(--border)',
                                            background: 'var(--bg-light)',
                                            color: 'var(--text-dark)',
                                            fontFamily: 'inherit'
                                        }}
                                    />
                                </label>

                                {/* РАЗМЕР */}

                                <label style={{
                                    display: 'grid',
                                    gap: '0.25rem',
                                    fontSize: '0.85rem'
                                }}>
                                    Размер (1–500)

                                    <input
                                        type="number"
                                        min="1"
                                        max="500"
                                        value={sizeDraft}
                                        onChange={event =>
                                            setSizeDraft(event.target.value)
                                        }
                                        onBlur={saveSize}
                                        onKeyDown={event => {
                                            if (event.key === 'Enter') {
                                                event.currentTarget.blur();
                                            }
                                        }}
                                        style={{
                                            width: '100%',
                                            padding: '0.45rem',
                                            borderRadius: '4px',
                                            border: '1px solid var(--border)',
                                            background: 'var(--bg-light)',
                                            color: 'var(--text-dark)',
                                            fontFamily: 'inherit'
                                        }}
                                    />
                                </label>

                                {/* ВИДИМОСТЬ */}

                                <label style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    fontSize: '0.85rem'
                                }}>
                                    <input
                                        type="checkbox"
                                        checked={selectedToken.is_visible_to_players}
                                        disabled={saving}
                                        onChange={event =>
                                            updateSelectedToken({
                                                is_visible_to_players:
                                                    event.target.checked
                                            })
                                        }
                                    />

                                    Видим игрокам
                                </label>

                                {/* УДАЛЕНИЕ */}

                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={deleteSelectedToken}
                                    style={{
                                        padding: '0.5rem',
                                        borderRadius: '5px',
                                        border: '1px solid #8b3a32',
                                        background: '#6f302b',
                                        color: '#fff',
                                        cursor: saving ? 'wait' : 'pointer',
                                        fontFamily: 'inherit'
                                    }}
                                >
                                    Удалить токен
                                </button>
                            </div>
                        </div>
                    )}
                </>,
                portalTarget
            )}
        </>
    );
}
