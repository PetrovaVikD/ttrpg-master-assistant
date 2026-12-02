import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

export default function ItemForm() {
    const { worldId } = useParams();
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        name: '', type: '', rarity: '', requires_attunement: false,
        weight: 0, cost: '', description: '', properties: [],
        is_visible_to_players: true,
    });
    const [imagePreview, setImagePreview] = useState(null);
    const [newProperty, setNewProperty] = useState('');

    const handleChange = (name, value) => setFormData(prev => ({ ...prev, [name]: value }));

    const handleAddProperty = () => {
        if (!newProperty.trim()) return;
        setFormData(prev => ({ ...prev, properties: [...prev.properties, newProperty.trim()] }));
        setNewProperty('');
    };

    const handleRemoveProperty = (i) => {
        setFormData(prev => ({ ...prev, properties: prev.properties.filter((_, idx) => idx !== i) }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        alert('Предмет сохранён: ' + formData.name);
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
        <div style={{ maxWidth: 700, margin: '0 auto', padding: '2rem 1rem' }}>
            <div className="panel">
                <h2 style={{ fontFamily: "'PT Serif', serif" }}>Новый предмет</h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Название *</label>
                            <input type="text" value={formData.name} onChange={(e) => handleChange('name', e.target.value)} required style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Тип *</label>
                            <select value={formData.type} onChange={(e) => handleChange('type', e.target.value)} required style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}>
                                <option value="">— Выберите тип —</option>
                                <option value="Оружие">Оружие</option>
                                <option value="Броня">Броня</option>
                                <option value="Зелье">Зелье</option>
                                <option value="Свиток">Свиток</option>
                                <option value="Кольцо">Кольцо</option>
                                <option value="Амулет">Амулет</option>
                                <option value="Посох">Посох</option>
                                <option value="Жезл">Жезл</option>
                                <option value="Палочка">Палочка</option>
                                <option value="Чудодейственный предмет">Чудодейственный предмет</option>
                                <option value="Расходник">Расходник</option>
                                <option value="Обычное снаряжение">Обычное снаряжение</option>
                            </select>
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Редкость *</label>
                            <select value={formData.rarity} onChange={(e) => handleChange('rarity', e.target.value)} required style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}>
                                <option value="">— Выберите редкость —</option>
                                <option value="Обычный">Обычный</option>
                                <option value="Необычный">Необычный</option>
                                <option value="Редкий">Редкий</option>
                                <option value="Очень редкий">Очень редкий</option>
                                <option value="Легендарный">Легендарный</option>
                                <option value="Артефакт">Артефакт</option>
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Вес (фнт.)</label>
                            <input type="number" step="0.1" value={formData.weight} onChange={(e) => handleChange('weight', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Стоимость</label>
                            <input type="text" value={formData.cost} onChange={(e) => handleChange('cost', e.target.value)} placeholder="Например: 500 зм" style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                        </div>
                    </div>

                    <div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 'bold' }}>
                            <input type="checkbox" checked={formData.requires_attunement} onChange={(e) => handleChange('requires_attunement', e.target.checked)} style={{ width: '18px', height: '18px' }} />
                            Требуется настройка
                        </label>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Описание</label>
                        <textarea value={formData.description} onChange={(e) => handleChange('description', e.target.value)} rows={4} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }} />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold' }}>Свойства</label>
                        {formData.properties.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
                                {formData.properties.map((p, i) => (
                                    <span key={i} style={{ background: 'var(--panel-medium)', padding: '0.25rem 0.5rem', borderRadius: '4px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                        {p}
                                        <button type="button" onClick={() => handleRemoveProperty(i)} style={{ background: 'transparent', border: 'none', color: '#8b0000', cursor: 'pointer', fontSize: '1rem', padding: 0 }}>×</button>
                                    </span>
                                ))}
                            </div>
                        )}
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <input type="text" value={newProperty} onChange={(e) => setNewProperty(e.target.value)} placeholder="Например: Фехтовальное, Лёгкое" style={{ flex: 1, padding: '0.5rem', fontFamily: 'inherit' }} />
                            <button type="button" onClick={handleAddProperty} style={{ padding: '0.5rem 1rem', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontFamily: 'inherit' }}>+ Добавить</button>
                        </div>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Изображение</label>
                        <input type="file" accept="image/*" onChange={handleImageChange} style={{ marginBottom: '0.5rem' }} />
                        {imagePreview && <img src={imagePreview} alt="Превью" style={{ width: '120px', height: '120px', objectFit: 'cover', borderRadius: '8px', border: '2px solid var(--border)' }} />}
                    </div>

                    <div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 'bold' }}>
                            <input type="checkbox" checked={formData.is_visible_to_players} onChange={(e) => handleChange('is_visible_to_players', e.target.checked)} style={{ width: '18px', height: '18px' }} />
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