import { statInput } from '../utils/statInput.js';
import { validateStats } from '../../../shared/validateStats.mjs';
import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../services/api.js';

export default function PlayerPartyCreatureForm() {
    const { worldId, campaignId, creatureId } = useParams();
    const isEdit = Boolean(creatureId);
    const navigate = useNavigate();

    const [formData, setFormData] = useState({
        name: '', type: '', hp: '', ac: '', vulnerabilities: '', resistances: '', description: '',
    });
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const backPath = `/worlds/${worldId}/campaigns/${campaignId}/player`;

    // Загрузка записи группового бестиария для редактирования
    useEffect(() => {
        if (!isEdit) return;
        setLoading(true);
        api.get(`/player/campaigns/${campaignId}/party-creatures`)
            .then(({ data }) => {
                const found = data.find(c => c.id === parseInt(creatureId, 10));
                if (found) {
                    setFormData({
                        name: found.name || '',
                        type: found.type || '',
                        hp: found.hp != null ? String(found.hp) : '',
                        ac: found.ac != null ? String(found.ac) : '',
                        vulnerabilities: found.vulnerabilities || '',
                        resistances: found.resistances || '',
                        description: found.description || '',
                    });
                } else {
                    setError('Существо не найдено');
                }
            })
            .catch(err => setError(err.response?.data?.error || 'Ошибка загрузки'))
            .finally(() => setLoading(false));
    }, [isEdit, creatureId, campaignId]);

    const handleChange = (name, value) => setFormData(prev => ({ ...prev, [name]: value }));

    const handleSubmit = async (e) => {
        e.preventDefault();
        const error = validateStats({ hp: formData.hp || undefined, ac: formData.ac || undefined }, 'party');
        if (error) return setError(error);
        setSaving(true);
        setError('');
        const payload = {
            name: formData.name,
            type: formData.type || null,
            hp: formData.hp ? Number(formData.hp) : null,
            ac: formData.ac ? Number(formData.ac) : null,
            vulnerabilities: formData.vulnerabilities || null,
            resistances: formData.resistances || null,
            description: formData.description || null,
        };
        try {
            if (isEdit) {
                await api.patch(`/player/campaigns/${campaignId}/party-creatures/${creatureId}`, payload);
            } else {
                await api.post(`/player/campaigns/${campaignId}/party-creatures`, payload);
            }
            navigate(backPath);
        } catch (err) {
            setError(err.response?.data?.error || 'Ошибка сохранения');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!confirm('Удалить запись из группового бестиария?')) return;
        setSaving(true);
        try {
            await api.delete(`/player/campaigns/${campaignId}/party-creatures/${creatureId}`);
            navigate(backPath);
        } catch (err) {
            setError(err.response?.data?.error || 'Ошибка удаления');
            setSaving(false);
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;

    return (
        <div style={{ maxWidth: 600, margin: '0 auto', padding: '2rem 1rem' }}>
            <div className="panel">
                <h2 style={{ fontFamily: "'PT Serif', serif" }}>
                    {isEdit ? 'Редактирование записи' : 'Новая запись в групповом бестиарии'}
                </h2>

                {error && (
                    <div style={{ padding: '0.75rem', background: 'rgba(139, 0, 0, 0.2)', border: '1px solid #8b0000', borderRadius: '6px', marginBottom: '1rem', color: '#ff8a80', fontSize: '0.9rem' }}>
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {/* Название существа */}
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Название *</label>
                        <input type="text" value={formData.name} onChange={(e) => handleChange('name', e.target.value)} required style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Тип</label>
                            <input type="text" value={formData.type} onChange={(e) => handleChange('type', e.target.value)} placeholder="Например: Гуманоид" style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>КБ</label>
                            <input {...statInput} value={formData.ac} onChange={(e) => handleChange('ac', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                        </div>
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Текущие ОЗ</label>
                        <input {...statInput} value={formData.hp} onChange={(e) => handleChange('hp', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Уязвимости</label>
                        <input type="text" value={formData.vulnerabilities} onChange={(e) => handleChange('vulnerabilities', e.target.value)} placeholder="Например: Дробящий" style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Сопротивления</label>
                        <input type="text" value={formData.resistances} onChange={(e) => handleChange('resistances', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Описание</label>
                        <textarea value={formData.description} onChange={(e) => handleChange('description', e.target.value)} rows={4} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }} />
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                        <button type="submit" disabled={saving}>{saving ? 'Сохранение...' : 'Сохранить'}</button>
                        <button type="button" onClick={() => navigate(backPath)} disabled={saving}>Отмена</button>
                        {isEdit && (
                            <button type="button" onClick={handleDelete} disabled={saving} style={{ marginLeft: 'auto', background: '#8b0000' }}>
                                Удалить
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
}
