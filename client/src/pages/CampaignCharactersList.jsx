import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const DEMO_CAMPAIGN_CHARACTERS = [
    {
        id: 101,
        name: 'Элара Лунный Свет',
        race: 'Эльф',
        class: 'Следопыт',
        level: 5,
        hp: 38,
        ac: 15,
        image_path: 'https://i.pinimg.com/736x/15/70/5c/15705c073a5d691a364d6ed79e2ebc5a.jpg',
        assigned_to: { user_id: 10, email: 'user2@test.ru', status: 'approved' },
        stats: { str: 10, dex: 16, con: 12, int: 11, wis: 14, cha: 10 },
    },
    {
        id: 102,
        name: 'Торин Каменный Кулак',
        race: 'Дварф',
        class: 'Воин',
        level: 5,
        hp: 52,
        ac: 18,
        image_path: 'https://i.pinimg.com/736x/17/f4/f8/17f4f8c56a24f3e1d8f6a23e71124eec.jpg',
        assigned_to: { user_id: 11, email: 'user2@test.ru', status: 'approved' },
        stats: { str: 17, dex: 11, con: 16, int: 9, wis: 12, cha: 10 },
    },
    {
        id: 103,
        name: 'Мира Тихий Шёпот',
        race: 'Полуэльф',
        class: 'Бард',
        level: 5,
        hp: 34,
        ac: 13,
        image_path: 'https://i.pinimg.com/1200x/c0/75/8a/c0758a32dca77f031441461b7a0d6e6f.jpg',
        assigned_to: { user_id: 12, email: 'user2@test.ru', status: 'approved' },
        stats: { str: 8, dex: 14, con: 12, int: 13, wis: 10, cha: 17 },
    },
    {
        id: 104,
        name: 'Кадар Теневой Клинок',
        race: 'Тифлинг',
        class: 'Плут',
        level: 5,
        hp: 36,
        ac: 15,
        image_path: 'https://i.pinimg.com/736x/74/2b/4a/742b4a8ef1a4cf45aabf95c9025d4a95.jpg',
        assigned_to: { user_id: 10, email: 'user2@test.ru', status: 'approved' },
        stats: { str: 10, dex: 18, con: 12, int: 13, wis: 11, cha: 14 },
    },
];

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

export default function CampaignCharactersList({ campaignId, worldId, isMaster }) {
    const [characters] = useState(DEMO_CAMPAIGN_CHARACTERS);
    const navigate = useNavigate();

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h2 style={{ fontFamily: "'PT Serif', serif", margin: 0 }}>Персонажи кампании</h2>
                {isMaster && (
                    <button onClick={() => navigate(`/worlds/${worldId}/campaigns/${campaignId}/characters/new`)}>
                        + Создать персонажа
                    </button>
                )}
            </div>

            {characters.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                    На эту кампанию пока не назначено персонажей
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))', gap: '1rem' }}>
                    {characters.map(char => (
                        <div key={char.id} className="panel" style={{ padding: '1rem' }}>
                            <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.75rem' }}>
                                <div style={{
                                    width: '100px',
                                    height: '120px',
                                    borderRadius: '8px',
                                    background: char.image_path ? `url(${char.image_path}) center/cover` : '#4a3b32',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#8b7b6f',
                                    fontSize: '3rem',
                                    fontFamily: "'PT Serif', serif",
                                    flexShrink: 0
                                }}>
                                    {char.image_path ? null : char.name.charAt(0)}
                                </div>
                                <div style={{ flex: 1 }}>
                                    <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.25rem 0', fontSize: '1.2rem' }}>
                                        {char.name}
                                    </h3>
                                    <p style={{ fontSize: '0.85rem', opacity: 0.8, margin: '0 0 0.5rem 0' }}>
                                        {char.race} • {char.class} {char.level} уровня
                                    </p>
                                    <div style={{ display: 'flex', gap: '1rem', fontSize: '0.85rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                            <HeartIcon />
                                            <span>{char.hp}</span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                            <ShieldIcon />
                                            <span>{char.ac}</span>
                                        </div>
                                    </div>
                                    <div style={{ fontSize: '0.8rem', opacity: 0.7 }}>
                                        Игрок: <strong>{char.assigned_to.email}</strong>
                                    </div>
                                </div>
                            </div>

                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(6, 1fr)',
                                gap: '0.5rem',
                                marginBottom: '0.75rem',
                                padding: '0.5rem',
                                background: 'var(--panel-medium)',
                                borderRadius: '6px'
                            }}>
                                {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(stat => {
                                    const value = char.stats[stat];
                                    const modifier = Math.floor((value - 10) / 2);
                                    const modifierStr = modifier >= 0 ? `+${modifier}` : `${modifier}`;
                                    return (
                                        <div key={stat} style={{ textAlign: 'center' }}>
                                            <div style={{ fontSize: '0.7rem', opacity: 0.7 }}>
                                                {stat === 'str' ? 'СИЛ' : stat === 'dex' ? 'ЛОВ' : stat === 'con' ? 'ТЕЛ' : stat === 'int' ? 'ИНТ' : stat === 'wis' ? 'МДР' : 'ХАР'}
                                            </div>
                                            <div style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>{modifierStr}</div>
                                        </div>
                                    );
                                })}
                            </div>

                            {isMaster && (
                                <button
                                    onClick={() => navigate(`/worlds/${worldId}/characters/${char.id}/edit`)}
                                    style={{
                                        width: '100%',
                                        padding: '0.5rem',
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
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}