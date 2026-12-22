import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api.js';

export default function NpcForm() {
    const { worldId, npcId } = useParams();
    const navigate = useNavigate();
    const isEdit = !!npcId;

    const [formData, setFormData] = useState({
        name: '', gender: '', race: '', occupation: '', residence: '',
        description: '', master_notes: '', is_visible_to_players: true,
        linked_character_id: '', image_path: null,
    });
    const [characters, setCharacters] = useState([]);
    const [imagePreview, setImagePreview] = useState(null);
    const [loading, setLoading] = useState(isEdit);

    useEffect(() => {
        const fetchData = async () => {
            try {
                // Загружаем список МПС для выпадающего списка
                // (предполагаем, что endpoint /worlds/:worldId/characters существует)
                const charsRes = await api.get(`/worlds/${worldId}/characters`).catch(() => ({ data: [] }));
                setCharacters(charsRes.data);

                if (isEdit) {
                    const npcRes = await api.get(`/npcs/${npcId}`);
                    const npc = npcRes.data;
                    setFormData({
                        name: npc.name, gender: npc.gender || '', race: npc.race || '',
                        occupation: npc.occupation || '', residence: npc.residence || '',
                        description: npc.description || '', master_notes: npc.master_notes || '',
                        is_visible_to_players: npc.is_visible_to_players,
                        linked_character_id: npc.linked_character_id || '',
                        image_path: npc.image_path,
                    });
                    if (npc.image_path) {
                        setImagePreview(`http://localhost:3001${npc.image_path}`);
                    }
                }
            } catch (err) {
                alert('Ошибка загрузки: ' + (err.response?.data?.error || err.message));
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [worldId, npcId, isEdit]);

    const handleChange = (name, value) => setFormData(prev => ({ ...prev, [name]: value }));

    const handleImageChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const uploadData = new FormData();
        uploadData.append('file', file);
        try {
            const res = await api.post('/upload?type=npcs', uploadData, { headers: { 'Content-Type': 'multipart/form-data' } });
            setFormData(prev => ({ ...prev, image_path: res.data.path }));
            setImagePreview(URL.createObjectURL(file));
        } catch (err) {
            alert('Ошибка загрузки изображения: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const payload = { ...formData, linked_character_id: formData.linked_character_id || null };
            if (isEdit) {
                await api.put(`/npcs/${npcId}`, payload);
            } else {
                await api.post(`/worlds/${worldId}/npcs`, payload);
            }
            navigate(`/worlds/${worldId}?tab=npcs`);
        } catch (err) {
            alert('Ошибка сохранения: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleDelete = async () => {
        if (!confirm('Удалить этого НПС? Это действие нельзя отменить.')) return;
        try {
            await api.delete(`/npcs/${npcId}`);
            navigate(`/worlds/${worldId}?tab=npcs`);
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;

    return (
        <div style={{ maxWidth: 600, margin: '0 auto', padding: '2rem 1rem' }}>
            <div className="panel">
                <h2 style={{ fontFamily: "'PT Serif', serif", color: 'var(--text-light)' }}>
                    {isEdit ? 'Редактировать НПС' : 'Новый НПС'}
                </h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Имя *</label>
                        <input type="text" value={formData.name} onChange={(e) => handleChange('name', e.target.value)} required style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Пол</label>
                        <select value={formData.gender} onChange={(e) => handleChange('gender', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}>
                            <option value="">— Не выбрано —</option>
                            <option value="male">Мужской</option>
                            <option value="female">Женский</option>
                            <option value="other">Другой</option>
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Раса</label>
                        <input type="text" value={formData.race} onChange={(e) => handleChange('race', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Род деятельности</label>
                        <input type="text" value={formData.occupation} onChange={(e) => handleChange('occupation', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Место проживания</label>
                        <input type="text" value={formData.residence} onChange={(e) => handleChange('residence', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Связанный МПС</label>
                        <select value={formData.linked_character_id} onChange={(e) => handleChange('linked_character_id', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}>
                            <option value="">— Не выбран —</option>
                            {characters.map(char => (
                                <option key={char.id} value={char.id}>{char.name}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Описание</label>
                        <textarea value={formData.description} onChange={(e) => handleChange('description', e.target.value)} rows={4} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }} />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Заметки мастера</label>
                        <textarea value={formData.master_notes} onChange={(e) => handleChange('master_notes', e.target.value)} rows={4} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }} />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Изображение</label>
                        <input type="file" accept="image/*" onChange={handleImageChange} style={{ marginBottom: '0.5rem', color: 'var(--text-light)' }} />
                        {imagePreview && (
                            <img src={imagePreview} alt="Превью" style={{ width: '120px', height: '120px', objectFit: 'cover', borderRadius: '8px', border: '2px solid var(--border)' }} />
                        )}
                    </div>

                    <div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 'bold', color: 'var(--text-light)' }}>
                            <input type="checkbox" checked={formData.is_visible_to_players} onChange={(e) => handleChange('is_visible_to_players', e.target.checked)} style={{ width: '18px', height: '18px' }} />
                            Видим игрокам
                        </label>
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
                                Удалить НПС
                            </button>
                        )}
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button type="submit">{isEdit ? 'Сохранить изменения' : 'Создать'}</button>
                            <button type="button" onClick={() => navigate(`/worlds/${worldId}?tab=npcs`)}>Отмена</button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}