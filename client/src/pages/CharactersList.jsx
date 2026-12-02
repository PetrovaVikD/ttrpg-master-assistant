import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

// Бежевая иконка сердца (HP)
function HeartIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#d4c5b0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
    );
}

// Бежевая иконка щита (AC)
function ShieldIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#d4c5b0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
    );
}


const DEMO_CHARACTERS = [
    {
        id: 15,
        name: 'Филорен Мелсат',
        race: 'Тритон',
        class: 'Бард',
        level: 4,
        hp: 52,
        ac: 16,
        image_path: 'https://i.pinimg.com/736x/37/e8/07/37e807d523d718a88e25f55c2fbd37f1.jpg',
        linked_npc: {id:2, name: 'Филорен Мелсат'},
        stats: { str: 10, dex: 15, con: 12, int: 13, wis: 14, cha: 17 },
        skills: ['Ловкость рук +5', 'Убеждение +6', 'Обман +6', 'Проницательность +4'],
        actions: [
            {
                name: 'Кинжал',
                type: 'Ближняя атака',
                description: 'Попадание: +3 к попаданию, досягаемость 5 фт. Урон: 1к4 колющего урона.'
            },
            {
                name: 'Барабаны',
                type: 'Дальняя атака',
                description: 'Попадание: +6 к попаданию, дистанция 20/60 фт. Урон: 1к10 урона звуком.'
            },
        ]
    }
];

export default function CharactersList({ worldId, isMaster }) {
    const [characters] = useState(DEMO_CHARACTERS);
    const navigate = useNavigate();

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h2 style={{ fontFamily: "'PT Serif', serif", margin: 0 }}>Персонажи (МПС)</h2>
                {isMaster && (
                    <button onClick={() => navigate(`/worlds/${worldId}/characters/new`)}>
                        + Создать персонажа
                    </button>
                )}
            </div>

            {characters.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                    В этом мире пока нет персонажей
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))', gap: '1rem' }}>
                    {characters.map(char => (
                        <div key={char.id} className="panel" style={{ padding: '1rem' }}>
                            {/* Изображение + основная инфо */}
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

                                    {/* HP и AC с бежевыми иконками */}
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

                                    {/* Связанный НПС */}
                                    {char.linked_npc && (
                                        <div style={{ fontSize: '0.8rem', opacity: 0.8 }}>
                                            Связан с НПС:{' '}
                                            <a
                                                href={`/worlds/${worldId}/npcs/${char.linked_npc.id}`}
                                                style={{ color: 'var(--accent)', textDecoration: 'underline' }}
                                            >
                                                {char.linked_npc.name}
                                            </a>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Характеристики */}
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

                            {/* Навыки */}
                            {char.skills && char.skills.length > 0 && (
                                <div style={{ marginBottom: '0.75rem' }}>
                                    <h4 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.5rem 0', fontSize: '1rem', color: '#c0392b' }}>
                                        Навыки
                                    </h4>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                                        {char.skills.map((skill, i) => (
                                            <span
                                                key={i}
                                                style={{
                                                    background: 'var(--panel-medium)',
                                                    padding: '0.25rem 0.5rem',
                                                    borderRadius: '4px',
                                                    fontSize: '0.85rem'
                                                }}
                                            >
                                                {skill}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Действия */}
                            {char.actions && char.actions.length > 0 && (
                                <div style={{ marginBottom: '0.75rem' }}>
                                    <h4 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 0.5rem 0', fontSize: '1rem', color: '#c0392b' }}>
                                        Действия
                                    </h4>
                                    {char.actions.map((action, i) => (
                                        <div
                                            key={i}
                                            style={{
                                                marginBottom: '0.5rem',
                                                paddingBottom: '0.5rem',
                                                borderBottom: i < char.actions.length - 1 ? '1px solid var(--border)' : 'none'
                                            }}
                                        >
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                                <strong style={{ fontFamily: "'PT Serif', serif", fontSize: '0.95rem' }}>
                                                    {action.name}.
                                                </strong>
                                                <span style={{ fontSize: '0.75rem', opacity: 0.7, fontStyle: 'italic' }}>
                                                    {action.type}
                                                </span>
                                            </div>
                                            <p style={{ fontSize: '0.85rem', margin: '0.25rem 0 0 0', lineHeight: '1.4' }}>
                                                {action.description}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Кнопка редактирования */}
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