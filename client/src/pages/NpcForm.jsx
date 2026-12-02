import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

// Демо-список персонажей мира (МПС)
const DEMO_CHARACTERS = [
    { id: 15, name: 'Филорен Мелсат' }
];

export default function NpcForm() {
    const { worldId } = useParams();
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        name: '',
        gender: '',
        race: '',
        occupation: '',
        residence: '',
        description: '',
        master_notes: '',
        is_visible_to_players: true,
        linked_character_id: '',
    });
    const [imagePreview, setImagePreview] = useState(null);

    const handleChange = (name, value) => {
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        const linkedChar = DEMO_CHARACTERS.find(c => c.id === parseInt(formData.linked_character_id));
        const classInfo = linkedChar ? 'Класс: ' + linkedChar.name : 'Без класса';
        alert(`НПС сохранён: ${formData.name}\n${classInfo}`);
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
                <h2 style={{ fontFamily: "'PT Serif', serif" }}>Новый НПС</h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Имя *</label>
                        <input
                            type="text"
                            value={formData.name}
                            onChange={(e) => handleChange('name', e.target.value)}
                            required
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Пол</label>
                        <select
                            value={formData.gender}
                            onChange={(e) => handleChange('gender', e.target.value)}
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        >
                            <option value="">— Не выбрано —</option>
                            <option value="Мужской">Мужской</option>
                            <option value="Женский">Женский</option>
                            <option value="Другой">Другой</option>
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Раса</label>
                        <input
                            type="text"
                            value={formData.race}
                            onChange={(e) => handleChange('race', e.target.value)}
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Род деятельности</label>
                        <input
                            type="text"
                            value={formData.occupation}
                            onChange={(e) => handleChange('occupation', e.target.value)}
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Место проживания</label>
                        <input
                            type="text"
                            value={formData.residence}
                            onChange={(e) => handleChange('residence', e.target.value)}
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        />
                    </div>

                    {/* НОВОЕ ПОЛЕ: Связанный МПС */}
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>
                            Связанный МПС (персонаж)
                        </label>
                        <select
                            value={formData.linked_character_id}
                            onChange={(e) => handleChange('linked_character_id', e.target.value)}
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                        >
                            <option value="">— Не выбран —</option>
                            {DEMO_CHARACTERS.map(char => (
                                <option key={char.id} value={char.id}>
                                    {char.name}
                                </option>
                            ))}
                        </select>
                        <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: '0.25rem 0 0 0' }}>
                            При наличии МПС будет автоматически определён класс НПС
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
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Заметки мастера</label>
                        <textarea
                            value={formData.master_notes}
                            onChange={(e) => handleChange('master_notes', e.target.value)}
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
                                    width: '120px',
                                    height: '120px',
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