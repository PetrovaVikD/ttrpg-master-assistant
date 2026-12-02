import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const DEMO_LOCATIONS = [
    {
        id: 1,
        name: 'Королевство Дурн Маур',
        level: 'country',
        parent_id: null,
        image_path: null,
        description: 'Древнее полуостровное королевство, охваченное политическими интригами.',
        is_visible_to_players: true,
        children: [
            {
                id: 2,
                name: 'Пустошь Накл',
                level: 'region',
                parent_id: 1,
                image_path: null,
                description: 'Пустошь на юге королевства.',
                is_visible_to_players: true,
                children: [
                    {
                        id: 3,
                        name: 'Фохэс',
                        level: 'city',
                        parent_id: 2,
                        image_path: null,
                        description: 'Главный портовый город и торговый центр королевства.',
                        is_visible_to_players: true,
                        children: [
                            {
                                id: 4,
                                name: 'Приют Бентоса',
                                level: 'location',
                                parent_id: 3,
                                image_path: null,
                                description: 'Старое здание в самом бедном районе города.',
                                is_visible_to_players: false,
                                children: []
                            },
                            {
                                id: 5,
                                name: 'Портовый квартал',
                                level: 'location',
                                parent_id: 3,
                                image_path: 'https://i.pinimg.com/736x/8c/63/8c/8c638c40ad5a932f2a54cab1bcde6fce.jpg',
                                description: 'Шумный район у моря, наполненный запахом соли и рыбы.',
                                is_visible_to_players: true,
                                children: []
                            }
                        ]
                    }
                ]
            }
        ]
    },
    {
        id: 6,
        name: 'Библиотека ста этажей',
        level: 'location',
        parent_id: null,
        image_path: null,
        description: 'Загадочная библиотека, наполненная информацией о всём в мире. Местоположение утеряно',
        is_visible_to_players: false,
        children: []
    }
];

function EyeIcon({ visible }) {
    const color = visible ? '#d4c5b0' : '#8b0000';
    if (visible) {
        return (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
            </svg>
        );
    }
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
    );
}

function LocationNode({ location, worldId, isMaster, depth = 0, onToggleVisibility, onEdit }) {
    const [expanded, setExpanded] = useState(true);
    const hasChildren = location.children && location.children.length > 0;

    const levelColors = {
        country: '#8b5a2b',
        region: '#6b7c59',
        city: '#5a6b7c',
        location: '#7c5a6b'
    };

    return (
        <div style={{ marginLeft: depth * 20 }}>
            <div
                className="panel"
                style={{
                    padding: '0.75rem',
                    marginBottom: '0.5rem',
                    borderLeft: `4px solid ${levelColors[location.level] || '#666'}`
                }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                    <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                            {hasChildren && (
                                <button
                                    onClick={() => setExpanded(!expanded)}
                                    style={{
                                        background: 'transparent',
                                        border: 'none',
                                        cursor: 'pointer',
                                        fontSize: '1rem',
                                        padding: '0.25rem',
                                        color: 'var(--text-light)'
                                    }}
                                >
                                    {expanded ? '▼' : '▶'}
                                </button>
                            )}
                            <h3 style={{
                                fontFamily: "'PT Serif', serif",
                                margin: 0,
                                fontSize: depth === 0 ? '1.3rem' : '1.1rem',
                                fontWeight: 'bold'
                            }}>
                                {location.name}
                            </h3>
                            <span style={{
                                fontSize: '0.75rem',
                                padding: '0.2rem 0.5rem',
                                borderRadius: '4px',
                                background: levelColors[location.level] || '#666',
                                color: 'white',
                                textTransform: 'uppercase'
                            }}>
                                {location.level === 'country' ? 'Страна' :
                                    location.level === 'region' ? 'Регион' :
                                        location.level === 'city' ? 'Город' : 'Локация'}
                            </span>
                        </div>
                        {location.image_path && (
                            <div style={{
                                width: '100%',
                                height: '150px',
                                borderRadius: '6px',
                                background: `url(${location.image_path}) center/cover`,
                                margin: '0.5rem 0',
                                border: '1px solid var(--border)'
                            }} />
                        )}
                        <p style={{ fontSize: '0.9rem', margin: '0.5rem 0 0 0', lineHeight: '1.4' }}>
                            {location.description}
                        </p>
                    </div>

                    {isMaster && (
                        <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
                            <button
                                onClick={() => onToggleVisibility(location.id)}
                                title={location.is_visible_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}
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
                                <EyeIcon visible={location.is_visible_to_players} />
                            </button>
                            <button
                                onClick={() => onEdit(location)}
                                style={{
                                    padding: '0.4rem 1rem',
                                    borderRadius: '6px',
                                    border: '1px solid var(--border)',
                                    background: 'transparent',
                                    cursor: 'pointer',
                                    fontFamily: 'inherit',
                                    fontSize: '0.85rem'
                                }}
                            >
                                Редактировать
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {hasChildren && expanded && (
                <div>
                    {location.children.map(child => (
                        <LocationNode
                            key={child.id}
                            location={child}
                            worldId={worldId}
                            isMaster={isMaster}
                            depth={depth + 1}
                            onToggleVisibility={onToggleVisibility}
                            onEdit={onEdit}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

export default function LocationsList({ worldId, isMaster }) {
    const [locations, setLocations] = useState(DEMO_LOCATIONS);
    const navigate = useNavigate();

    const handleToggleVisibility = (id) => {
        const toggleInTree = (nodes) => {
            return nodes.map(node => {
                if (node.id === id) {
                    return { ...node, is_visible_to_players: !node.is_visible_to_players };
                }
                if (node.children) {
                    return { ...node, children: toggleInTree(node.children) };
                }
                return node;
            });
        };
        setLocations(toggleInTree(locations));
    };

    const handleEdit = (location) => {
        navigate(`/worlds/${worldId}/locations/${location.id}/edit`);
    };

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h2 style={{ fontFamily: "'PT Serif', serif", margin: 0 }}>Локации</h2>
                {isMaster && (
                    <button onClick={() => navigate(`/worlds/${worldId}/locations/new`)}>
                        + Добавить локацию
                    </button>
                )}
            </div>

            {locations.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                    В этом мире пока нет локаций
                </div>
            ) : (
                <div>
                    {locations.map(location => (
                        <LocationNode
                            key={location.id}
                            location={location}
                            worldId={worldId}
                            isMaster={isMaster}
                            depth={0}
                            onToggleVisibility={handleToggleVisibility}
                            onEdit={handleEdit}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}