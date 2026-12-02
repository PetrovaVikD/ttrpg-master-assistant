import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const DEMO_MASTER_NOTES = [
    {
        id: 1,
        title: 'Планы культа Маска',
        content: 'Культ планирует провести ритуал возрождения Маска во время фестиваля Лунного затмения. Необходимы три артефакта: Амулет Маска, Кинжал теней и Чаша забвения. Два из них уже в руках культа.',
        created_at: '2026-11-28',
        tags: ['Сюжет', 'Культ Маска', 'Важно'],
        is_visible_to_players: true,
    },
    {
        id: 2,
        title: 'Слабости Алдерика Квиофа',
        content: 'Ректор боится разоблачения. Если игроки найдут доказательства его связей с культом, он попытается сбежать через тайный ход в библиотеке. Ключ от хода — в его кабинете, в ящике стола (ложное дно).',
        created_at: '2026-11-25',
        tags: ['НПС', 'Алдерик'],
        is_visible_to_players: false,
    },
    {
        id: 3,
        title: 'Идеи для следующей сессии',
        content: '- Встреча с Лирой Теневой в таверне "Пьяный грифон"\n- Засада в портовом квартале (3 гоблина)\n- Находка: свиток с заклинанием "Обнаружение магии"\n- Возможная встреча с Гарретом Железным',
        created_at: '2026-11-20',
        tags: ['Планы', 'Идеи'],
        is_visible_to_players: true,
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

export default function MasterNotesList({ campaignId, isMaster }) {
    const { worldId } = useParams();
    const [notes, setNotes] = useState(DEMO_MASTER_NOTES);
    const navigate = useNavigate();

    const handleToggleVisibility = (id) => {
        setNotes(notes.map(n => n.id === id ? { ...n, is_visible_to_players: !n.is_visible_to_players } : n));
    };

    const sortedNotes = [...notes].sort((a, b) =>
        new Date(b.created_at) - new Date(a.created_at)
    );

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h2 style={{ fontFamily: "'PT Serif', serif", margin: 0 }}>Заметки мастера</h2>
                {isMaster && (
                    <button onClick={() => navigate(`/worlds/${worldId}/campaigns/${campaignId}/notes/master/new`)}>
                        + Новая заметка
                    </button>
                )}
            </div>

            {sortedNotes.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                    У вас пока нет заметок мастера
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '1rem' }}>
                    {sortedNotes.map(note => (
                        <div key={note.id} className="panel" style={{ padding: '1rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                                <h3 style={{ fontFamily: "'PT Serif', serif", margin: 0, fontSize: '1.1rem', flex: 1 }}>
                                    {note.title}
                                </h3>
                                {isMaster && (
                                    <button
                                        onClick={() => handleToggleVisibility(note.id)}
                                        title={note.is_visible_to_players ? 'Скрыть от игроков' : 'Показать игрокам'}
                                        style={{ background: 'transparent', border: '1px solid var(--border)', padding: '0.3rem', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', marginLeft: '0.5rem' }}
                                    >
                                        <EyeIcon visible={note.is_visible_to_players} />
                                    </button>
                                )}
                            </div>

                            <p style={{ fontSize: '0.9rem', lineHeight: '1.5', margin: '0 0 0.75rem 0', whiteSpace: 'pre-wrap' }}>
                                {note.content}
                            </p>

                            {note.tags && note.tags.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
                                    {note.tags.map((tag, i) => (
                                        <span key={i} style={{ background: 'var(--panel-medium)', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', opacity: 0.8 }}>
                                            {tag}
                                        </span>
                                    ))}
                                </div>
                            )}

                            <div style={{ fontSize: '0.75rem', opacity: 0.6 }}>
                                Создано: {new Date(note.created_at).toLocaleDateString('ru-RU')}
                            </div>

                            {isMaster && (
                                <button
                                    onClick={() => navigate(`/worlds/${worldId}/campaigns/${campaignId}/notes/master/${note.id}/edit`)}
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