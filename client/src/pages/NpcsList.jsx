
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api.js';

const GENDER_MAP = {
    male: 'Мужской',
    female: 'Женский',
    other: 'Другой'
};

function EyeIcon({ visible }) {
    const color = visible ? 'var(--text-light)' : '#8b0000';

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

export default function NpcsList({
    worldId,
    isMaster,
    compact = false
}) {
    const [npcs, setNpcs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');

    const navigate = useNavigate();

    const [openPopoverId, setOpenPopoverId] = useState(null);
    const [campaigns, setCampaigns] = useState([]);

    // Загрузка НПС мира
    const fetchNpcs = async () => {
        try {
            setLoading(true);

            const res = await api.get(
                `/worlds/${worldId}/npcs`
            );

            setNpcs(res.data);
        } catch (err) {
            setError(
                err.response?.data?.error || err.message
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchNpcs();
    }, [worldId]);

    // Загрузка кампаний для настройки видимости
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

    // Сохранение видимости НПС
    const handleSaveVisibility = async (
        npcId,
        visibleToAll,
        selectedIds
    ) => {
        try {
            await api.patch(`/npcs/${npcId}/visibility`, {
                visible_to_all: visibleToAll,
                campaign_ids: selectedIds
            });

            setNpcs(prev => prev.map(n =>
                n.id === npcId
                    ? {
                        ...n,
                        is_visible_to_players: visibleToAll,
                        visible_campaign_ids: selectedIds
                    }
                    : n
            ));

            setOpenPopoverId(null);
        } catch (err) {
            alert(
                'Ошибка: ' +
                (err.response?.data?.error || err.message)
            );
        }
    };

    if (loading) {
        return (
            <div style={{
                padding: '2rem',
                color: compact
                    ? 'var(--text-light)'
                    : undefined
            }}>
                Загрузка...
            </div>
        );
    }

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
    const visibleNpcs = compact
        ? npcs.filter(npc =>
            [
                npc.name,
                npc.race,
                npc.occupation,
                npc.residence
            ].some(value =>
                String(value ?? '')
                    .toLowerCase()
                    .includes(search.trim().toLowerCase())
            )
        )
        : npcs;

    return (
        <div
            className={compact
                ? 'master-sidebar-content'
                : undefined}
            style={{
                overflowWrap: 'anywhere',
                minWidth: compact ? 0 : undefined
            }}
        >

            {/* Заголовок */}
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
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
                    НПС
                </h2>

                {isMaster && !compact && (
                    <button
                        onClick={() => navigate(
                            `/worlds/${worldId}/npcs/new`
                        )}
                    >
                        + Добавить НПС
                    </button>
                )}
            </div>

            {/* Поиск НПС */}
            {compact && (
                <input
                    aria-label="Поиск НПС"
                    placeholder="Поиск НПС..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        marginBottom: '1rem'
                    }}
                />
            )}

            {/* Список НПС */}
            {visibleNpcs.length === 0 ? (
                <div
                    className="panel"
                    style={{
                        textAlign: 'center',
                        padding: '2rem'
                    }}
                >
                    {npcs.length
                        ? 'Ничего не найдено'
                        : 'В этом мире пока нет НПС'}
                </div>
            ) : (
                <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1rem'
                }}>
                    {visibleNpcs.map(npc => (
                        <div
                            key={npc.id}
                            className="panel"
                            style={{
                                padding: compact
                                    ? '0.75rem'
                                    : '1.5rem'
                            }}
                        >
                            <div style={{
                                display: compact
                                    ? 'grid'
                                    : 'flex',
                                gridTemplateColumns: compact
                                    ? '72px minmax(0, 1fr)'
                                    : undefined,
                                alignItems: 'start',
                                gap: compact
                                    ? '0.75rem'
                                    : '1.5rem'
                            }}>

                                {/* Портрет НПС */}
                                <div
                                    onClick={() =>
                                        npc.image_path &&
                                        window.open(
                                            `http://localhost:3001${npc.image_path}`,
                                            '_blank'
                                        )
                                    }
                                    style={{
                                        width: compact
                                            ? '72px'
                                            : '180px',
                                        height: compact
                                            ? '96px'
                                            : '220px',
                                        borderRadius: '8px',
                                        background: npc.image_path
                                            ? `url(http://localhost:3001${npc.image_path}) center top/cover`
                                            : compact
                                                ? 'var(--sidebar-inner)'
                                                : '#4a3b32',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: compact
                                            ? 'var(--sidebar-accent)'
                                            : '#8b7b6f',
                                        fontSize: compact
                                            ? '2rem'
                                            : '5rem',
                                        fontFamily: "'PT Serif', serif",
                                        flexShrink: 0,
                                        cursor: npc.image_path
                                            ? 'pointer'
                                            : 'default'
                                    }}
                                    title={npc.image_path
                                        ? 'Нажмите для просмотра'
                                        : ''}
                                >
                                    {!npc.image_path &&
                                        npc.name.charAt(0)}
                                </div>

                                {/* Информация о НПС */}
                                <div style={{
                                    flex: 1,
                                    minWidth: 0,
                                    display: compact
                                        ? 'contents'
                                        : 'flex',
                                    flexDirection: 'column',
                                    gap: '0.75rem'
                                }}>
                                    <div style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        minWidth: 0,
                                        gap: '0.75rem'
                                    }}>

                                        {/* Имя и управление */}
                                        <div style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'flex-start',
                                            gap: compact
                                                ? '0.5rem'
                                                : '1rem'
                                        }}>
                                            <h3 style={{
                                                fontFamily: "'PT Serif', serif",
                                                margin: 0,
                                                fontSize: compact
                                                    ? '1.1rem'
                                                    : '1.5rem',
                                                fontWeight: 'bold',
                                                color: 'var(--text-light)',
                                                minWidth: 0
                                            }}>
                                                {npc.name}
                                            </h3>

                                            {isMaster && (
                                                <div style={{
                                                    display: 'flex',
                                                    gap: '0.5rem',
                                                    alignItems: 'center',
                                                    flexShrink: 0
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
                                                                    openPopoverId === npc.id
                                                                        ? null
                                                                        : npc.id
                                                                );
                                                            }}
                                                            title={
                                                                npc.is_visible_to_players
                                                                    ? 'Видна всем'
                                                                    : npc.visible_campaign_ids?.length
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
                                                                visible={npc.is_visible_to_players}
                                                            />
                                                        </button>

                                                        {openPopoverId === npc.id && (
                                                            <div style={{
                                                                position: 'absolute',
                                                                top: '100%',
                                                                right: 0,
                                                                marginTop: '0.5rem',
                                                                background: 'var(--panel-dark)',
                                                                border: '1px solid var(--border)',
                                                                borderRadius: '6px',
                                                                padding: '0.75rem',
                                                                minWidth: compact
                                                                    ? '180px'
                                                                    : '220px',
                                                                zIndex: 100,
                                                                boxShadow: '0 4px 12px rgba(0,0,0,0.4)'
                                                            }}>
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
                                                                            npc.is_visible_to_players
                                                                        )}
                                                                        onChange={(e) => {
                                                                            const newVal = e.target.checked;

                                                                            handleSaveVisibility(
                                                                                npc.id,
                                                                                newVal,
                                                                                newVal
                                                                                    ? []
                                                                                    : (npc.visible_campaign_ids || [])
                                                                            );
                                                                        }}
                                                                    />

                                                                    Видна всем
                                                                </label>

                                                                {!npc.is_visible_to_players &&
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
                                                                                            (npc.visible_campaign_ids || [])
                                                                                                .includes(c.id)
                                                                                        }
                                                                                        onChange={(e) => {
                                                                                            const current =
                                                                                                npc.visible_campaign_ids || [];

                                                                                            const newIds = e.target.checked
                                                                                                ? [...current, c.id]
                                                                                                : current.filter(
                                                                                                    id => id !== c.id
                                                                                                );

                                                                                            handleSaveVisibility(
                                                                                                npc.id,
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

                                                    {/* Редактирование только на главном экране */}
                                                    {!compact && (
                                                        <button
                                                            onClick={() => navigate(
                                                                `/worlds/${worldId}/npcs/${npc.id}/edit`
                                                            )}
                                                            style={{
                                                                padding: '0.4rem 1rem',
                                                                borderRadius: '6px',
                                                                border: '1px solid var(--border)',
                                                                background: 'transparent',
                                                                color: 'var(--text-light)',
                                                                cursor: 'pointer',
                                                                fontFamily: 'inherit',
                                                                fontSize: '0.9rem'
                                                            }}
                                                        >
                                                            Редактировать
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {/* Теги */}
                                        <div style={{
                                            display: 'flex',
                                            gap: '0.5rem',
                                            flexWrap: 'wrap',
                                            fontSize: '0.85rem'
                                        }}>
                                            {[
                                                npc.race,
                                                npc.gender
                                                    ? GENDER_MAP[npc.gender] || npc.gender
                                                    : null,
                                                npc.occupation,
                                                npc.residence
                                            ]
                                                .filter(Boolean)
                                                .map((tag, index) => (
                                                    <span
                                                        key={index}
                                                        style={{
                                                            background: compact
                                                                ? 'var(--sidebar-inner)'
                                                                : 'var(--panel-medium)',
                                                            padding: '0.25rem 0.6rem',
                                                            borderRadius: '4px',
                                                            color: 'var(--text-light)',
                                                            border: compact
                                                                ? '1px solid var(--sidebar-border)'
                                                                : undefined
                                                        }}
                                                    >
                                                        {tag}
                                                    </span>
                                                ))}
                                        </div>

                                        {/* Связанный МПС */}
                                        {isMaster && npc.linked_character_id && (
                                            <div style={{
                                                fontSize: '0.8rem',
                                                opacity: 0.8,
                                                color: 'var(--text-light)',
                                                marginTop: '0.5rem'
                                            }}>
                                                Связан с МПС:{' '}

                                                {compact ? (
                                                    <span>
                                                        {npc.linked_character_name}
                                                    </span>
                                                ) : (
                                                    <span
                                                        onClick={(e) => {
                                                            e.stopPropagation();

                                                            navigate(
                                                                `/worlds/${worldId}/characters/${npc.linked_character_id}/edit`
                                                            );
                                                        }}
                                                        style={{
                                                            color: 'var(--accent)',
                                                            textDecoration: 'underline',
                                                            cursor: 'pointer',
                                                            fontWeight: 500
                                                        }}
                                                    >
                                                        {npc.linked_character_name}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Описание НПС */}
                                    {npc.description && (
                                        <div style={{
                                            gridColumn: compact
                                                ? '1 / -1'
                                                : undefined,
                                            background: compact
                                                ? 'var(--sidebar-inner)'
                                                : 'var(--panel-medium)',
                                            padding: '0.75rem',
                                            borderRadius: '6px',
                                            fontSize: '0.95rem',
                                            lineHeight: '1.5',
                                            color: 'var(--text-light)',
                                            whiteSpace: compact
                                                ? 'pre-wrap'
                                                : undefined
                                        }}>
                                            {npc.description}
                                        </div>
                                    )}

                                    {/* Заметки мастера */}
                                    {isMaster && npc.master_notes && (
                                        <div style={{
                                            gridColumn: compact
                                                ? '1 / -1'
                                                : undefined,
                                            background: compact
                                                ? 'var(--bg-light)'
                                                : '#f5e6d3',
                                            color: compact
                                                ? 'var(--text-dark)'
                                                : '#2c1e1a',
                                            padding: '0.75rem',
                                            borderRadius: '6px',
                                            fontSize: '0.9rem',
                                            lineHeight: '1.5',
                                            border: compact
                                                ? '1px solid var(--accent)'
                                                : '1px solid #d4c5b0',
                                            whiteSpace: compact
                                                ? 'pre-wrap'
                                                : undefined
                                        }}>
                                            <strong style={{
                                                display: 'block',
                                                marginBottom: '0.25rem',
                                                fontSize: '0.85rem',
                                                color: compact
                                                    ? 'var(--panel-medium)'
                                                    : '#8b5a2b'
                                            }}>
                                                Заметки мастера:
                                            </strong>

                                            {npc.master_notes}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
