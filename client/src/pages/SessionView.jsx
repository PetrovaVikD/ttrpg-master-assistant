import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';

function EditIcon() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </svg>
    );
}

function DeleteIcon() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8b0000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
    );
}

export default function SessionView() {
    const { worldId, campaignId, sectionId } = useParams();
    const navigate = useNavigate();

    const [section, setSection] = useState(null);
    const [notes, setNotes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [showAddNote, setShowAddNote] = useState(false);
    const [newNoteTitle, setNewNoteTitle] = useState('');
    const [newNoteContent, setNewNoteContent] = useState('');

    const [editingNoteId, setEditingNoteId] = useState(null);
    const [editNoteTitle, setEditNoteTitle] = useState('');
    const [editNoteContent, setEditNoteContent] = useState('');

    useEffect(() => {
        Promise.all([
            api.get(`/sections/${sectionId}`),
            api.get(`/sections/${sectionId}/notes`)
        ])
            .then(([sectionRes, notesRes]) => {
                setSection(sectionRes.data);
                const normalized = notesRes.data.map(n => ({
                    ...n,
                    content: typeof n.content === 'object' && n.content !== null
                        ? (typeof n.content.text === 'string' ? n.content.text : JSON.stringify(n.content.text))
                        : n.content,
                }));
                setNotes(normalized);
            })
            .catch(err => setError(err.response?.data?.error || err.message))
            .finally(() => setLoading(false));
    }, [sectionId]);

    const handleAddNote = async (e) => {
        e.preventDefault();
        if (!newNoteTitle.trim()) return;
        try {
            await api.post(`/sections/${sectionId}/notes`, {
                title: newNoteTitle,
                content: newNoteContent
            });
            const res = await api.get(`/sections/${sectionId}/notes`);
            const normalized = res.data.map(n => ({
                ...n,
                content: typeof n.content === 'object' && n.content !== null
                    ? (typeof n.content.text === 'string' ? n.content.text : JSON.stringify(n.content.text))
                    : n.content,
            }));
            setNotes(normalized);
            setNewNoteTitle('');
            setNewNoteContent('');
            setShowAddNote(false);
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleEditNote = (note) => {
        setEditingNoteId(note.id);
        setEditNoteTitle(note.title);
        setEditNoteContent(note.content);
    };

    const handleSaveEdit = async (noteId) => {
        try {
            await api.put(`/notes/${noteId}`, {
                title: editNoteTitle,
                content: editNoteContent,
                visibility: 'private'
            });
            const res = await api.get(`/sections/${sectionId}/notes`);
            const normalized = res.data.map(n => ({
                ...n,
                content: typeof n.content === 'object' && n.content !== null
                    ? (typeof n.content.text === 'string' ? n.content.text : JSON.stringify(n.content.text))
                    : n.content,
            }));
            setNotes(normalized);
            setEditingNoteId(null);
            setEditNoteTitle('');
            setEditNoteContent('');
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleDeleteNote = async (noteId) => {
        if (!confirm('Удалить этот раздел?')) return;
        try {
            await api.delete(`/notes/${noteId}`);
            setNotes(notes.filter(n => n.id !== noteId));
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;
    if (error) return <div style={{ padding: '2rem', color: '#8b0000' }}>Ошибка: {error}</div>;
    if (!section) return <div style={{ padding: '2rem' }}>Сессия не найдена</div>;

    return (
        <div>
            <Header />

            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0.75rem 2rem',
                background: 'var(--panel-dark)',
                borderBottom: '2px solid var(--border)'
            }}>
                <button
                    onClick={() => navigate(`/worlds/${worldId}/campaigns/${campaignId}?tab=master_notes`)}
                    style={{
                        padding: '0.4rem 0.8rem',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-light)',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        fontSize: '0.9rem'
                    }}
                >
                    ← Назад к заметкам
                </button>
                {!showAddNote && (
                    <button
                        onClick={() => setShowAddNote(true)}
                        style={{
                            padding: '0.5rem 1rem',
                            background: 'var(--accent)',
                            color: 'var(--text-light)',
                            border: 'none',
                            cursor: 'pointer',
                            fontFamily: 'inherit',
                            fontSize: '0.9rem'
                        }}
                    >
                        + Добавить раздел
                    </button>
                )}
            </div>

            {notes.length === 0 && !showAddNote ? (
                <div style={{ padding: '2rem', textAlign: 'center', opacity: 0.7 }}>
                    Внутри этой сессии пока нет разделов
                </div>
            ) : (
                <div>
                    {notes.map((note) => (
                        <div key={note.id} style={{ padding: '1.5rem 2rem', borderBottom: '1px solid var(--border)' }}>
                            {editingNoteId === note.id ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    <input
                                        type="text"
                                        value={editNoteTitle}
                                        onChange={(e) => setEditNoteTitle(e.target.value)}
                                        style={{ padding: '0.5rem', fontFamily: "'PT Serif', serif", fontSize: '1.2rem' }}
                                    />
                                    <textarea
                                        value={editNoteContent}
                                        onChange={(e) => setEditNoteContent(e.target.value)}
                                        rows={6}
                                        style={{ padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical', lineHeight: '1.5' }}
                                    />
                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                        <button onClick={() => handleSaveEdit(note.id)} style={{ padding: '0.5rem 1rem', fontFamily: 'inherit' }}>Сохранить</button>
                                        <button onClick={() => { setEditingNoteId(null); setEditNoteTitle(''); setEditNoteContent(''); }} style={{ padding: '0.5rem 1rem', fontFamily: 'inherit' }}>Отмена</button>
                                    </div>
                                </div>
                            ) : (
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                                        <h3 style={{ fontFamily: "'PT Serif', serif", fontSize: '1.3rem', margin: 0, flex: 1 }}>
                                            {note.title}
                                        </h3>
                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                            <button
                                                onClick={() => handleEditNote(note)}
                                                title="Редактировать"
                                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'inherit' }}
                                            >
                                                <EditIcon />
                                            </button>
                                            <button
                                                onClick={() => handleDeleteNote(note.id)}
                                                title="Удалить"
                                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '0.25rem' }}
                                            >
                                                <DeleteIcon />
                                            </button>
                                        </div>
                                    </div>
                                    <p style={{ fontFamily: "'PT Serif', serif", fontSize: '1rem', lineHeight: '1.6', margin: 0, whiteSpace: 'pre-wrap' }}>
                                        {note.content}
                                    </p>
                                    <div style={{ fontSize: '0.75rem', opacity: 0.6, marginTop: '1rem' }}>
                                        Создано: {new Date(note.created_at).toLocaleDateString('ru-RU')}
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}

                    {/* Форма добавления — в конце списка, на светлом фоне, с линией-разделителем */}
                    {showAddNote && (
                        <div style={{ padding: '1.5rem 2rem', borderBottom: '1px solid var(--border)' }}>
                            <h3 style={{ fontFamily: "'PT Serif', serif", fontSize: '1.3rem', margin: '0 0 1rem 0' }}>Новый раздел</h3>
                            <form onSubmit={handleAddNote} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                <input
                                    type="text"
                                    placeholder="Заголовок раздела"
                                    value={newNoteTitle}
                                    onChange={(e) => setNewNoteTitle(e.target.value)}
                                    required
                                    style={{ padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                                <textarea
                                    placeholder="Содержание раздела"
                                    value={newNoteContent}
                                    onChange={(e) => setNewNoteContent(e.target.value)}
                                    rows={4}
                                    style={{ padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }}
                                />
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <button type="submit">Создать</button>
                                    <button type="button" onClick={() => setShowAddNote(false)}>Отмена</button>
                                </div>
                            </form>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}