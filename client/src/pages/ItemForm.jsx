import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import {addProperty, removeByIndex} from '../utils/formUtils.js';

const ITEM_TYPES = [
    'Оружие', 'Броня', 'Зелье', 'Свиток', 'Кольцо', 'Амулет', 'Посох',
    'Жезл', 'Палочка', 'Чудодейственный предмет', 'Расходник', 'Обычное снаряжение'
];

const RARITIES = ['Обычный', 'Необычный', 'Редкий', 'Очень редкий', 'Легендарный', 'Артефакт'];

const SUPPORTED_SYSTEM_ID = 1;

export default function ItemForm() {
    const { worldId, itemId } = useParams();
    const navigate = useNavigate();
    const isEdit = !!itemId;

    const [formData, setFormData] = useState({
        name: '', type: '', rarity: '', requires_attunement: false,
        weight: 0, cost: '', description: '', properties: [],
        is_visible_to_players: true, image_path: null,
    });
    const [newProperty, setNewProperty] = useState('');
    const [imagePreview, setImagePreview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [unsupported, setUnsupported] = useState(false);

    useEffect(() => {
        const init = async () => {
            try {
                const worldRes = await api.get(`/worlds/${worldId}`).catch(() => ({ data: {} }));
                if (worldRes.data.game_system_id !== SUPPORTED_SYSTEM_ID) {
                    setUnsupported(true);
                    setLoading(false);
                    return;
                }

                if (isEdit) {
                    const itemRes = await api.get(`/items/${itemId}`);
                    const item = itemRes.data;

                    // Извлекаем данные из JSONB properties для встроенных предметов
                    const propsObj = item.properties && typeof item.properties === 'object' ? item.properties : {};
                    const propsArray = Array.isArray(item.properties) ? item.properties : [];

                    setFormData({
                        name: item.name,
                        type: item.type || propsObj.type || '',
                        rarity: item.rarity || propsObj.rarity || '',
                        requires_attunement: item.requires_attunement || propsObj.attunement === true || propsObj.attunement === 'true',
                        weight: item.weight ?? propsObj.weight ?? 0,
                        cost: item.cost || propsObj.cost || '',
                        description: item.description || '',
                        properties: propsArray,
                        is_visible_to_players: item.is_visible_to_players ?? true,
                        image_path: item.image_path,
                    });

                    if (item.image_path) {
                        setImagePreview(`http://localhost:3001${item.image_path}`);
                    }
                }
            } catch (err) {
                alert('Ошибка загрузки: ' + (err.response?.data?.error || err.message));
            } finally {
                setLoading(false);
            }
        };
        init();
    }, [worldId, itemId, isEdit]);

    const handleChange = (name, value) => setFormData(prev => ({ ...prev, [name]: value }));


    const handleAddProperty = () => {
        if (!newProperty.trim()) return;

        setFormData(prev => ({
            ...prev,
            properties: addProperty(
                prev.properties,
                newProperty
            )
        }));

        setNewProperty('');
    };

    const handleRemoveProperty = (i) => {
        setFormData(prev => ({
            ...prev,
            properties: removeByIndex(
                prev.properties,
                i
            )
        }));
    };

    const handleImageChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const uploadData = new FormData();
        uploadData.append('file', file);
        try {
            const res = await api.post('/upload?type=items', uploadData, { headers: { 'Content-Type': 'multipart/form-data' } });
            setFormData(prev => ({ ...prev, image_path: res.data.path }));
            setImagePreview(URL.createObjectURL(file));
        } catch (err) {
            alert('Ошибка загрузки изображения: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleDelete = async () => {
        if (!confirm('Удалить этот предмет? Это действие нельзя отменить.')) return;
        try {
            await api.delete(`/items/${itemId}`);
            navigate(`/worlds/${worldId}?tab=items`);
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            // Формируем payload, упаковывая метаданные в properties для совместимости со встроенными предметами
            const payload = {
                name: formData.name,
                type: formData.type,
                rarity: formData.rarity,
                requires_attunement: formData.requires_attunement,
                weight: formData.weight,
                cost: formData.cost,
                description: formData.description,
                is_visible_to_players: formData.is_visible_to_players,
                image_path: formData.image_path || null,
                // Собираем единый объект properties
                properties: {
                    type: formData.type,
                    rarity: formData.rarity,
                    attunement: formData.requires_attunement,
                    weight: formData.weight,
                    cost: formData.cost,
                    properties: formData.properties // Массив текстовых свойств
                }
            };

            if (isEdit) {
                await api.put(`/items/${itemId}`, payload);
            } else {
                await api.post(`/worlds/${worldId}/items`, payload);
            }
            navigate(`/worlds/${worldId}?tab=items`);
        } catch (err) {
            alert('Ошибка сохранения: ' + (err.response?.data?.error || err.message));
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;

    if (unsupported) {
        return (
            <div className="panel" style={{ padding: '2rem', textAlign: 'center' }}>
                <h3 style={{ fontFamily: "'PT Serif', serif", color: 'var(--text-light)' }}>Создание предметов доступно только для D&D 5e</h3>
                <p style={{ color: 'var(--text-light)' }}>Для других систем используйте встроенный список предметов.</p>
                <button onClick={() => navigate(-1)} style={{ marginTop: '1rem' }}>Назад</button>
            </div>
        );
    }

    return (
        <div style={{ maxWidth: 700, margin: '0 auto', padding: '2rem 1rem' }}>
            <div className="panel">
                <h2 style={{ fontFamily: "'PT Serif', serif", color: 'var(--text-light)' }}>
                    {isEdit ? 'Редактировать предмет' : 'Новый предмет'}
                </h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Название *</label>
                            <input type="text" value={formData.name} onChange={(e) => handleChange('name', e.target.value)} required style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Тип *</label>
                            <select value={formData.type} onChange={(e) => handleChange('type', e.target.value)} required style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}>
                                <option value="">— Выберите тип —</option>
                                {ITEM_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                            </select>
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Редкость *</label>
                            <select value={formData.rarity} onChange={(e) => handleChange('rarity', e.target.value)} required style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}>
                                <option value="">— Выберите редкость —</option>
                                {RARITIES.map(r => <option key={r} value={r}>{r}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Вес (фнт.)</label>
                            <input type="number" step="0.1" value={formData.weight} onChange={(e) => handleChange('weight', parseFloat(e.target.value) || 0)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Стоимость</label>
                            <input type="text" value={formData.cost} onChange={(e) => handleChange('cost', e.target.value)} placeholder="500 зм" style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                        </div>
                    </div>

                    <div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 'bold', color: 'var(--text-light)' }}>
                            <input type="checkbox" checked={formData.requires_attunement} onChange={(e) => handleChange('requires_attunement', e.target.checked)} style={{ width: '18px', height: '18px' }} />
                            Требуется настройка
                        </label>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Описание</label>
                        <textarea value={formData.description} onChange={(e) => handleChange('description', e.target.value)} rows={4} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }} />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Свойства</label>
                        {formData.properties.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.5rem' }}>
                                {formData.properties.map((p, i) => (
                                    <span key={i} style={{ background: 'var(--panel-medium)', padding: '0.25rem 0.5rem', borderRadius: '4px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-light)' }}>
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
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Изображение</label>
                        <input type="file" accept="image/*" onChange={handleImageChange} style={{ marginBottom: '0.5rem', color: 'var(--text-light)' }} />
                        {imagePreview && <img src={imagePreview} alt="Превью" style={{ width: '120px', height: '120px', objectFit: 'cover', borderRadius: '8px', border: '2px solid var(--border)' }} />}
                    </div>

                    <div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 'bold', color: 'var(--text-light)' }}>
                            <input type="checkbox" checked={formData.is_visible_to_players} onChange={(e) => handleChange('is_visible_to_players', e.target.checked)} style={{ width: '18px', height: '18px' }} />
                            Видим игрокам
                        </label>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
                        {isEdit && (
                            <button type="button" onClick={handleDelete} style={{ background: '#8b0000', color: 'var(--text-light)', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer', fontFamily: 'inherit' }}>
                                Удалить предмет
                            </button>
                        )}
                        <div style={{ display: 'flex', gap: '0.5rem', marginLeft: isEdit ? 'auto' : 0 }}>
                            <button type="submit">{isEdit ? 'Сохранить изменения' : 'Создать'}</button>
                            <button type="button" onClick={() => navigate(`/worlds/${worldId}?tab=items`)}>Отмена</button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}