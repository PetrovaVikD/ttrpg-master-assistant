
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api.js';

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

export default function BestiaryList({
    worldId,
    isMaster,
    compact = false
}) {
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [creatures, setCreatures] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const navigate = useNavigate();

    // Загрузка существ мира
    useEffect(() => {
        setLoading(true);
        setError('');

        api.get(`/worlds/${worldId}/creatures`)
            .then(res => setCreatures(res.data))
            .catch(err => setError(
                err.response?.data?.error || err.message
            ))
            .finally(() => setLoading(false));
    }, [worldId]);

    // Фильтрация и поиск существ
    const filteredCreatures = creatures.filter(creature => {
        const matchesFilter =
            filter === 'all' ||
            (filter === 'builtin' && creature.is_builtin) ||
            (filter === 'custom' && !creature.is_builtin);

        const query = compact
            ? search.trim().toLowerCase()
            : '';

        const matchesSearch = [
            creature.name,
            creature.type,
            creature.stats?.size,
            creature.stats?.alignment
        ].some(value =>
            String(value ?? '')
                .toLowerCase()
                .includes(query)
        );

        return matchesFilter && matchesSearch;
    });

    // Состояние загрузки
    if (loading) {
        return (
            <div style={{
                padding: '2rem',
                color: compact
                    ? 'var(--text-light)'
                    : undefined
            }}>
                Загрузка существ...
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

            {/* Заголовок и фильтр */}
            <div style={{
                display: 'flex',
                flexDirection: compact
                    ? 'column'
                    : 'row',
                alignItems: compact
                    ? 'stretch'
                    : 'center',
                gap: compact
                    ? '0.75rem'
                    : undefined,
                marginBottom: compact
                    ? '0.75rem'
                    : '1.5rem'
            }}>
                <h2 style={{
                    fontFamily: "'PT Serif', serif",
                    margin: 0,
                    color: 'var(--text-light)'
                }}>
                    Бестиарий
                </h2>

                <div style={{
                    marginLeft: compact
                        ? 0
                        : 'auto',
                    display: 'flex',
                    gap: '0.5rem',
                    alignItems: 'center',
                    width: compact
                        ? '100%'
                        : undefined,
                    minWidth: 0
                }}>

                    {/* Фильтр существ */}
                    <select
                        aria-label="Фильтр существ"
                        value={filter}
                        onChange={e => setFilter(e.target.value)}
                        style={{
                            padding: '0.5rem 2.2rem 0.5rem 0.9rem',
                            borderRadius: '6px',
                            border: compact
                                ? '1px solid var(--sidebar-border)'
                                : '1px solid var(--text-dark)',
                            width: compact
                                ? '100%'
                                : undefined,
                            minWidth: 0,
                            boxSizing: 'border-box',
                            background: compact
                                ? 'var(--bg-light)'
                                : '#f5e6d3',
                            color: 'var(--text-dark)',
                            fontFamily: "'PT Serif', serif",
                            fontSize: '0.95rem',
                            cursor: 'pointer',
                            appearance: 'none',
                            WebkitAppearance: 'none',
                            backgroundImage: `url("data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMiIgaGVpZ2h0PSIxMiIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiMyYzFlMWEiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cG9seWxpbmUgcG9pbnRzPSI2IDkgMTIgMTUgMTggOSIvPjwvc3ZnPg==")`,
                            backgroundRepeat: 'no-repeat',
                            backgroundPosition: 'right 0.7rem center'
                        }}
                    >
                        <option value="all">
                            Все существа
                        </option>

                        <option value="builtin">
                            Встроенный бестиарий
                        </option>

                        <option value="custom">
                            Пользовательский бестиарий
                        </option>
                    </select>

                    {/* Создание только на главном экране */}
                    {isMaster && !compact && (
                        <button
                            onClick={() => navigate(
                                `/worlds/${worldId}/bestiary/new`
                            )}
                        >
                            + Создать существо
                        </button>
                    )}
                </div>
            </div>

            {/* Поиск в компактном режиме */}
            {compact && (
                <input
                    aria-label="Поиск существ"
                    placeholder="Поиск существ..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        marginBottom: '1rem'
                    }}
                />
            )}

            {/* Список существ */}
            {filteredCreatures.length === 0 ? (
                <div
                    className="panel"
                    style={{
                        textAlign: 'center',
                        padding: '2rem'
                    }}
                >
                    {compact && search.trim()
                        ? 'Ничего не найдено'
                        : filter === 'builtin'
                            ? 'Встроенный бестиарий пуст'
                            : filter === 'custom'
                                ? 'Пользовательский бестиарий пуст'
                                : 'В этом мире пока нет существ'}
                </div>
            ) : (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: compact
                        ? 'minmax(0, 1fr)'
                        : 'repeat(auto-fill, minmax(400px, 1fr))',
                    gap: '1rem'
                }}>
                    {filteredCreatures.map(creature => {
                        const stats = creature.stats || {};

                        // Размер существа
                        const sizeMap = {
                            Tiny: 'Крошечный',
                            Small: 'Маленький',
                            Medium: 'Средний',
                            Large: 'Большой',
                            Huge: 'Огромный',
                            Gargantuan: 'Гигантский'
                        };

                        const displaySize =
                            sizeMap[stats.size] ||
                            stats.size ||
                            '—';

                        // Мировоззрение
                        const displayAlignment = stats.alignment
                            ? stats.alignment.charAt(0).toUpperCase() +
                            stats.alignment.slice(1)
                            : '';

                        // Скорость перемещения
                        let displaySpeed = '—';

                        if (typeof stats.speed === 'string') {
                            displaySpeed = stats.speed;
                        } else if (
                            typeof stats.speed === 'object' &&
                            stats.speed !== null
                        ) {
                            const speedLabels = {
                                walk: 'Ходьба',
                                fly: 'Полёт',
                                swim: 'Плавание',
                                climb: 'Лазание',
                                burrow: 'Копание'
                            };

                            displaySpeed = Object.entries(stats.speed)
                                .map(([type, val]) =>
                                    `${speedLabels[type] || type}: ${val} фт.`
                                )
                                .join(', ');
                        }

                        // Навыки существа
                        const skillsData = stats.skills || {};

                        const skillLabels = {
                            arcana: 'Магия',
                            deception: 'Обман',
                            perception: 'Восприятие',
                            stealth: 'Скрытность',
                            athletics: 'Атлетика',
                            acrobatics: 'Акробатика',
                            insight: 'Проницательность',
                            intimidation: 'Запугивание',
                            history: 'История',
                            medicine: 'Медицина',
                            nature: 'Природа',
                            religion: 'Религия',
                            sleight_of_hand: 'Ловкость рук',
                            survival: 'Выживание',
                            performance: 'Выступление',
                            animal_handling: 'Уход за животными'
                        };

                        const formattedSkills =
                            Object.entries(skillsData)
                                .map(([key, val]) => {
                                    const label =
                                        skillLabels[key.toLowerCase()] ||
                                        key;

                                    const mod = val >= 0
                                        ? `+${val}`
                                        : val;

                                    return `${label} ${mod}`;
                                });

                        // Дополнительные характеристики
                        const actions = stats.actions || [];
                        const bonusActions = stats.bonus_actions || [];
                        const traits = stats.traits || [];

                        const dmgResist =
                            stats.damage_resistances || [];

                        const dmgImmune =
                            stats.damage_immunities || [];

                        const condImmune =
                            stats.condition_immunities || [];

                        return (
                            <div
                                key={creature.id}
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

                                    {/* Изображение существа */}
                                    <div
                                        onClick={() =>
                                            creature.image_path &&
                                            window.open(
                                                `http://localhost:3001${creature.image_path}`,
                                                '_blank'
                                            )
                                        }
                                        style={{
                                            width: compact
                                                ? '72px'
                                                : '100px',
                                            height: compact
                                                ? '96px'
                                                : '120px',
                                            borderRadius: '8px',
                                            background: creature.image_path
                                                ? `url(http://localhost:3001${creature.image_path}) center top/cover`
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
                                                : '3rem',
                                            fontFamily: "'PT Serif', serif",
                                            flexShrink: 0,
                                            cursor: creature.image_path
                                                ? 'pointer'
                                                : 'default'
                                        }}
                                        title={creature.image_path
                                            ? 'Нажмите для просмотра'
                                            : ''}
                                    >
                                        {!creature.image_path &&
                                            creature.name.charAt(0)}
                                    </div>

                                    {/* Основная информация */}
                                    <div style={{
                                        flex: 1,
                                        minWidth: 0
                                    }}>

                                        {/* Название существа */}
                                        <h3 style={{
                                            fontFamily: "'PT Serif', serif",
                                            margin: '0 0 0.25rem 0',
                                            fontSize: compact
                                                ? '1.1rem'
                                                : '1.2rem',
                                            color: 'var(--text-light)'
                                        }}>
                                            {creature.name}
                                        </h3>

                                        {/* Размер, тип и мировоззрение */}
                                        <p style={{
                                            fontSize: '0.85rem',
                                            opacity: 0.8,
                                            margin: '0 0 0.25rem 0',
                                            color: 'var(--text-light)'
                                        }}>
                                            {displaySize}{' '}
                                            {creature.type || '—'}
                                            {displayAlignment
                                                ? `, ${displayAlignment}`
                                                : ''}
                                        </p>

                                        {/* Класс брони и хиты */}
                                        <div style={{
                                            display: 'flex',
                                            flexWrap: compact
                                                ? 'wrap'
                                                : undefined,
                                            gap: compact
                                                ? '0.5rem'
                                                : '1rem',
                                            fontSize: '0.85rem',
                                            alignItems: 'center',
                                            marginBottom: '0.5rem',
                                            color: 'var(--text-light)'
                                        }}>
                                            <div style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.35rem'
                                            }}>
                                                <ShieldIcon compact={compact} />

                                                <span>
                                                    КБ {stats.ac ?? '—'}
                                                </span>
                                            </div>

                                            <div style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.35rem'
                                            }}>
                                                <HeartIcon compact={compact} />

                                                <span>
                                                    {stats.hp ?? '—'} хитов
                                                </span>
                                            </div>
                                        </div>

                                        {/* Скорость */}
                                        <div style={{
                                            fontSize: '0.8rem',
                                            opacity: 0.7,
                                            color: 'var(--text-light)'
                                        }}>
                                            Скорость: {displaySpeed}
                                        </div>

                                        {/* Метка встроенного существа */}
                                        {creature.is_builtin && (
                                            <span style={{
                                                display: 'inline-block',
                                                marginTop: '0.5rem',
                                                fontSize: '0.75rem',
                                                padding: '0.2rem 0.5rem',
                                                borderRadius: '4px',
                                                background: compact
                                                    ? 'var(--sidebar-inner)'
                                                    : 'var(--panel-medium)',
                                                border: compact
                                                    ? '1px solid var(--sidebar-border)'
                                                    : undefined,
                                                opacity: 0.8,
                                                color: 'var(--text-light)'
                                            }}>
                                                Встроенный
                                            </span>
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
                                    {[
                                        'str',
                                        'dex',
                                        'con',
                                        'int',
                                        'wis',
                                        'cha'
                                    ].map(stat => {
                                        const labels = {
                                            str: 'СИЛ',
                                            dex: 'ЛОВ',
                                            con: 'ТЕЛ',
                                            int: 'ИНТ',
                                            wis: 'МУД',
                                            cha: 'ХАР'
                                        };

                                        let value = '—';

                                        // Поддержка встроенных существ
                                        if (
                                            stats.ability_scores &&
                                            typeof stats.ability_scores === 'object'
                                        ) {
                                            const fullKeyMap = {
                                                str: 'strength',
                                                dex: 'dexterity',
                                                con: 'constitution',
                                                int: 'intelligence',
                                                wis: 'wisdom',
                                                cha: 'charisma'
                                            };

                                            value =
                                                stats.ability_scores[fullKeyMap[stat]] ??
                                                stats.ability_scores[stat] ??
                                                '—';
                                        }

                                        // Поддержка пользовательских существ
                                        else if (stats[stat] !== undefined) {
                                            value = stats[stat];
                                        }

                                        return (
                                            <div
                                                key={stat}
                                                style={{
                                                    textAlign: 'center',
                                                    minWidth: 0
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
                                                    {labels[stat]}
                                                </div>

                                                <div style={{
                                                    fontWeight: 'bold',
                                                    color: 'var(--text-light)'
                                                }}>
                                                    {value}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Уровень опасности */}
                                {stats.cr !== undefined && (
                                    <div style={{
                                        fontSize: '0.85rem',
                                        marginBottom: '0.75rem',
                                        color: 'var(--text-light)'
                                    }}>
                                        <strong>
                                            Уровень опасности:
                                        </strong>{' '}

                                        {stats.cr}

                                        {stats.xp !== undefined
                                            ? ` (${stats.xp} опыта)`
                                            : ''}
                                    </div>
                                )}

                                {/* Особенности существа */}
                                {traits.length > 0 && (
                                    <div style={{
                                        fontSize: '0.85rem',
                                        marginBottom: '0.75rem',
                                        lineHeight: '1.5',
                                        color: 'var(--text-light)',
                                        ...(compact ? {
                                            borderTop: '1px solid var(--sidebar-border)',
                                            paddingTop: '0.75rem'
                                        } : {})
                                    }}>
                                        {traits.map((t, i) => (
                                            <div
                                                key={i}
                                                style={compact ? {
                                                    marginBottom: '0.5rem',
                                                    whiteSpace: 'pre-wrap'
                                                } : undefined}
                                            >
                                                <strong>
                                                    Особенность:
                                                </strong>{' '}

                                                {t}
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Чувства и языки */}
                                {(stats.senses || stats.languages) && (
                                    <div style={{
                                        fontSize: '0.85rem',
                                        marginBottom: '0.75rem',
                                        lineHeight: '1.5',
                                        color: 'var(--text-light)'
                                    }}>
                                        {stats.senses && (
                                            <div>
                                                <strong>
                                                    Чувства:
                                                </strong>{' '}

                                                {stats.senses}
                                            </div>
                                        )}

                                        {stats.languages && (
                                            <div>
                                                <strong>
                                                    Языки:
                                                </strong>{' '}

                                                {stats.languages}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Сопротивления и иммунитеты */}
                                {(
                                    dmgResist.length > 0 ||
                                    dmgImmune.length > 0 ||
                                    condImmune.length > 0
                                ) && (
                                        <div style={{
                                            fontSize: '0.85rem',
                                            marginBottom: '0.75rem',
                                            lineHeight: '1.5',
                                            color: 'var(--text-light)',
                                            ...(compact ? {
                                                background: 'var(--sidebar-inner)',
                                                padding: '0.75rem',
                                                borderRadius: '6px'
                                            } : {})
                                        }}>
                                            {dmgResist.length > 0 && (
                                                <div>
                                                    <strong>
                                                        Сопротивления:
                                                    </strong>{' '}

                                                    {dmgResist.join(', ')}
                                                </div>
                                            )}

                                            {dmgImmune.length > 0 && (
                                                <div>
                                                    <strong>
                                                        Иммунитеты (урон):
                                                    </strong>{' '}

                                                    {dmgImmune.join(', ')}
                                                </div>
                                            )}

                                            {condImmune.length > 0 && (
                                                <div>
                                                    <strong>
                                                        Иммунитеты (состояния):
                                                    </strong>{' '}

                                                    {condImmune.join(', ')}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                {/* Навыки */}
                                {formattedSkills.length > 0 && (
                                    <div style={{
                                        marginBottom: '0.75rem'
                                    }}>
                                        <h4 style={{
                                            fontFamily: "'PT Serif', serif",
                                            margin: '0 0 0.5rem 0',
                                            fontSize: '1rem',
                                            color: compact
                                                ? 'var(--text-light)'
                                                : '#c0392b'
                                        }}>
                                            Навыки
                                        </h4>

                                        <div style={{
                                            display: 'flex',
                                            flexWrap: 'wrap',
                                            gap: '0.4rem'
                                        }}>
                                            {formattedSkills.map((s, i) => (
                                                <span
                                                    key={i}
                                                    style={{
                                                        background: compact
                                                            ? 'var(--sidebar-inner)'
                                                            : 'var(--panel-medium)',
                                                        padding: '0.25rem 0.5rem',
                                                        borderRadius: '4px',
                                                        fontSize: '0.85rem',
                                                        color: 'var(--text-light)',
                                                        border: compact
                                                            ? '1px solid var(--sidebar-border)'
                                                            : undefined
                                                    }}
                                                >
                                                    {s}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Действия */}
                                {actions.length > 0 && (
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

                                        {actions.map((action, i) => {
                                            let desc =
                                                action.description || '';

                                            // Формирование описания,
                                            // если оно отсутствует
                                            if (!desc) {
                                                const parts = [];

                                                if (action.attack_bonus != null) {
                                                    const bonus =
                                                        Number(action.attack_bonus);

                                                    parts.push(
                                                        `Попадание: ${bonus >= 0 ? '+' : ''}${bonus}.`
                                                    );
                                                }

                                                if (action.damage) {
                                                    parts.push(
                                                        `Урон: ${action.damage}.`
                                                    );
                                                }

                                                desc = parts.join(' ');
                                            }

                                            return (
                                                <div
                                                    key={i}
                                                    style={{
                                                        marginBottom: '0.5rem',
                                                        paddingBottom: '0.5rem',
                                                        borderBottom:
                                                            i < actions.length - 1
                                                                ? '1px solid var(--border)'
                                                                : 'none',
                                                        ...(compact ? {
                                                            background: 'transparent',
                                                            padding: '0.5rem 0',
                                                            borderBottom:
                                                                i < actions.length - 1
                                                                    ? '1px solid var(--sidebar-border)'
                                                                    : 'none',
                                                            whiteSpace: 'pre-wrap'
                                                        } : {})
                                                    }}
                                                >
                                                    <strong style={{
                                                        fontFamily: "'PT Serif', serif",
                                                        fontSize: '0.95rem',
                                                        color: 'var(--text-light)',
                                                        display: compact
                                                            ? 'block'
                                                            : undefined
                                                    }}>
                                                        {action.name}
                                                        {!compact && '.'}
                                                    </strong>

                                                    <p style={{
                                                        fontSize: '0.85rem',
                                                        margin: '0.25rem 0 0 0',
                                                        lineHeight: compact
                                                            ? '1.5'
                                                            : '1.4',
                                                        color: 'var(--text-light)'
                                                    }}>
                                                        {desc}
                                                    </p>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* Бонусные действия */}
                                {bonusActions.length > 0 && (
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
                                            Бонусные действия
                                        </h4>

                                        {bonusActions.map((ba, i) => (
                                            <div
                                                key={i}
                                                style={{
                                                    marginBottom: '0.5rem',
                                                    ...(compact ? {
                                                        background: 'transparent',
                                                        padding: '0.5rem 0',
                                                        whiteSpace: 'pre-wrap',
                                                        borderBottom:
                                                            i < bonusActions.length - 1
                                                                ? '1px solid var(--sidebar-border)'
                                                                : 'none'
                                                    } : {})
                                                }}
                                            >
                                                <strong style={{
                                                    fontFamily: "'PT Serif', serif",
                                                    fontSize: '0.95rem',
                                                    color: 'var(--text-light)',
                                                    display: compact
                                                        ? 'block'
                                                        : undefined
                                                }}>
                                                    {ba.name}
                                                    {!compact && '.'}
                                                </strong>

                                                <p style={{
                                                    fontSize: '0.85rem',
                                                    margin: '0.25rem 0 0 0',
                                                    lineHeight: compact
                                                        ? '1.5'
                                                        : '1.4',
                                                    color: 'var(--text-light)'
                                                }}>
                                                    {ba.description}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Описание существа */}
                                {creature.description && (
                                    <>
                                        {!compact && (
                                            <hr style={{
                                                border: 'none',
                                                borderTop: '1px solid var(--border)',
                                                margin: '1rem 0'
                                            }} />
                                        )}

                                        <p style={{
                                            fontSize: '0.9rem',
                                            lineHeight: compact
                                                ? '1.5'
                                                : '1.4',
                                            margin: 0,
                                            fontStyle: 'italic',
                                            opacity: compact
                                                ? 1
                                                : 0.7,
                                            color: 'var(--text-light)',
                                            ...(compact ? {
                                                background: 'var(--sidebar-inner)',
                                                padding: '0.75rem',
                                                borderRadius: '6px',
                                                whiteSpace: 'pre-wrap'
                                            } : {})
                                        }}>
                                            {creature.description}
                                        </p>
                                    </>
                                )}

                                {/* Редактирование только на главном экране */}
                                {isMaster &&
                                    !compact &&
                                    !creature.is_builtin && (
                                        <button
                                            onClick={() => navigate(
                                                `/worlds/${worldId}/bestiary/${creature.id}/edit`
                                            )}
                                            style={{
                                                width: '100%',
                                                padding: '0.5rem',
                                                borderRadius: '6px',
                                                border: '1px solid var(--border)',
                                                background: 'transparent',
                                                color: 'var(--text-light)',
                                                cursor: 'pointer',
                                                fontFamily: 'inherit',
                                                fontSize: '0.9rem',
                                                marginTop: '0.5rem'
                                            }}
                                        >
                                            Редактировать
                                        </button>
                                    )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
