import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const DEMO_PARENT_LOCATIONS = [
    { id: 1, name: 'Королевство Теневых Земель', level: 'country' },
    { id: 2, name: 'Регион Кариaд', level: 'region' },
    { id: 3, name: 'Город Кариaд', level: 'city' },
];

export default function LocationForm() {
    const { worldId } = useParams();
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        name: '',
        level: '',
        parent_id: '',
        description: '',
        is_visible_to_players: true,
    });
    const [imagePreview, setImagePreview] = useState(null);

    const handleChange = (name, value) => {
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        alert('Локация сохранена: ' + formData.name);
        navigate(`/worlds/${worldId}`);
    };

    const handleImageChange = (e) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => setImagePreview(reader.result);
            reader.readAsDataURL(file);
        }
    };

    return (
        <div style={{ maxWidth: 600, margin: '0 auto', padding: '2rem 1rem' }}>
            <div className="panel">
                <h2 style={{ fontFamily: "'PT Serif', serif" }}>Новая локация</h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Название *</label>
                        <input
                            type="text"
                            value={formData.name}
                            onChange={(e) => handleChange('name', e.target.value)}
                            required
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Уровень иерархии *</label>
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
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Родительская локация</label>
                        <select
                            value={formData.parent_id}
                            onChange={(e) => handleChange('parent_id', e.target.value)}
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        >
                            <option value="">— Нет (корневой уровень) —</option>
                            {DEMO_PARENT_LOCATIONS.map(loc => (
                                <option key={loc.id} value={loc.id}>
                                    {loc.name} ({loc.level === 'country' ? 'Страна' : loc.level === 'region' ? 'Регион' : loc.level === 'city' ? 'Город' : 'Локация'})
                                </option>
                            ))}
                        </select>
                        <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: '0.25rem 0 0 0' }}>
                            Страна не имеет родителя. Регион привязан к стране. Город к региону. Локация к городу.
                        </p>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Описание</label>
                        <textarea
                            value={formData.description}
                            onChange={(e) => handleChange('description', e.target.value)}
                            rows={4}
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Изображение</label>
                        <input
                            type="file"
                            accept="image/*"
                            onChange={handleImageChange}
                            style={{ marginBottom: '0.5rem' }}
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
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 'bold' }}>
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
                        <button type="submit">Сохранить</button>
                        <button type="button" onClick={() => navigate(`/worlds/${worldId}`)}>Отмена</button>
                    </div>
                </form>
            </div>
        </div>
    );
}