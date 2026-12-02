import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const DEMO_ITEMS = [
    {
        id: 3,
        name: 'Плащ неуловимости',
        type: 'Чудодейственный предмет',
        rarity: 'Редкий',
        requires_attunement: true,
        weight: 1,
        cost: '—',
        image_path: null,
        description: 'Пока вы носите этот плащ, вы получаете преимущество на проверки Ловкости (Скрытность).',
        properties: ['Требуется настройка'],
        is_visible_to_players: false,
        is_builtin: true,
    },
    {
        id: 4,
        name: 'Амулет Маска',
        type: 'Амулет',
        rarity: 'Легендарный',
        requires_attunement: true,
        weight: 0.2,
        cost: '—',
        image_path: 'https://i.pinimg.com/736x/c7/d4/de/c7d4dee5bba32e95f48860951c254fd4.jpg',
        description: 'Древний артефакт культа Маска. Позволяет носителю принимать облик любого существа, которого он видел.',
        properties: ['Требуется настройка', 'Проклятый'],
        is_visible_to_players: false,
        is_builtin: false,
    },
    {
        id: 5,
        name: 'Перчатки тенехода',
        type: 'Чудодейственный предмет',
        rarity: 'Очень редкий',
        requires_attunement: true,
        weight: 0.5,
        cost: '—',
        image_path: null,
        description: 'Позволяют проходить сквозь тени как сквозь двери. Переносит владельца в любую тень в пределах 60 фт.',
        properties: ['Требуется настройка'],
        is_visible_to_players: true,
        is_builtin: false,
    },
];

function EyeIcon({ visible }) {
    const color = visible ? '#d4c5b0' : '#8b0000';
    return visible ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
        </svg>
    ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" />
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
};

export default function ItemsList({ worldId, isMaster }) {
    const [items, setItems] = useState(DEMO_ITEMS);
    const [filter, setFilter] = useState('all');
    const navigate = useNavigate();

    const handleToggleVisibility = (id) => {
        setItems(items.map(i => i.id === id ? { ...i, is_visible_to_players: !i.is_visible_to_players } : i));
    };

    const filteredItems = filter === 'all'
        ? items
        : filter === 'builtin'
            ? items.filter(i => i.is_builtin)
            : items.filter(i => !i.is_builtin);

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h2 style={{ fontFamily: "'PT Serif', serif", margin: 0 }}>Предметы</h2>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <select
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        style={{ padding: '0.4rem 0.75rem', borderRadius: '6px', border: '1px solid var(--border)', background: 'transparent', fontFamily: 'inherit', fontSize: '0.9rem' }}
                    >
                        <option value="all">Все предметы</option>
                        <option value="builtin">Встроенные (системные)</option>
                        <option value="custom">Пользовательские (магические)</option>
                    </select>
                    {isMaster && (
                        <button onClick={() => navigate(`/worlds/${worldId}/items/new`)}>+ Добавить предмет</button>
                    )}
                </div>
            </div>

            {filteredItems.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                    {filter === 'builtin' ? 'Встроенные предметы отсутствуют' : filter === 'custom' ? 'Пользовательские предметы отсутствуют' : 'В этом мире пока нет предметов'}
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
                    {filteredItems.map(item => (
                        <div key={item.id} className="panel" style={{ padding: '1rem' }}>
                            <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.75rem' }}>
                                <div style={{
                                    width: '80px', height: '80px', borderRadius: '8px', flexShrink: 0,
                                    background: item.image_path ? `url(${item.image_path}) center/cover` : '#4a3b32',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    color: '#8b7b6f', fontSize: '2rem', fontFamily: "'PT Serif', serif"
                                }}>
                                    {item.image_path ? null : item.name.charAt(0)}
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: 0, fontSize: '1.1rem', flex: 1 }}>{item.name}</h3>
                                        {isMaster && (
                                            <button
                                                onClick={() => handleToggleVisibility(item.id)}
                                                title={item.is_visible_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}
                                                style={{ background: 'transparent', border: '1px solid var(--border)', padding: '0.3rem', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                            >
                                                <EyeIcon visible={item.is_visible_to_players} />
                                            </button>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem', flexWrap: 'wrap' }}>
                                        <span style={{ fontSize: '0.8rem', padding: '0.15rem 0.5rem', borderRadius: '4px', background: RARITY_COLORS[item.rarity] || '#666', color: 'white' }}>
                                            {item.rarity}
                                        </span>
                                        <span style={{ fontSize: '0.8rem', opacity: 0.8 }}>{item.type}</span>
                                    </div>
                                    {item.requires_attunement && (
                                        <div style={{ fontSize: '0.75rem', fontStyle: 'italic', opacity: 0.7, marginTop: '0.25rem' }}>Требуется настройка</div>
                                    )}
                                </div>
                            </div>

                            {item.description && (
                                <p style={{ fontSize: '0.9rem', lineHeight: '1.4', margin: '0 0 0.75rem 0' }}>{item.description}</p>
                            )}

                            {item.is_builtin && (
                                <span style={{
                                    display: 'inline-block',
                                    fontSize: '0.75rem',
                                    padding: '0.2rem 0.5rem',
                                    borderRadius: '4px',
                                    background: 'var(--panel-medium)',
                                    opacity: 0.8,
                                    marginBottom: '0.5rem'
                                }}>
                                    Встроенный
                                </span>
                            )}

                            {item.properties && item.properties.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.75rem' }}>
                                    {item.properties.map((p, i) => (
                                        <span key={i} style={{ background: 'var(--panel-medium)', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.8rem' }}>{p}</span>
                                    ))}
                                </div>
                            )}

                            <div style={{ fontSize: '0.8rem', opacity: 0.7, display: 'flex', gap: '1rem' }}>
                                <span>Вес: {item.weight} фнт.</span>
                                <span>Стоимость: {item.cost}</span>
                            </div>

                            {isMaster && !item.is_builtin && (
                                <button
                                    onClick={() => navigate(`/worlds/${worldId}/items/${item.id}/edit`)}
                                    style={{ width: '100%', marginTop: '0.75rem', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border)', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9rem' }}
                                >
                                    Редактировать
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}