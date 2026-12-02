import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const DEMO_NPCS = [
    {
        id: 1,
        name: 'Филорен Мелсат',
        gender: 'Мужской',
        race: 'Тритон',
        occupation: 'Бард',
        residence: 'Фохэс',
        image_path: 'https://i.pinimg.com/736x/37/e8/07/37e807d523d718a88e25f55c2fbd37f1.jpg',
        is_visible_to_players: true,
        linked_character: { id: 15, name: 'Филорен Мелсат' }, 
        class: 'Бард',
        description: 'Самый популярный бард главного порта королевства.',
        master_notes: 'Содержит небольшой приют в Бентосе.'
    },
    {
        id: 2,
        name: 'Галдор Зетри',
        gender: 'Мужской',
        race: 'Эльф',
        occupation: 'Профессор Кириоса',
        residence: 'Кариaд',
        image_path: 'https://i.pinimg.com/736x/67/99/2f/67992fc4f467e5a959bb72935310ff60.jpg',
        is_visible_to_players: false,
        linked_character: null, 
        description: 'Один из самых опытных преподавателей Академии. Специализируется на иллюзиях и магии очарования',
        master_notes: 'В напряжённых отношениях с Профессором Эса.'
    },
    {
        id: 3,
        name: 'Тархун',
        gender: 'Мужской',
        race: 'Драконорождённый',
        occupation: 'Студент 1 курса',
        residence: 'Кариaд',
        image_path: 'https://i.pinimg.com/1200x/1f/c3/ce/1fc3ce139a92491e07bf0b8bf12de501.jpg',
        is_visible_to_players: true,
        linked_character: null,
        description: 'Подающий надежды студент.',
        master_notes: 'Планирует поступать на факультет Илико'
    },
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

export default function NpcsList({ worldId, isMaster }) {
    const [npcs, setNpcs] = useState(DEMO_NPCS);
    const navigate = useNavigate();

    const handleToggleVisibility = (id) => {
        setNpcs(npcs.map(n =>
            n.id === id ? { ...n, is_visible_to_players: !n.is_visible_to_players } : n
        ));
    };

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h2 style={{ fontFamily: "'PT Serif', serif", margin: 0 }}>НПС</h2>
                {isMaster && (
                    <button onClick={() => navigate(`/worlds/${worldId}/npcs/new`)}>
                        + Добавить НПС
                    </button>
                )}
            </div>

            {npcs.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                    В этом мире пока нет НПС
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {npcs.map(npc => (
                        <div key={npc.id} className="panel" style={{ padding: '1.5rem' }}>
                            <div style={{ display: 'flex', gap: '1.5rem' }}>
                                {/* Фото слева */}
                                <div style={{
                                    width: '180px',
                                    height: '220px',
                                    borderRadius: '8px',
                                    background: npc.image_path ? `url(${npc.image_path}) center/cover` : '#4a3b32',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#8b7b6f',
                                    fontSize: '5rem',
                                    fontFamily: "'PT Serif', serif",
                                    flexShrink: 0
                                }}>
                                    {npc.image_path ? null : npc.name.charAt(0)}
                                </div>

                                {/* Информация справа */}
                                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                    {/* Имя + кнопки */}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                                        <h3 style={{
                                            fontFamily: "'PT Serif', serif",
                                            margin: 0,
                                            fontSize: '1.5rem',
                                            fontWeight: 'bold'
                                        }}>
                                            {npc.name}
                                        </h3>

                                        {isMaster && (
                                            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexShrink: 0 }}>
                                                <button
                                                    onClick={() => handleToggleVisibility(npc.id)}
                                                    title={npc.is_visible_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}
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
                                                    <EyeIcon visible={npc.is_visible_to_players} />
                                                </button>

                                                <button
                                                    onClick={() => navigate(`/worlds/${worldId}/npcs/${npc.id}/edit`)}
                                                    style={{
                                                        padding: '0.4rem 1rem',
                                                        borderRadius: '6px',
                                                        border: '1px solid var(--border)',
                                                        background: 'transparent',
                                                        cursor: 'pointer',
                                                        fontFamily: 'inherit',
                                                        fontSize: '0.9rem'
                                                    }}
                                                >
                                                    Редактировать
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {/* Тэги */}
                                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.85rem' }}>
                                        <span style={{ background: 'var(--panel-medium)', padding: '0.25rem 0.6rem', borderRadius: '4px' }}>
                                            {npc.race}
                                        </span>
                                        <span style={{ background: 'var(--panel-medium)', padding: '0.25rem 0.6rem', borderRadius: '4px' }}>
                                            {npc.gender}
                                        </span>
                                        {/* Класс показываем ТОЛЬКО если есть связанный МПС */}
                                        {npc.linked_character && npc.class && (
                                            <span style={{ background: 'var(--panel-medium)', padding: '0.25rem 0.6rem', borderRadius: '4px' }}>
                                                {npc.class}
                                            </span>
                                        )}
                                        <span style={{ background: 'var(--panel-medium)', padding: '0.25rem 0.6rem', borderRadius: '4px' }}>
                                            {npc.occupation}
                                        </span>
                                        <span style={{ background: 'var(--panel-medium)', padding: '0.25rem 0.6rem', borderRadius: '4px' }}>
                                            {npc.residence}
                                        </span>
                                    </div>

                                    {/* Связанный персонаж (если есть) */}
                                    {npc.linked_character && (
                                        <div style={{ fontSize: '0.85rem', opacity: 0.8 }}>
                                            Связан с МПС:{' '}
                                            <a
                                                href={`/worlds/${worldId}/characters/${npc.linked_character.id}`}
                                                style={{ color: 'var(--accent)', textDecoration: 'underline' }}
                                            >
                                                {npc.linked_character.name}
                                            </a>
                                        </div>
                                    )}

                                    {/* Описание */}
                                    <div style={{
                                        background: 'var(--panel-medium)',
                                        padding: '0.75rem',
                                        borderRadius: '6px',
                                        fontSize: '0.95rem',
                                        lineHeight: '1.5'
                                    }}>
                                        {npc.description}
                                    </div>

                                    {/* Заметки мастера */}
                                    {isMaster && npc.master_notes && (
                                        <div style={{
                                            background: '#f5e6d3',
                                            color: '#2c1e1a',
                                            padding: '0.75rem',
                                            borderRadius: '6px',
                                            fontSize: '0.9rem',
                                            lineHeight: '1.5',
                                            border: '1px solid #d4c5b0'
                                        }}>
                                            <strong style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.85rem', color: '#8b5a2b' }}>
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