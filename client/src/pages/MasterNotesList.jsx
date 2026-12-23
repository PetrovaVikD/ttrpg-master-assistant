import { noteText } from '../utils/noteText.js';
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api.js';

function EyeIcon({ visible }) {
    const color = visible ? '#d4c5b0' : '#8b0000';
    return visible ? (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
        </svg>
    ) : (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" />
        </svg>
    );
}

export default function MasterNotesList({ campaignId, isMaster }) {
    const { worldId } = useParams();
    const navigate = useNavigate();

    const [sections, setSections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [openPopoverId, setOpenPopoverId] = useState(null);
    const [participants, setParticipants] = useState([]);

    useEffect(() => {
        api.get(`/campaigns/${campaignId}/sections`)
            .then(res => setSections(res.data))
            .catch(err => setError(err.response?.data?.error || err.message))
            .finally(() => setLoading(false));
    }, [campaignId]);

    useEffect(() => {
        api.get(`/campaigns/${campaignId}/participants`)
            .then(res => setParticipants(res.data || []))
            .catch(() => { });
    }, [campaignId]);

    useEffect(() => {
        if (!openPopoverId) return;
        const handler = (e) => {
            if (!e.target.closest('.visibility-popover')) setOpenPopoverId(null);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [openPopoverId]);

    const handleSaveVisibility = async (sectionId, visibleToAll, selectedIds) => {
        try {
            await api.patch(`/sections/${sectionId}/visibility`, {
                visible_to_all: visibleToAll,
                user_ids: selectedIds
            });
            setSections(sections.map(s => s.id === sectionId
                ? {
                    ...s,
                    visibility: visibleToAll ? 'all_players' : 'group',
                    visible_user_ids: selectedIds
                }
                : s));
            setOpenPopoverId(null);
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка заметок...</div>;
    if (error) return <div className="panel" style={{ padding: '2rem', color: '#ff8a80' }}>Ошибка загрузки: {error}</div>;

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

            {sections.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                    У вас пока нет заметок мастера
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {sections.map(section => (
                        <div
                            key={section.id}
                            className="panel"
                            style={{ padding: '1.5rem', cursor: 'pointer', position: 'relative' }}
                            onClick={() => navigate(`/worlds/${worldId}/campaigns/${campaignId}/notes/master/${section.id}`)}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                                <h3 style={{ fontFamily: "'PT Serif', serif", margin: 0, fontSize: '1.5rem', color: '#d4c5b0', flex: 1 }}>
                                    {section.name}
                                </h3>
                                {isMaster && (
                                    <div className="visibility-popover" style={{ position: 'relative', display: 'inline-block' }} onClick={(e) => e.stopPropagation()}>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setOpenPopoverId(openPopoverId === section.id ? null : section.id);
                                            }}
                                            title={section.visibility === 'all_players' ? 'Видна всем' : 'Видна избранным игрокам'}
                                            style={{ background: 'transparent', border: '1px solid var(--border)', padding: '0.5rem', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                        >
                                            <EyeIcon visible={section.visibility === 'all_players'} />
                                        </button>

                                        {openPopoverId === section.id && (
                                            <div style={{
                                                position: 'absolute',
                                                top: '100%',
                                                right: 0,
                                                marginTop: '0.5rem',
                                                background: 'var(--panel-dark)',
                                                border: '1px solid var(--border)',
                                                borderRadius: '6px',
                                                padding: '0.75rem',
                                                minWidth: '220px',
                                                zIndex: 100,
                                                boxShadow: '0 4px 12px rgba(0,0,0,0.4)'
                                            }}>
                                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: 'var(--text-light)', marginBottom: '0.5rem' }}>
                                                    <input
                                                        type="checkbox"
                                                        checked={section.visibility === 'all_players'}
                                                        onChange={(e) => {
                                                            const newVal = e.target.checked;
                                                            handleSaveVisibility(section.id, newVal, newVal ? [] : (section.visible_user_ids || []));
                                                        }}
                                                    />
                                                    Видна всем
                                                </label>

                                                {section.visibility !== 'all_players' && participants.length > 0 && (
                                                    <div style={{ maxHeight: '200px', overflowY: 'auto', borderTop: '1px solid var(--border)', paddingTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                                        {participants.map(p => (
                                                            <label key={p.user_id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', color: 'var(--text-light)', fontSize: '0.9rem' }}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={(section.visible_user_ids || []).includes(p.user_id)}
                                                                    onChange={(e) => {
                                                                        const current = section.visible_user_ids || [];
                                                                        const newIds = e.target.checked
                                                                            ? [...current, p.user_id]
                                                                            : current.filter(id => id !== p.user_id);
                                                                        handleSaveVisibility(section.id, false, newIds);
                                                                    }}
                                                                />
                                                                {p.email}
                                                            </label>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            <p style={{ fontFamily: "'PT Serif', serif", fontSize: '1.1rem', lineHeight: '1.5', margin: '0 0 1rem 0', whiteSpace: 'pre-wrap', color: '#d4c5b0' }}>
                                {noteText(section.first_note_content) || 'Нет содержания'}
                            </p>

                            {section.first_note_tags && section.first_note_tags.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '1rem' }}>
                                    {section.first_note_tags.map((tag, i) => (
                                        <span
                                            key={i}
                                            style={{
                                                background: 'rgba(212, 197, 176, 0.15)',
                                                padding: '0.2rem 0.5rem',
                                                borderRadius: '4px',
                                                fontSize: '0.8rem',
                                                color: '#d4c5b0',
                                                border: '1px solid rgba(212, 197, 176, 0.3)'
                                            }}
                                        >
                                            {tag}
                                        </span>
                                    ))}
                                </div>
                            )}

                            <div style={{ fontSize: '0.85rem', opacity: 0.7, color: '#b8a89a', marginBottom: '1rem' }}>
                                Создано: {new Date(section.created_at).toLocaleDateString('ru-RU')}
                            </div>

                            {isMaster && (
                                <button
                                    onClick={(e) => { e.stopPropagation(); navigate(`/worlds/${worldId}/campaigns/${campaignId}/notes/master/${section.id}/edit`); }}
                                    style={{ width: '100%', padding: '0.75rem', borderRadius: '6px', border: '1px solid var(--border)', background: 'transparent', color: '#d4c5b0', cursor: 'pointer', fontFamily: "'PT Serif', serif", fontSize: '1rem' }}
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