
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import { formatAbilityModifier } from '../utils/characterUtils.js';

function HeartIcon({ compact = false }) {
    return (
        <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke={compact ? 'var(--text-light)' : '#d4c5b0'}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l7.78-7.78a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
    );
}

function ShieldIcon({ compact = false }) {
    return (
        <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke={compact ? 'var(--text-light)' : '#d4c5b0'}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
    );
}

export default function CharactersList({
    worldId,
    isMaster,
    characterType = 'mpc',
    compact: compactMode = false
}) {
    // Компактный режим используется только для МПС
    const compact = compactMode && characterType === 'mpc';

    const [characters, setCharacters] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');

    const navigate = useNavigate();

    // Загрузка персонажей мира
    useEffect(() => {
        api.get(`/worlds/${worldId}/characters?type=${characterType}`)
            .then(res => setCharacters(res.data))
            .catch(err => console.error(err))
            .finally(() => setLoading(false));
    }, [worldId, characterType]);

    // Удаление персонажа
    const handleDelete = async (id) => {
        if (!confirm('Вы уверены, что хотите удалить этого персонажа?')) {
            return;
        }

        try {
            await api.delete(`/characters/${id}`);

            setCharacters(prev =>
                prev.filter(c => c.id !== id)
            );
        } catch (err) {
            alert(
                'Ошибка удаления: ' +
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

    // Поиск МПС в боковой панели
    const visibleCharacters = compact
        ? characters.filter(char =>
            [
                char.name,
                char.race,
                char.class
            ].some(value =>
                String(value ?? '')
                    .toLowerCase()
                    .includes(search.trim().toLowerCase())
            )
        )
        : characters;

    return (
        <div
            className={compact
                ? 'master-sidebar-content'
                : undefined}
            style={compact ? {
                minWidth: 0,
                overflowWrap: 'anywhere'
            } : undefined}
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
                    color: 'var(--text-light)'
                }}>
                    {characterType === 'mpc'
                        ? (compact
                            ? 'МПС'
                            : 'Персонажи Мастера (МПС)')
                        : 'Персонажи Игроков (ПС)'}
                </h2>

                {isMaster && !compact && (
                    <button
                        onClick={() =>
                            navigate(
                                `/worlds/${worldId}/characters/new?type=${characterType}`
                            )
                        }
                    >
                        + Создать {characterType === 'mpc'
                            ? 'МПС'
                            : 'ПС'}
                    </button>
                )}
            </div>

            {/* Поиск в компактном режиме */}
            {compact && (
                <input
                    aria-label="Поиск МПС"
                    placeholder="Поиск МПС..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        marginBottom: '1rem'
                    }}
                />
            )}

            {/* Список персонажей */}
            {visibleCharacters.length === 0 ? (
                <div
                    className="panel"
                    style={{
                        textAlign: 'center',
                        padding: '2rem'
                    }}
                >
                    {characters.length
                        ? 'Ничего не найдено'
                        : `В этом мире пока нет ${characterType === 'mpc'
                            ? 'персонажей мастера'
                            : 'персонажей игроков'
                        }`
                    }
                </div>
            ) : (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: compact
                        ? 'minmax(0, 1fr)'
                        : 'repeat(auto-fill, minmax(400px, 1fr))',
                    gap: '1rem'
                }}>
                    {visibleCharacters.map(char => {
                        const stats = char.stats || {};

                        return (
                            <div
                                key={char.id}
                                className="panel"
                                style={{
                                    padding: compact
                                        ? '0.75rem'
                                        : '1rem'
                                }}
                            >

                                {/* Шапка карточки */}
                                <div style={{
                                    display: 'flex',
                                    alignItems: compact
                                        ? 'flex-start'
                                        : undefined,
                                    gap: compact
                                        ? '0.75rem'
                                        : '1rem',
                                    marginBottom: '0.75rem'
                                }}>

                                    {/* Портрет */}
                                    <div style={{
                                        width: compact
                                            ? '72px'
                                            : '80px',
                                        height: compact
                                            ? '96px'
                                            : '100px',
                                        borderRadius: '8px',
                                        flexShrink: 0,
                                        background: char.image_path
                                            ? `url(http://localhost:3001${char.image_path}) center top/cover`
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
                                            : '2.5rem',
                                        fontFamily: "'PT Serif', serif"
                                    }}>
                                        {!char.image_path &&
                                            char.name.charAt(0)}
                                    </div>

                                    {/* Основная информация */}
                                    <div style={{
                                        flex: 1,
                                        minWidth: compact
                                            ? 0
                                            : undefined
                                    }}>

                                        {/* Имя персонажа */}
                                        <h3 style={{
                                            fontFamily: "'PT Serif', serif",
                                            margin: '0 0 0.25rem 0',
                                            fontSize: compact
                                                ? '1.1rem'
                                                : '1.2rem',
                                            color: 'var(--text-light)'
                                        }}>
                                            {char.name}
                                        </h3>

                                        {/* Раса, класс и уровень */}
                                        <p style={{
                                            fontSize: '0.85rem',
                                            opacity: 0.8,
                                            margin: '0 0 0.5rem 0',
                                            color: 'var(--text-light)'
                                        }}>
                                            {char.race || '—'} • {char.class || '—'} {char.level || '?'} ур.
                                        </p>

                                        {/* ОЗ и КБ */}
                                        <div style={{
                                            display: 'flex',
                                            gap: compact
                                                ? '0.75rem'
                                                : '1rem',
                                            fontSize: '0.85rem',
                                            alignItems: 'center',
                                            marginBottom: '0.5rem',
                                            color: 'var(--text-light)',
                                            flexWrap: compact
                                                ? 'wrap'
                                                : undefined
                                        }}>
                                            <div
                                                title="Очки здоровья"
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '0.35rem'
                                                }}
                                            >
                                                <HeartIcon compact={compact} />

                                                <span>
                                                    {stats.hp || 0}
                                                </span>
                                            </div>

                                            <div
                                                title="Класс брони"
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '0.35rem'
                                                }}
                                            >
                                                <ShieldIcon compact={compact} />

                                                <span>
                                                    {stats.ac || 0}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Связанный НПС */}
                                        {char.linked_npc && (
                                            <div style={{
                                                fontSize: '0.8rem',
                                                opacity: 0.8,
                                                color: 'var(--text-light)',
                                                marginTop: '0.5rem'
                                            }}>
                                                Связан с НПС:{' '}

                                                <span style={{
                                                    color: compact
                                                        ? 'var(--text-light)'
                                                        : 'var(--accent)',
                                                    textDecoration: compact
                                                        ? 'none'
                                                        : 'underline'
                                                }}>
                                                    {char.linked_npc.name}
                                                </span>
                                            </div>
                                        )}

                                        {/* Информация об игроке */}
                                        {char.player_email && (
                                            <div style={{
                                                fontSize: '0.8rem',
                                                opacity: 0.8,
                                                color: 'var(--text-light)',
                                                marginTop: '0.5rem'
                                            }}>
                                                Игрок:{' '}

                                                <strong>
                                                    {char.player_email}
                                                </strong>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Характеристики */}
                                <div style={{
                                    display: 'grid',
                                    gridTemplateColumns: compact
                                        ? 'repeat(3, minmax(0, 1fr))'
                                        : 'repeat(6, 1fr)',
                                    gap: '0.5rem',
                                    marginBottom: '0.75rem',
                                    padding: compact
                                        ? '0.75rem'
                                        : '0.5rem',
                                    background: compact
                                        ? 'var(--sidebar-inner)'
                                        : 'var(--panel-medium)',
                                    borderRadius: '6px',
                                    border: compact
                                        ? '1px solid var(--sidebar-border)'
                                        : undefined
                                }}>
                                    {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(stat => (
                                        <div
                                            key={stat}
                                            style={{
                                                textAlign: 'center',
                                                minWidth: compact
                                                    ? 0
                                                    : undefined
                                            }}
                                        >
                                            <div style={{
                                                fontSize: '0.7rem',
                                                opacity: 0.7,
                                                color: 'var(--text-light)',
                                                marginBottom: compact
                                                    ? '0.2rem'
                                                    : undefined
                                            }}>
                                                {stat === 'str' ? 'СИЛ'
                                                    : stat === 'dex' ? 'ЛОВ'
                                                        : stat === 'con' ? 'ТЕЛ'
                                                            : stat === 'int' ? 'ИНТ'
                                                                : stat === 'wis' ? 'МДР'
                                                                    : 'ХАР'}
                                            </div>

                                            <div style={{
                                                fontWeight: 'bold',
                                                fontSize: '0.9rem',
                                                color: 'var(--text-light)'
                                            }}>
                                                {formatAbilityModifier(stats[stat])}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Действия */}
                                {stats.actions && stats.actions.length > 0 && (
                                    <div style={{
                                        marginBottom: '0.75rem',
                                        ...(compact ? {
                                            borderTop: '1px solid var(--sidebar-border)',
                                            paddingTop: '0.75rem'
                                        } : {})
                                    }}>
                                        <h4 style={{
                                            fontFamily: "'PT Serif', serif",
                                            margin: '0 0 0.5rem 0',
                                            fontSize: '1rem',
                                            color: compact
                                                ? 'var(--text-light)'
                                                : '#c0392b'
                                        }}>
                                            Действия
                                        </h4>

                                        {(compact
                                            ? stats.actions
                                            : stats.actions.slice(0, 2)
                                        ).map((action, i) => (
                                            <div
                                                key={i}
                                                style={{
                                                    fontSize: '0.85rem',
                                                    marginBottom: compact
                                                        ? '0.5rem'
                                                        : '0.25rem',
                                                    color: 'var(--text-light)',
                                                    ...(compact ? {
                                                        background: 'transparent',
                                                        padding: '0.5rem 0',
                                                        lineHeight: '1.5',
                                                        whiteSpace: 'pre-wrap',
                                                        borderBottom:
                                                            i < stats.actions.length - 1
                                                                ? '1px solid var(--sidebar-border)'
                                                                : 'none'
                                                    } : {})
                                                }}
                                            >
                                                {compact ? (
                                                    <>
                                                        <strong style={{
                                                            display: 'block',
                                                            fontFamily: "'PT Serif', serif",
                                                            fontSize: '0.95rem',
                                                            marginBottom: '0.25rem',
                                                            color: 'var(--text-light)'
                                                        }}>
                                                            {action.name}
                                                        </strong>

                                                        <div>
                                                            {action.description}
                                                        </div>
                                                    </>
                                                ) : (
                                                    <>
                                                        <strong>
                                                            {action.name}:
                                                        </strong>{' '}

                                                        {`${(action.description || '').substring(0, 60)}...`}
                                                    </>
                                                )}
                                            </div>
                                        ))}

                                        {/* Сокращение списка на главном экране */}
                                        {!compact && stats.actions.length > 2 && (
                                            <div style={{
                                                fontSize: '0.8rem',
                                                opacity: 0.7,
                                                color: 'var(--text-light)'
                                            }}>
                                                И ещё {stats.actions.length - 2} действий...
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Управление только на главном экране */}
                                {isMaster && !compact && (
                                    <div style={{
                                        display: 'flex',
                                        gap: '0.5rem',
                                        marginTop: '0.5rem'
                                    }}>
                                        <button
                                            onClick={() =>
                                                navigate(
                                                    `/worlds/${worldId}/characters/${char.id}/edit`
                                                )
                                            }
                                            style={{
                                                flex: 1,
                                                padding: '0.5rem',
                                                borderRadius: '6px',
                                                border: '1px solid var(--border)',
                                                background: 'transparent',
                                                cursor: 'pointer',
                                                color: 'var(--text-light)'
                                            }}
                                        >
                                            Редактировать
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
