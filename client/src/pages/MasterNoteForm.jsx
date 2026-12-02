import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

export default function MasterNoteForm() {
    const { worldId, campaignId } = useParams();
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        title: '',
        content: '',
        tags: [],
    });
    const [newTag, setNewTag] = useState('');

    const handleChange = (name, value) => {
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleAddTag = () => {
        if (!newTag.trim()) return;
        if (formData.tags.includes(newTag.trim())) {
            setNewTag('');
            return;
        }
        setFormData(prev => ({ ...prev, tags: [...prev.tags, newTag.trim()] }));
        setNewTag('');
    };

    const handleRemoveTag = (tag) => {
        setFormData(prev => ({ ...prev, tags: prev.tags.filter(t => t !== tag) }));
    };

    const handleTagKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleAddTag();
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        alert('Заметка сохранена: ' + formData.title);
        navigate(`/worlds/${worldId}/campaigns/${campaignId}`);
    };

    return (
        <div style={{ maxWidth: 700, margin: '0 auto', padding: '2rem 1rem' }}>
            <div className="panel">
                <div style={{ marginBottom: '1rem' }}>
                    <h2 style={{ fontFamily: "'PT Serif', serif", margin: 0 }}>Новая заметка мастера</h2>
                </div>

                <p style={{ fontSize: '0.9rem', opacity: 0.8, marginTop: 0, marginBottom: '1rem' }}>
                    Приватная заметка, видимая только вам. Используйте для хранения сюжетных планов, идей для сессий и секретной информации.
                </p>

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Заголовок *</label>
                        <input
                            type="text"
                            value={formData.title}
                            onChange={(e) => handleChange('title', e.target.value)}
                            required
                            placeholder="Новая заметка"
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Содержание *</label>
                        <textarea
                            value={formData.content}
                            onChange={(e) => handleChange('content', e.target.value)}
                            required
                            rows={10}
                            placeholder="Текст заметки. Поддерживаются переносы строк."
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical', lineHeight: '1.5' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>Теги</label>

                        {formData.tags.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
                                {formData.tags.map((tag, i) => (
                                    <span
                                        key={i}
                                        style={{
                                            background: 'var(--panel-medium)',
                                            padding: '0.25rem 0.5rem',
                                            borderRadius: '4px',
                                            fontSize: '0.85rem',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.4rem'
                                        }}
                                    >
                                        {tag}
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveTag(tag)}
                                            style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: '#8b0000',
                                                cursor: 'pointer',
                                                fontSize: '1rem',
                                                padding: 0,
                                                lineHeight: 1
                                            }}
                                        >
                                            ×
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}

                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <input
                                type="text"
                                value={newTag}
                                onChange={(e) => setNewTag(e.target.value)}
                                onKeyDown={handleTagKeyDown}
                                placeholder="Например: Сюжет, НПС, Важно"
                                style={{ flex: 1, padding: '0.5rem', fontFamily: 'inherit' }}
                            />
                            <button
                                type="button"
                                onClick={handleAddTag}
                                style={{
                                    padding: '0.5rem 1rem',
                                    background: 'var(--accent)',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    fontFamily: 'inherit'
                                }}
                            >
                                + Добавить
                            </button>
                        </div>
                        <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: '0.25rem 0 0 0' }}>
                            Нажмите Enter или кнопку для добавления тега
                        </p>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                        <button type="submit">Сохранить</button>
                        <button type="button" onClick={() => navigate(`/worlds/${worldId}/campaigns/${campaignId}`)}>Отмена</button>
                    </div>
                </form>
            </div>
        </div>
    );
}