import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api.js';

export default function LocationForm() {
    const { worldId, locationId } = useParams();
    const navigate = useNavigate();
    const isEdit = !!locationId;

    const [formData, setFormData] = useState({
        name: '',
        level: '',
        parent_id: '',
        description: '',
        is_visible_to_players: true,
        image_path: null,
    });
    const [parents, setParents] = useState([]);
    const [imagePreview, setImagePreview] = useState(null);
    const [loading, setLoading] = useState(isEdit);

    // Загрузка данных для редактирования и списка родителей
    useEffect(() => {
        const fetchData = async () => {
            try {
                // Загружаем все локации мира, чтобы построить список родителей
                const locationsRes = await api.get(`/worlds/${worldId}/locations`);
                setParents(locationsRes.data);

                if (isEdit) {
                    const locationRes = await api.get(`/locations/${locationId}`);
                    const loc = locationRes.data;
                    setFormData({
                        name: loc.name,
                        level: loc.level,
                        parent_id: loc.parent_id || '',
                        description: loc.description || '',
                        is_visible_to_players: loc.is_visible_to_players,
                        image_path: loc.image_path,
                    });
                    if (loc.image_path) {
                        setImagePreview(`http://localhost:3001${loc.image_path}`);
                    }
                }
            } catch (err) {
                alert('Ошибка загрузки: ' + (err.response?.data?.error || err.message));
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [worldId, locationId, isEdit]);

    const handleChange = (name, value) => {
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleImageChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const uploadData = new FormData();
        uploadData.append('file', file);

        try {
            const res = await api.post('/upload?type=locations', uploadData, { headers: { 'Content-Type': 'multipart/form-data' } });
            setFormData(prev => ({ ...prev, image_path: res.data.path }));
            setImagePreview(URL.createObjectURL(file));
        } catch (err) {
            alert('Ошибка загрузки изображения: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const payload = {
                name: formData.name,
                level: formData.level,
                parent_id: formData.parent_id || null,
                description: formData.description,
                is_visible_to_players: formData.is_visible_to_players,
                image_path: formData.image_path,
            };

            if (isEdit) {
                await api.put(`/locations/${locationId}`, payload);
            } else {
                await api.post(`/worlds/${worldId}/locations`, payload);
            }
            navigate(`/worlds/${worldId}?tab=locations`);
        } catch (err) {
            alert('Ошибка сохранения: ' + (err.response?.data?.error || err.message));
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;

    // Фильтруем родителей: нельзя выбрать себя или своих потомков (упрощённо: показываем все, кроме текущей)
    const availableParents = parents.filter(p => p.id !== parseInt(locationId));

    return (
        <div style={{ maxWidth: 600, margin: '0 auto', padding: '2rem 1rem' }}>
            <div className="panel">
                <h2 style={{ fontFamily: "'PT Serif', serif", color: 'var(--text-light)' }}>
                    {isEdit ? 'Редактировать локацию' : 'Новая локация'}
                </h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Название *</label>
                        <input
                            type="text"
                            value={formData.name}
                            onChange={(e) => handleChange('name', e.target.value)}
                            required
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Уровень иерархии *</label>
                        <select
                            value={formData.level}
                            onChange={(e) => handleChange('level', e.target.value)}
                            required
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        >
                            <option value="">— Выберите уровень —</option>
                            <option value="country">Страна</option>
                            <option value="region">Регион</option>
                            <option value="city">Город</option>
                            <option value="location">Локация</option>
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Родительская локация</label>
                        <select
                            value={formData.parent_id}
                            onChange={(e) => handleChange('parent_id', e.target.value)}
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        >
                            <option value="">— Нет (корневой уровень) —</option>
                            {availableParents.map(loc => (
                                <option key={loc.id} value={loc.id}>
                                    {loc.name} ({loc.level === 'country' ? 'Страна' : loc.level === 'region' ? 'Регион' : loc.level === 'city' ? 'Город' : 'Локация'})
                                </option>
                            ))}
                        </select>
                        <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: '0.25rem 0 0 0', color: 'var(--text-light)' }}>
                            Страна не имеет родителя. Регион привязан к стране. Город к региону. Локация к городу.
                        </p>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Описание</label>
                        <textarea
                            value={formData.description}
                            onChange={(e) => handleChange('description', e.target.value)}
                            rows={4}
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Изображение</label>
                        <input
                            type="file"
                            accept="image/*"
                            onChange={handleImageChange}
                            style={{ marginBottom: '0.5rem', color: 'var(--text-light)' }}
                        />
                        {imagePreview && (
                            <img
                                src={imagePreview}
                                alt="Превью"
                                style={{
                                    width: '100%',
                                    maxHeight: '200px',
                                    objectFit: 'cover',
                                    borderRadius: '8px',
                                    border: '2px solid var(--border)'
                                }}
                            />
                        )}
                    </div>

                    <div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 'bold', color: 'var(--text-light)' }}>
                            <input
                                type="checkbox"
                                checked={formData.is_visible_to_players}
                                onChange={(e) => handleChange('is_visible_to_players', e.target.checked)}
                                style={{ width: '18px', height: '18px' }}
                            />
                            Видим игрокам
                        </label>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                        <button type="submit">{isEdit ? 'Сохранить изменения' : 'Создать'}</button>
                        <button type="button" onClick={() => navigate(`/worlds/${worldId}?tab=locations`)}>Отмена</button>
                    </div>
                </form>
            </div>
        </div>
    );
}