import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api.js';

export default function MasterNoteForm() {
    const { worldId, campaignId, sectionId } = useParams();
    const navigate = useNavigate();
    const isEdit = !!sectionId;

    const [formData, setFormData] = useState({
        title: '',
        content: '',
        tags: [],
    });
    const [newTag, setNewTag] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        if (isEdit && sectionId) {
            api.get(`/sections/${sectionId}`)
                .then(res => {
                    setFormData({
                        title: res.data.name,
                        content: '', // content не редактируется на уровне секции
                        tags: res.data.tags || [],
                    });
                })
                .catch(err => setError(err.response?.data?.error || err.message))
                .finally(() => setLoading(false));
        } else {
            setLoading(false);
        }
    }, [sectionId, isEdit]);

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

    const goBack = () => {
        navigate(`/worlds/${worldId}/campaigns/${campaignId}?tab=master_notes`);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            if (isEdit) {
                await api.put(`/sections/${sectionId}`, {
                    name: formData.title,
                    tags: formData.tags,
                });
            } else {
                await api.post(`/campaigns/${campaignId}/sections`, {
                    name: formData.title,
                    content: formData.content,
                    tags: formData.tags,
                });
            }
            goBack();
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleDelete = async () => {
        if (!confirm('Удалить заметку и все разделы внутри? Это действие нельзя отменить.')) return;
        try {
            await api.delete(`/sections/${sectionId}`);
            goBack();
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;
    if (error) return <div style={{ padding: '2rem', color: '#8b0000' }}>Ошибка: {error}</div>;

    return (
        <div style={{ maxWidth: 700, margin: '0 auto', padding: '2rem 1rem' }}>
            <div className="panel">
                <div style={{ marginBottom: '1rem' }}>
                    <h2 style={{ fontFamily: "'PT Serif', serif", margin: 0, color: 'var(--text-light)' }}>
                        {isEdit ? 'Редактировать заметку' : 'Новая заметка'}
                    </h2>
                </div>

                {!isEdit && (
                    <p style={{ fontSize: '0.9rem', opacity: 0.8, marginTop: 0, marginBottom: '1rem', color: 'var(--text-light)' }}>
                        Приватная заметка, видимая только вам. Используйте для хранения сюжетных планов, идей для сессий и секретной информации.
                    </p>
                )}

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Заголовок *</label>
                        <input
                            type="text"
                            value={formData.title}
                            onChange={(e) => handleChange('title', e.target.value)}
                            required
                            placeholder="Например: Сессия 1"
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        />
                    </div>

                    {/* Поле "Содержание" только при создании — при редактировании content живёт в подзаметках */}
                    {!isEdit && (
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Содержание *</label>
                            <textarea
                                value={formData.content}
                                onChange={(e) => handleChange('content', e.target.value)}
                                required
                                rows={10}
                                placeholder="Текст заметки. Поддерживаются переносы строк."
                                style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical', lineHeight: '1.5' }}
                            />
                        </div>
                    )}

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Теги</label>

                        {formData.tags.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
                                {formData.tags.map((tag, i) => (
                                    <span
                                        key={i}
                                        style={{
                                            background: '#5a4a3a',
                                            padding: '0.25rem 0.5rem',
                                            borderRadius: '4px',
                                            fontSize: '0.85rem',
                                            color: 'var(--text-light)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.4rem',
                                            border: '1px solid #6b5a4a'
                                        }}
                                    >
                                        {tag}
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveTag(tag)}
                                            style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: 'var(--text-light)',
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
                                style={{ padding: '0.5rem 1rem', fontFamily: 'inherit' }}
                            >
                                + Добавить
                            </button>
                        </div>
                        <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: '0.25rem 0 0 0', color: 'var(--text-light)' }}>
                            Нажмите Enter или кнопку для добавления тега
                        </p>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
                        {isEdit && (
                            <button
                                type="button"
                                onClick={handleDelete}
                                style={{
                                    background: '#8b0000',
                                    color: 'var(--text-light)',
                                    border: 'none',
                                    padding: '0.5rem 1rem',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    fontFamily: 'inherit'
                                }}
                            >
                                Удалить заметку
                            </button>
                        )}
                        <div style={{ display: 'flex', gap: '0.5rem', marginLeft: isEdit ? 'auto' : 0 }}>
                            <button type="submit">{isEdit ? 'Сохранить' : 'Создать'}</button>
                            <button type="button" onClick={goBack}>Отмена</button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}