
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api.js';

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

const RARITY_COLORS = {
    'Обычный': '#9e9e9e',
    'Необычный': '#4a7c59',
    'Редкий': '#5a6b9c',
    'Очень редкий': '#7c5a9c',
    'Легендарный': '#c0392b',
    'Артефакт': '#8b5a2b',

    common: '#9e9e9e',
    uncommon: '#4a7c59',
    rare: '#5a6b9c',
    very_rare: '#7c5a9c',
    legendary: '#c0392b',
    artifact: '#8b5a2b'
};

const RARITY_MAP = {
    common: 'Обычный',
    uncommon: 'Необычный',
    rare: 'Редкий',
    very_rare: 'Очень редкий',
    legendary: 'Легендарный',
    artifact: 'Артефакт'
};

const TYPE_MAP = {
    weapon: 'Оружие',
    armor: 'Броня',
    potion: 'Зелье',
    scroll: 'Свиток',
    wand: 'Палочка',
    ring: 'Кольцо',
    wondrous: 'Чудодейственный предмет',
    tool: 'Инструмент',
    gear: 'Снаряжение',
    staff: 'Посох',
    rod: 'Жезл',
    amulet: 'Амулет'
};

// Перевод классов и рас для требований настройки
const ATTUNEMENT_MAP = {
    spellcaster: 'заклинателя',
    bard: 'барда',
    cleric: 'жреца',
    druid: 'друида',
    fighter: 'воина',
    monk: 'монаха',
    paladin: 'паладина',
    ranger: 'следопыта',
    rogue: 'плута',
    sorcerer: 'чародея',
    warlock: 'колдуна',
    wizard: 'волшебника',
    artificer: 'изобретателя',
    human: 'человека',
    elf: 'эльфа',
    dwarf: 'дварфа',
    halfling: 'полурослика',
    gnome: 'гнома',
    half_elf: 'полуэльфа',
    half_orc: 'полуорка',
    tiefling: 'тифлинга',
    dragonborn: 'драконорожденного'
};

// Перевод содержимого тегов
const translateTag = (text) => {
    if (!text) return text;

    let translated = text;

    Object.entries(ATTUNEMENT_MAP).forEach(([en, ru]) => {
        const regex = new RegExp(`\\b${en}\\b`, 'gi');
        translated = translated.replace(regex, ru);
    });

    if (translated.toLowerCase() === 'varies') {
        return 'Различно';
    }

    return translated;
};

export default function ItemsList({
    worldId,
    isMaster,
    compact = false
}) {
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const navigate = useNavigate();

    const [openPopoverId, setOpenPopoverId] = useState(null);
    const [campaigns, setCampaigns] = useState([]);

    // Загрузка предметов мира
    useEffect(() => {
        fetchItems();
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
            document.removeEventListener('mousedown', handler);
        };
    }, [openPopoverId]);

    const fetchItems = async () => {
        try {
            setLoading(true);
            setError('');

            const res = await api.get(
                `/worlds/${worldId}/items`
            );

            setItems(res.data);
        } catch (err) {
            setError(
                err.response?.data?.error || err.message
            );
        } finally {
            setLoading(false);
        }
    };

    // Сохранение видимости предмета
    const handleSaveVisibility = async (
        itemId,
        visibleToAll,
        selectedIds
    ) => {
        try {
            await api.patch(`/items/${itemId}/visibility`, {
                visible_to_all: visibleToAll,
                campaign_ids: selectedIds
            });

            setItems(prev =>
                prev.map(item =>
                    item.id === itemId
                        ? {
                            ...item,
                            is_visible_to_players: visibleToAll,
                            visible_campaign_ids: selectedIds
                        }
                        : item
                )
            );

            setOpenPopoverId(null);
        } catch (err) {
            alert(
                'Ошибка: ' +
                (err.response?.data?.error || err.message)
            );
        }
    };

    // Фильтрация и поиск предметов
    const filteredItems = items.filter(item => {
        const matchesFilter =
            filter === 'all' ||
            (filter === 'builtin' && item.is_builtin) ||
            (filter === 'custom' && !item.is_builtin);

        const query = compact
            ? search.trim().toLowerCase()
            : '';

        const rawRarity =
            item.rarity || item.properties?.rarity;

        const rawType =
            item.type || item.properties?.type;

        const matchesSearch = [
            item.name,
            rawRarity,
            RARITY_MAP[rawRarity],
            rawType,
            TYPE_MAP[rawType]
        ].some(value =>
            String(value ?? '')
                .toLowerCase()
                .includes(query)
        );

        return matchesFilter && matchesSearch;
    });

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

    return (
        <div
            className={compact
                ? 'master-sidebar-content'
                : undefined}
            style={{
                minWidth: compact ? 0 : undefined,
                overflowWrap: compact ? 'anywhere' : undefined
            }}
        >

            {/* Заголовок и фильтр */}
            <div style={{
                display: 'flex',
                alignItems: compact ? 'stretch' : 'center',
                flexDirection: compact ? 'column' : 'row',
                flexWrap: compact ? 'wrap' : undefined,
                gap: compact ? '0.75rem' : undefined,
                marginBottom: compact ? '0.75rem' : '1.5rem'
            }}>
                <h2 style={{
                    fontFamily: "'PT Serif', serif",
                    margin: 0,
                    color: 'var(--text-light)'
                }}>
                    Предметы
                </h2>

                {/* Фильтр */}
                <div style={{
                    marginLeft: compact ? 0 : 'auto',
                    display: 'flex',
                    gap: '0.5rem',
                    alignItems: 'center',
                    width: compact ? '100%' : undefined,
                    minWidth: 0
                }}>
                    <select
                        aria-label="Фильтр предметов"
                        value={filter}
                        onChange={e => setFilter(e.target.value)}
                        style={{
                            width: compact ? '100%' : undefined,
                            minWidth: 0,
                            boxSizing: 'border-box',
                            padding: '0.5rem 2.2rem 0.5rem 0.9rem',
                            borderRadius: '6px',
                            border: compact
                                ? '1px solid var(--sidebar-border)'
                                : '1px solid var(--text-dark)',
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
                            Все предметы
                        </option>

                        <option value="builtin">
                            Встроенные
                        </option>

                        <option value="custom">
                            Пользовательские
                        </option>
                    </select>

                    {/* Создание только на главном экране */}
                    {isMaster && !compact && (
                        <button
                            onClick={() =>
                                navigate(
                                    `/worlds/${worldId}/items/new`
                                )
                            }
                        >
                            + Добавить предмет
                        </button>
                    )}
                </div>
            </div>

            {/* Поиск в боковой панели */}
            {compact && (
                <input
                    aria-label="Поиск предметов"
                    placeholder="Поиск предметов..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        marginBottom: '1rem'
                    }}
                />
            )}

            {/* Список предметов */}
            {filteredItems.length === 0 ? (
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
                            ? 'Встроенные предметы отсутствуют'
                            : filter === 'custom'
                                ? 'Пользовательские предметы отсутствуют'
                                : 'В этом мире пока нет предметов'
                    }
                </div>
            ) : (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: compact
                        ? 'minmax(0, 1fr)'
                        : 'repeat(auto-fill, minmax(320px, 1fr))',
                    gap: '1rem'
                }}>
                    {filteredItems.map(item => {

                        // Разделение свойств на теги и описание
                        let displayProperties = [];
                        let descriptionExtras = [];

                        // Явное требование настройки
                        if (item.properties?.attunement_class) {
                            const rawClass =
                                item.properties.attunement_class
                                    .toLowerCase();

                            const ruClass =
                                ATTUNEMENT_MAP[rawClass] ||
                                item.properties.attunement_class;

                            displayProperties.push(
                                `Только для ${ruClass}`
                            );
                        }

                        // Свойства встроенных предметов
                        if (
                            item.properties &&
                            Array.isArray(item.properties.properties)
                        ) {
                            item.properties.properties.forEach(prop => {
                                const lowerProp = prop.toLowerCase();

                                const isAttunementReq =
                                    lowerProp.includes('attunement') ||
                                    Object.keys(ATTUNEMENT_MAP)
                                        .some(cls =>
                                            lowerProp.includes(cls)
                                        );

                                if (isAttunementReq) {
                                    let tagText = prop;

                                    if (
                                        !tagText.toLowerCase()
                                            .startsWith('только для')
                                    ) {
                                        tagText = `Только для ${tagText}`;
                                    }

                                    displayProperties.push(
                                        translateTag(tagText)
                                    );
                                } else {
                                    descriptionExtras.push(prop);
                                }
                            });
                        }

                        // Свойства пользовательских предметов
                        else if (Array.isArray(item.properties)) {
                            item.properties.forEach(prop => {
                                const lowerProp = prop.toLowerCase();

                                const isAttunementReq =
                                    lowerProp.includes('attunement') ||
                                    Object.keys(ATTUNEMENT_MAP)
                                        .some(cls =>
                                            lowerProp.includes(cls)
                                        );

                                if (isAttunementReq) {
                                    let tagText = prop;

                                    if (
                                        !tagText.toLowerCase()
                                            .startsWith('только для')
                                    ) {
                                        tagText = `Только для ${tagText}`;
                                    }

                                    displayProperties.push(
                                        translateTag(tagText)
                                    );
                                } else {
                                    descriptionExtras.push(prop);
                                }
                            });
                        }

                        // Автоматический тег проклятого предмета
                        if (
                            item.description &&
                            item.description.toLowerCase()
                                .includes('проклят')
                        ) {
                            displayProperties.push('Проклятый');
                        }

                        // Редкость
                        const rawRarity =
                            item.rarity ||
                            item.properties?.rarity;

                        const displayRarity =
                            RARITY_MAP[rawRarity] ||
                            rawRarity ||
                            '—';

                        const rarityColor =
                            RARITY_COLORS[rawRarity] ||
                            RARITY_COLORS[displayRarity] ||
                            '#666';

                        // Тип предмета
                        const rawType =
                            item.type ||
                            item.properties?.type;

                        const displayType =
                            TYPE_MAP[rawType] ||
                            rawType;

                        // Формирование полного описания
                        let fullDescription =
                            item.description || '';

                        // Механические свойства
                        if (
                            item.properties &&
                            typeof item.properties === 'object'
                        ) {
                            const mechanics = [];

                            if (item.properties.damage) {
                                mechanics.push(
                                    `Урон: ${item.properties.damage}`
                                );
                            }

                            if (item.properties.magic_bonus) {
                                mechanics.push(
                                    `Магический бонус: +${item.properties.magic_bonus}`
                                );
                            }

                            if (item.properties.charges) {
                                mechanics.push(
                                    `Зарядов: ${item.properties.charges}`
                                );
                            }

                            const allExtras = [
                                ...mechanics,
                                ...descriptionExtras
                            ];

                            if (allExtras.length > 0) {
                                const extraText =
                                    allExtras.join('\n');

                                fullDescription = fullDescription
                                    ? `${fullDescription}\n\n${extraText}`
                                    : extraText;
                            }
                        }

                        // Вес и стоимость
                        const weight =
                            item.weight ??
                            item.properties?.weight;

                        const cost =
                            item.cost ??
                            item.properties?.cost;

                        return (
                            <div
                                key={item.id}
                                className="panel"
                                style={{
                                    padding: compact
                                        ? '0.75rem'
                                        : '1rem',
                                    ...(compact ? {
                                        minWidth: 0,
                                        overflowWrap: 'anywhere',
                                        background: 'var(--sidebar-card)',
                                        border: '1px solid var(--sidebar-border)',
                                        borderRadius: 'var(--sidebar-radius)',
                                        boxShadow: 'var(--sidebar-shadow)'
                                    } : {})
                                }}
                            >

                                {/* Шапка карточки */}
                                <div style={{
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: compact
                                        ? '0.75rem'
                                        : '1rem',
                                    marginBottom: '0.75rem'
                                }}>

                                    {/* Изображение предмета */}
                                    <div
                                        onClick={() =>
                                            item.image_path &&
                                            window.open(
                                                `http://localhost:3001${item.image_path}`,
                                                '_blank'
                                            )
                                        }
                                        style={{
                                            width: compact
                                                ? '72px'
                                                : '80px',
                                            height: compact
                                                ? '72px'
                                                : '80px',
                                            borderRadius: '8px',
                                            background: item.image_path
                                                ? `url(http://localhost:3001${item.image_path}) center/cover`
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
                                            fontFamily: "'PT Serif', serif",
                                            flexShrink: 0,
                                            cursor: item.image_path
                                                ? 'pointer'
                                                : 'default'
                                        }}
                                        title={item.image_path
                                            ? 'Нажмите для просмотра'
                                            : ''}
                                    >
                                        {!item.image_path &&
                                            (item.name || '?').charAt(0)}
                                    </div>

                                    {/* Основная информация */}
                                    <div style={{
                                        flex: 1,
                                        minWidth: 0
                                    }}>

                                        {/* Название и глазик */}
                                        <div style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'flex-start',
                                            gap: '0.5rem'
                                        }}>
                                            <h3 style={{
                                                fontFamily: "'PT Serif', serif",
                                                margin: 0,
                                                fontSize: '1.1rem',
                                                flex: 1,
                                                minWidth: 0,
                                                color: 'var(--text-light)'
                                            }}>
                                                {item.name || 'Без названия'}
                                            </h3>

                                            {/* Управление видимостью */}
                                            {isMaster && (
                                                <div
                                                    className="visibility-popover"
                                                    style={{
                                                        position: 'relative',
                                                        display: 'inline-block',
                                                        flexShrink: 0
                                                    }}
                                                >
                                                    <button
                                                        onClick={e => {
                                                            e.stopPropagation();

                                                            setOpenPopoverId(
                                                                openPopoverId === item.id
                                                                    ? null
                                                                    : item.id
                                                            );
                                                        }}
                                                        title={
                                                            item.is_visible_to_players
                                                                ? 'Виден всем'
                                                                : item.visible_campaign_ids?.length
                                                                    ? 'Виден избранным кампаниям'
                                                                    : 'Скрыт от игроков'
                                                        }
                                                        aria-label="Настроить видимость предмета"
                                                        style={{
                                                            background: 'transparent',
                                                            border: '1px solid var(--border)',
                                                            padding: '0.3rem',
                                                            borderRadius: '6px',
                                                            cursor: 'pointer',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center'
                                                        }}
                                                    >
                                                        <EyeIcon
                                                            visible={
                                                                item.is_visible_to_players
                                                            }
                                                            compact={compact}
                                                        />
                                                    </button>

                                                    {/* Попап видимости */}
                                                    {openPopoverId === item.id && (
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
                                                            width: compact
                                                                ? '200px'
                                                                : undefined,
                                                            minWidth: compact
                                                                ? undefined
                                                                : '220px',
                                                            boxSizing: 'border-box',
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
                                                                        item.is_visible_to_players
                                                                    )}
                                                                    onChange={e => {
                                                                        const newVal =
                                                                            e.target.checked;

                                                                        handleSaveVisibility(
                                                                            item.id,
                                                                            newVal,
                                                                            newVal
                                                                                ? []
                                                                                : (
                                                                                    item.visible_campaign_ids ||
                                                                                    []
                                                                                )
                                                                        );
                                                                    }}
                                                                />

                                                                Виден всем
                                                            </label>

                                                            {/* Видимость по кампаниям */}
                                                            {!item.is_visible_to_players &&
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
                                                                                        (item.visible_campaign_ids || [])
                                                                                            .includes(c.id)
                                                                                    }
                                                                                    onChange={e => {
                                                                                        const current =
                                                                                            item.visible_campaign_ids || [];

                                                                                        const newIds = e.target.checked
                                                                                            ? [...current, c.id]
                                                                                            : current.filter(
                                                                                                id => id !== c.id
                                                                                            );

                                                                                        handleSaveVisibility(
                                                                                            item.id,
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
                                            )}
                                        </div>

                                        {/* Редкость и тип */}
                                        <div style={{
                                            display: 'flex',
                                            gap: '0.5rem',
                                            marginTop: '0.25rem',
                                            flexWrap: 'wrap',
                                            alignItems: 'center'
                                        }}>
                                            <span style={{
                                                fontSize: '0.8rem',
                                                padding: '0.15rem 0.5rem',
                                                borderRadius: '4px',
                                                background: rarityColor,
                                                color: 'white'
                                            }}>
                                                {displayRarity}
                                            </span>

                                            {displayType && (
                                                <span style={{
                                                    fontSize: '0.85rem',
                                                    opacity: 0.9,
                                                    color: 'var(--text-light)',
                                                    fontWeight: '500'
                                                }}>
                                                    {displayType}
                                                </span>
                                            )}
                                        </div>

                                        {/* Требование настройки */}
                                        {(
                                            item.properties?.attunement === true ||
                                            item.requires_attunement === true
                                        ) && (
                                                <div style={{
                                                    fontSize: '0.85rem',
                                                    fontStyle: 'italic',
                                                    opacity: 0.8,
                                                    marginTop: '0.25rem',
                                                    color: 'var(--text-light)'
                                                }}>
                                                    Требуется настройка
                                                </div>
                                            )}
                                    </div>
                                </div>

                                {/* Полное описание и механика */}
                                {fullDescription && (
                                    <div style={{
                                        fontSize: '0.9rem',
                                        lineHeight: compact
                                            ? '1.5'
                                            : '1.4',
                                        margin: '0 0 0.75rem 0',
                                        color: 'var(--text-light)',
                                        whiteSpace: 'pre-line',
                                        ...(compact ? {
                                            background: 'var(--sidebar-inner)',
                                            padding: '0.75rem',
                                            borderRadius: '6px'
                                        } : {})
                                    }}>
                                        {fullDescription}
                                    </div>
                                )}

                                {/* Источник предмета */}
                                {item.is_builtin && (
                                    <span style={{
                                        display: 'inline-block',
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
                                        marginBottom: '0.5rem',
                                        color: 'var(--text-light)'
                                    }}>
                                        Встроенный
                                    </span>
                                )}

                                {/* Дополнительные теги */}
                                {displayProperties.length > 0 && (
                                    <div style={{
                                        display: 'flex',
                                        flexWrap: 'wrap',
                                        gap: '0.4rem',
                                        marginBottom: '0.75rem'
                                    }}>
                                        {displayProperties.map((p, i) => (
                                            <span
                                                key={i}
                                                style={{
                                                    background: compact
                                                        ? 'var(--sidebar-inner)'
                                                        : 'var(--panel-medium)',
                                                    border: compact
                                                        ? '1px solid var(--sidebar-border)'
                                                        : undefined,
                                                    padding: '0.2rem 0.5rem',
                                                    borderRadius: '4px',
                                                    fontSize: '0.8rem',
                                                    color: 'var(--text-light)'
                                                }}
                                            >
                                                {p}
                                            </span>
                                        ))}
                                    </div>
                                )}

                                {/* Вес и стоимость */}
                                {(weight !== undefined || cost) && (
                                    <div style={{
                                        fontSize: '0.8rem',
                                        opacity: 0.7,
                                        display: 'flex',
                                        flexWrap: compact
                                            ? 'wrap'
                                            : undefined,
                                        gap: compact
                                            ? '0.5rem'
                                            : '1rem',
                                        borderTop: compact
                                            ? '1px solid var(--sidebar-border)'
                                            : '1px solid var(--border)',
                                        paddingTop: '0.5rem',
                                        color: 'var(--text-light)'
                                    }}>
                                        {weight !== undefined && (
                                            <span>
                                                Вес: {weight} фнт.
                                            </span>
                                        )}

                                        {cost && (
                                            <span>
                                                Стоимость: {cost}
                                            </span>
                                        )}
                                    </div>
                                )}

                                {/* Редактирование только на главном экране */}
                                {isMaster &&
                                    !compact &&
                                    !item.is_builtin && (
                                        <button
                                            onClick={() =>
                                                navigate(
                                                    `/worlds/${worldId}/items/${item.id}/edit`
                                                )
                                            }
                                            style={{
                                                width: '100%',
                                                marginTop: '0.75rem',
                                                padding: '0.5rem',
                                                borderRadius: '6px',
                                                border: '1px solid var(--border)',
                                                background: 'transparent',
                                                color: 'var(--text-light)',
                                                cursor: 'pointer'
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
