
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import { buildTree } from '../utils/locationUtils.js';

const LEVEL_COLORS = {
    country: '#8b5a2b',
    region: '#6b7c59',
    city: '#5a6b7c',
    location: '#7c5a6b'
};

const LEVEL_LABELS = {
    country: 'Страна',
    region: 'Регион',
    city: 'Город',
    location: 'Локация'
};

function EyeIcon({ visible, compact = false }) {
    const color = visible
        ? (compact ? 'var(--text-light)' : '#d4c5b0')
        : '#8b0000';

    return visible ? (
        <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    ) : (
        <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
    );
}

// Поиск с сохранением иерархии
function filterTree(nodes, query) {
    if (!query) return nodes;

    return nodes.flatMap(node => {
        const matches = String(node.name ?? '')
            .toLowerCase()
            .includes(query);

        if (matches) return [node];

        const children = filterTree(
            node.children || [],
            query
        );

        return children.length > 0
            ? [{ ...node, children }]
            : [];
    });
}

// Карточка отдельной локации
function LocationNode({
    location,
    worldId,
    isMaster,
    depth = 0,
    compact = false,
    searching = false,
    onEdit,
    onDelete,
    campaigns,
    openPopoverId,
    setOpenPopoverId,
    handleSaveVisibility
}) {
    const [expanded, setExpanded] = useState(true);

    const hasChildren = location.children?.length > 0;
    const isExpanded = searching || expanded;

    const levelColor =
        LEVEL_COLORS[location.level] || '#666';

    const levelLabel =
        LEVEL_LABELS[location.level] || location.level;

    return (
        <div style={{
            marginLeft: compact
                ? (depth > 0 ? 8 : 0)
                : depth * 20,
            minWidth: compact
                ? 0
                : undefined
        }}>
            <div
                className="panel"
                style={{
                    padding: '0.75rem',
                    marginBottom: '0.5rem',
                    borderLeft: `4px solid ${levelColor}`,
                    ...(compact ? {
                        overflowWrap: 'anywhere'
                    } : {})
                }}
            >
                <div style={{
                    display: compact
                        ? 'grid'
                        : 'flex',
                    gridTemplateColumns: compact
                        ? 'minmax(0, 1fr) auto'
                        : undefined,
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: compact
                        ? '0.5rem'
                        : '1rem'
                }}>

                    {/* Информация о локации */}
                    <div style={{
                        flex: 1,
                        minWidth: 0,
                        display: compact
                            ? 'contents'
                            : 'block'
                    }}>

                        {/* Название и тип */}
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            flexWrap: compact
                                ? 'wrap'
                                : undefined,
                            marginBottom: '0.25rem',
                            gridColumn: compact && !isMaster
                                ? '1 / -1'
                                : undefined,
                            minWidth: compact
                                ? 0
                                : undefined
                        }}>

                            {/* Сворачивание вложенных локаций */}
                            {hasChildren && (
                                <button
                                    onClick={() => setExpanded(!expanded)}
                                    disabled={searching}
                                    title={isExpanded
                                        ? 'Свернуть'
                                        : 'Развернуть'}
                                    style={{
                                        background: 'transparent',
                                        border: 'none',
                                        cursor: searching
                                            ? 'default'
                                            : 'pointer',
                                        fontSize: '1rem',
                                        padding: '0.25rem',
                                        color: 'var(--text-light)',
                                        flexShrink: compact
                                            ? 0
                                            : undefined
                                    }}
                                >
                                    {isExpanded ? '▼' : '▶'}
                                </button>
                            )}

                            {/* Название локации */}
                            <h3 style={{
                                fontFamily: "'PT Serif', serif",
                                margin: 0,
                                fontSize: compact
                                    ? '1.1rem'
                                    : depth === 0
                                        ? '1.3rem'
                                        : '1.1rem',
                                fontWeight: 'bold',
                                color: 'var(--text-light)',
                                minWidth: compact
                                    ? 0
                                    : undefined
                            }}>
                                {location.name}
                            </h3>

                            {/* Тип локации */}
                            <span style={{
                                fontSize: '0.75rem',
                                padding: '0.2rem 0.5rem',
                                borderRadius: '4px',
                                background: levelColor,
                                color: compact
                                    ? 'var(--text-light)'
                                    : 'white',
                                textTransform: 'uppercase'
                            }}>
                                {levelLabel}
                            </span>
                        </div>

                        {/* Изображение локации */}
                        {location.image_path && (
                            <div
                                onClick={() => window.open(
                                    `http://localhost:3001${location.image_path}`,
                                    '_blank'
                                )}
                                style={{
                                    gridColumn: compact
                                        ? '1 / -1'
                                        : undefined,
                                    gridRow: compact
                                        ? 2
                                        : undefined,
                                    width: '100%',
                                    height: compact
                                        ? '120px'
                                        : '150px',
                                    borderRadius: '6px',
                                    background: `url(http://localhost:3001${location.image_path}) center/cover`,
                                    margin: '0.5rem 0',
                                    border: compact
                                        ? '1px solid var(--sidebar-border)'
                                        : '1px solid var(--border)',
                                    boxSizing: 'border-box',
                                    cursor: 'pointer'
                                }}
                                title="Нажмите для просмотра в полном размере"
                            />
                        )}

                        {/* Описание локации */}
                        {location.description && (
                            <div style={{
                                gridColumn: compact
                                    ? '1 / -1'
                                    : undefined,
                                fontSize: '0.9rem',
                                margin: '0.5rem 0 0 0',
                                lineHeight: '1.5',
                                color: 'var(--text-light)',
                                ...(compact ? {
                                    background: 'var(--sidebar-inner)',
                                    padding: '0.75rem',
                                    borderRadius: '6px',
                                    whiteSpace: 'pre-wrap'
                                } : {})
                            }}>
                                {location.description}
                            </div>
                        )}
                    </div>

                    {/* Управление локацией */}
                    {isMaster && (
                        <div style={{
                            display: 'flex',
                            gap: '0.5rem',
                            flexShrink: 0,
                            gridColumn: compact
                                ? 2
                                : undefined,
                            gridRow: compact
                                ? 1
                                : undefined,
                            justifySelf: compact
                                ? 'end'
                                : undefined
                        }}>

                            {/* Управление видимостью */}
                            <div
                                className="visibility-popover"
                                style={{
                                    position: 'relative',
                                    display: 'inline-block'
                                }}
                            >
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();

                                        setOpenPopoverId(
                                            openPopoverId === location.id
                                                ? null
                                                : location.id
                                        );
                                    }}
                                    title={
                                        location.is_visible_to_players
                                            ? 'Видна всем'
                                            : location.visible_campaign_ids?.length
                                                ? 'Видна избранным кампаниям'
                                                : 'Скрыта от игроков'
                                    }
                                    style={{
                                        background: 'transparent',
                                        border: '1px solid var(--border)',
                                        padding: '0.4rem',
                                        borderRadius: '6px',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center'
                                    }}
                                >
                                    <EyeIcon
                                        visible={location.is_visible_to_players}
                                        compact={compact}
                                    />
                                </button>

                                {/* Всплывающее меню видимости */}
                                {openPopoverId === location.id && (
                                    <div style={{
                                        position: 'absolute',
                                        top: '100%',
                                        right: 0,
                                        marginTop: '0.5rem',
                                        background: compact
                                            ? 'var(--sidebar-inner)'
                                            : 'var(--panel-dark)',
                                        border: '1px solid var(--border)',
                                        borderRadius: '6px',
                                        padding: '0.75rem',
                                        minWidth: compact
                                            ? '180px'
                                            : '220px',
                                        zIndex: 100,
                                        boxShadow: '0 4px 12px rgba(0,0,0,0.4)'
                                    }}>

                                        {/* Видимость для всех */}
                                        <label style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.5rem',
                                            cursor: 'pointer',
                                            color: 'var(--text-light)',
                                            marginBottom: '0.5rem'
                                        }}>
                                            <input
                                                type="checkbox"
                                                checked={Boolean(
                                                    location.is_visible_to_players
                                                )}
                                                onChange={(e) => {
                                                    const newVal = e.target.checked;

                                                    handleSaveVisibility(
                                                        location.id,
                                                        newVal,
                                                        newVal
                                                            ? []
                                                            : (location.visible_campaign_ids || [])
                                                    );
                                                }}
                                            />

                                            Видна всем
                                        </label>

                                        {/* Видимость для отдельных кампаний */}
                                        {!location.is_visible_to_players &&
                                            campaigns.length > 0 && (
                                                <div style={{
                                                    maxHeight: '200px',
                                                    overflowY: 'auto',
                                                    borderTop: '1px solid var(--border)',
                                                    paddingTop: '0.5rem',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '0.3rem'
                                                }}>
                                                    {campaigns.map(c => (
                                                        <label
                                                            key={c.id}
                                                            style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                gap: '0.5rem',
                                                                cursor: 'pointer',
                                                                color: 'var(--text-light)',
                                                                fontSize: '0.9rem'
                                                            }}
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                checked={
                                                                    (location.visible_campaign_ids || [])
                                                                        .includes(c.id)
                                                                }
                                                                onChange={(e) => {
                                                                    const current =
                                                                        location.visible_campaign_ids || [];

                                                                    const newIds = e.target.checked
                                                                        ? [...current, c.id]
                                                                        : current.filter(
                                                                            id => id !== c.id
                                                                        );

                                                                    handleSaveVisibility(
                                                                        location.id,
                                                                        false,
                                                                        newIds
                                                                    );
                                                                }}
                                                            />

                                                            {c.name}
                                                        </label>
                                                    ))}
                                                </div>
                                            )}
                                    </div>
                                )}
                            </div>

                            {/* Редактирование и удаление —
                                только на главном экране */}
                            {!compact && (
                                <>
                                    <button
                                        onClick={() => onEdit(location)}
                                        style={{
                                            padding: '0.4rem 1rem',
                                            borderRadius: '6px',
                                            border: '1px solid var(--border)',
                                            background: 'transparent',
                                            color: 'var(--text-light)',
                                            cursor: 'pointer',
                                            fontFamily: 'inherit',
                                            fontSize: '0.85rem'
                                        }}
                                    >
                                        Редактировать
                                    </button>

                                    <button
                                        onClick={() => onDelete(location.id)}
                                        title="Удалить"
                                        style={{
                                            background: 'transparent',
                                            border: '1px solid var(--border)',
                                            padding: '0.4rem',
                                            borderRadius: '6px',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center'
                                        }}
                                    >
                                        <svg
                                            width="18"
                                            height="18"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="#8b0000"
                                            strokeWidth="2"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        >
                                            <polyline points="3 6 5 6 21 6" />
                                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                        </svg>
                                    </button>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Вложенные локации */}
            {hasChildren && isExpanded && (
                <div>
                    {location.children.map(child => (
                        <LocationNode
                            key={child.id}
                            location={child}
                            worldId={worldId}
                            isMaster={isMaster}
                            compact={compact}
                            searching={searching}
                            depth={depth + 1}
                            onEdit={onEdit}
                            onDelete={onDelete}
                            campaigns={campaigns}
                            openPopoverId={openPopoverId}
                            setOpenPopoverId={setOpenPopoverId}
                            handleSaveVisibility={handleSaveVisibility}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

// Основной компонент списка локаций
export default function LocationsList({
    worldId,
    isMaster,
    compact = false
}) {
    const [locations, setLocations] = useState([]);
    const [tree, setTree] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');

    const navigate = useNavigate();

    const [openPopoverId, setOpenPopoverId] = useState(null);
    const [campaigns, setCampaigns] = useState([]);

    // Загрузка локаций мира
    const fetchLocations = async () => {
        try {
            setLoading(true);
            setError('');

            const res = await api.get(
                `/worlds/${worldId}/locations`
            );

            setLocations(res.data);
            setTree(buildTree(res.data));
        } catch (err) {
            setError(
                err.response?.data?.error || err.message
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLocations();
    }, [worldId]);

    // Загрузка кампаний для управления видимостью
    useEffect(() => {
        if (!isMaster) return;

        api.get(`/campaigns?world_id=${worldId}`)
            .then(res => setCampaigns(res.data || []))
            .catch(() => { });
    }, [worldId, isMaster]);

    // Закрытие попапа при клике вне
    useEffect(() => {
        if (!openPopoverId) return;

        const handler = (e) => {
            if (!e.target.closest('.visibility-popover')) {
                setOpenPopoverId(null);
            }
        };

        document.addEventListener('mousedown', handler);

        return () => {
            document.removeEventListener(
                'mousedown',
                handler
            );
        };
    }, [openPopoverId]);

    // Сохранение видимости локации
    const handleSaveVisibility = async (
        locationId,
        visibleToAll,
        selectedIds
    ) => {
        try {
            await api.patch(
                `/locations/${locationId}/visibility`,
                {
                    visible_to_all: visibleToAll,
                    campaign_ids: selectedIds
                }
            );

            const updatedLocations = locations.map(loc =>
                loc.id === locationId
                    ? {
                        ...loc,
                        is_visible_to_players: visibleToAll,
                        visible_campaign_ids: selectedIds
                    }
                    : loc
            );

            setLocations(updatedLocations);
            setTree(buildTree(updatedLocations));
            setOpenPopoverId(null);
        } catch (err) {
            alert(
                'Ошибка: ' +
                (err.response?.data?.error || err.message)
            );
        }
    };

    // Редактирование локации
    const handleEdit = (location) => {
        navigate(
            `/worlds/${worldId}/locations/${location.id}/edit`
        );
    };

    // Удаление локации
    const handleDelete = async (id) => {
        if (!confirm('Удалить локацию и все вложенные объекты?')) {
            return;
        }

        try {
            await api.delete(`/locations/${id}`);
            fetchLocations();
        } catch (err) {
            alert(
                'Ошибка: ' +
                (err.response?.data?.error || err.message)
            );
        }
    };

    // Состояние загрузки
    if (loading) {
        return (
            <div style={{
                padding: '2rem',
                color: compact
                    ? 'var(--text-light)'
                    : undefined
            }}>
                Загрузка локаций...
            </div>
        );
    }

    // Сообщение об ошибке
    if (error) {
        return (
            <div
                className="panel"
                style={{
                    padding: '2rem',
                    color: '#ff8a80'
                }}
            >
                Ошибка: {error}
            </div>
        );
    }

    // Поиск в компактном режиме
    const query = compact
        ? search.trim().toLowerCase()
        : '';

    const visibleTree = filterTree(tree, query);

    return (
        <div
            className={compact
                ? 'master-sidebar-content'
                : undefined}
            style={{
                minWidth: compact
                    ? 0
                    : undefined,
                overflowWrap: compact
                    ? 'anywhere'
                    : undefined
            }}
        >

            {/* Заголовок */}
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: compact
                    ? 'wrap'
                    : undefined,
                gap: compact
                    ? '0.5rem'
                    : undefined,
                marginBottom: compact
                    ? '1rem'
                    : '1.5rem'
            }}>
                <h2 style={{
                    fontFamily: "'PT Serif', serif",
                    margin: 0,
                    color: compact
                        ? 'var(--text-light)'
                        : undefined
                }}>
                    Локации
                </h2>

                {isMaster && !compact && (
                    <button
                        onClick={() => navigate(
                            `/worlds/${worldId}/locations/new`
                        )}
                    >
                        + Добавить локацию
                    </button>
                )}
            </div>

            {/* Поиск локаций */}
            {compact && (
                <input
                    aria-label="Поиск локаций"
                    placeholder="Поиск локаций..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        marginBottom: '1rem'
                    }}
                />
            )}

            {/* Дерево локаций */}
            {visibleTree.length === 0 ? (
                <div
                    className="panel"
                    style={{
                        textAlign: 'center',
                        padding: '2rem'
                    }}
                >
                    {tree.length
                        ? 'Ничего не найдено'
                        : 'В этом мире пока нет локаций'}
                </div>
            ) : (
                <div>
                    {visibleTree.map(location => (
                        <LocationNode
                            key={location.id}
                            location={location}
                            worldId={worldId}
                            isMaster={isMaster}
                            compact={compact}
                            searching={Boolean(query)}
                            depth={0}
                            onEdit={handleEdit}
                            onDelete={handleDelete}
                            campaigns={campaigns}
                            openPopoverId={openPopoverId}
                            setOpenPopoverId={setOpenPopoverId}
                            handleSaveVisibility={handleSaveVisibility}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
