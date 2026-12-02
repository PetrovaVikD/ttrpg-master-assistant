import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const AVAILABLE_SKILLS = [
    'Акробатика', 'Анализ', 'Атлетика', 'Восприятие', 'Выживание',
    'Выступление', 'Запугивание', 'История', 'Ловкость рук', 'Магия', 'Медицина',
    'Обман', 'Природа', 'Проницательность', 'Религия', 'Скрытность',
    'Убеждение', 'Уход за животными'
];

export default function CreatureForm() {
    const { worldId } = useParams();
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        name: '',
        type: '',
        size: '',
        alignment: '',
        hp: 10,
        ac: 10,
        speed: '30 фт.',
        cr: '0',
        xp: 10,
        stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        skills: [],
        vulnerabilities: [],
        resistances: [],
        immunities: [],
        senses: '',
        languages: '',
        actions: [],
        description: '',
    });
    const [imagePreview, setImagePreview] = useState(null);
    const [newAction, setNewAction] = useState({ name: '', type: 'Ближняя атака', description: '' });

    const handleChange = (name, value) => {
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleStatChange = (stat, value) => {
        setFormData(prev => ({
            ...prev,
            stats: { ...prev.stats, [stat]: parseInt(value) || 0 }
        }));
    };

    const handleSkillToggle = (skill) => {
        setFormData(prev => ({
            ...prev,
            skills: prev.skills.includes(skill)
                ? prev.skills.filter(s => s !== skill)
                : [...prev.skills, skill]
        }));
    };

    const handleAddAction = () => {
        if (!newAction.name.trim()) return;
        setFormData(prev => ({
            ...prev,
            actions: [...prev.actions, { ...newAction }]
        }));
        setNewAction({ name: '', type: 'Ближняя атака', description: '' });
    };

    const handleRemoveAction = (index) => {
        setFormData(prev => ({
            ...prev,
            actions: prev.actions.filter((_, i) => i !== index)
        }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        alert('Существо сохранено: ' + formData.name);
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
                <h2 style={{ fontFamily: "'PT Serif', serif" }}>Новое существо</h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                    {/* Основная информация */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem' }}>Основная информация</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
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
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Тип *</label>
                                <select
                                    value={formData.type}
                                    onChange={(e) => handleChange('type', e.target.value)}
                                    required
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                >
                                    <option value="">— Выберите тип —</option>
                                    <option value="Аберрация">Аберрация</option>
                                    <option value="Зверь">Зверь</option>
                                    <option value="Великан">Великан</option>
                                    <option value="Гуманоид">Гуманоид</option>
                                    <option value="Дракон">Дракон</option>
                                    <option value="Нежить">Нежить</option>
                                    <option value="Растение">Растение</option>
                                    <option value="Слизь">Слизь</option>
                                    <option value="Фея">Фея</option>
                                    <option value="Конструкт">Конструкт</option>
                                    <option value="Исчадие">Исчадие</option>
                                    <option value="Небожитель">Небожитель</option>
                                    <option value="Элементаль">Элементаль</option>
                                    <option value="Монстр">Монстр</option>
                                </select>
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Размер *</label>
                                <select
                                    value={formData.size}
                                    onChange={(e) => handleChange('size', e.target.value)}
                                    required
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                >
                                    <option value="">— Выберите размер —</option>
                                    <option value="Крошечный">Крошечный</option>
                                    <option value="Маленький">Маленький</option>
                                    <option value="Средний">Средний</option>
                                    <option value="Большой">Большой</option>
                                    <option value="Огромный">Огромный</option>
                                    <option value="Гигантский">Гигантский</option>
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Мировоззрение</label>
                                <input
                                    type="text"
                                    value={formData.alignment}
                                    onChange={(e) => handleChange('alignment', e.target.value)}
                                    placeholder="Например: Нейтрально-злой"
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Скорость</label>
                                <input
                                    type="text"
                                    value={formData.speed}
                                    onChange={(e) => handleChange('speed', e.target.value)}
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>КБ</label>
                                <input
                                    type="number"
                                    value={formData.ac}
                                    onChange={(e) => handleChange('ac', e.target.value)}
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Хиты</label>
                                <input
                                    type="number"
                                    value={formData.hp}
                                    onChange={(e) => handleChange('hp', e.target.value)}
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Опасность (CR)</label>
                                <input
                                    type="text"
                                    value={formData.cr}
                                    onChange={(e) => handleChange('cr', e.target.value)}
                                    placeholder="Например: 1/4, 1, 5"
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Опыт (XP)</label>
                                <input
                                    type="number"
                                    value={formData.xp}
                                    onChange={(e) => handleChange('xp', e.target.value)}
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Характеристики */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem' }}>Характеристики</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.5rem' }}>
                            {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(stat => (
                                <div key={stat}>
                                    <label style={{ fontSize: '0.75rem', opacity: 0.8, textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>
                                        {stat === 'str' ? 'СИЛ' : stat === 'dex' ? 'ЛОВ' : stat === 'con' ? 'ТЕЛ' : stat === 'int' ? 'ИНТ' : stat === 'wis' ? 'МДР' : 'ХАР'}
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        max="30"
                                        value={formData.stats[stat]}
                                        onChange={(e) => handleStatChange(stat, e.target.value)}
                                        style={{ width: '100%', padding: '0.4rem', fontFamily: 'inherit' }}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Чувства и языки */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem' }}>Чувства и языки</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Чувства</label>
                                <input
                                    type="text"
                                    value={formData.senses}
                                    onChange={(e) => handleChange('senses', e.target.value)}
                                    placeholder="Например: Тёмное зрение 60 фт."
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Языки</label>
                                <input
                                    type="text"
                                    value={formData.languages}
                                    onChange={(e) => handleChange('languages', e.target.value)}
                                    placeholder="Например: Общий, Гоблинский"
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Уязвимости/Сопротивления/Иммунитеты */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem' }}>Уязвимости, сопротивления, иммунитеты</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: '#c0392b' }}>Уязвимости</label>
                                <input
                                    type="text"
                                    value={formData.vulnerabilities.join(', ')}
                                    onChange={(e) => handleChange('vulnerabilities', e.target.value.split(',').map(s => s.trim()).filter(s => s))}
                                    placeholder="Через запятую"
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Сопротивления</label>
                                <input
                                    type="text"
                                    value={formData.resistances.join(', ')}
                                    onChange={(e) => handleChange('resistances', e.target.value.split(',').map(s => s.trim()).filter(s => s))}
                                    placeholder="Через запятую"
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Иммунитеты</label>
                                <input
                                    type="text"
                                    value={formData.immunities.join(', ')}
                                    onChange={(e) => handleChange('immunities', e.target.value.split(',').map(s => s.trim()).filter(s => s))}
                                    placeholder="Через запятую"
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Навыки */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem' }}>Навыки</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                            {AVAILABLE_SKILLS.map(skill => (
                                <label key={skill} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.9rem' }}>
                                    <input
                                        type="checkbox"
                                        checked={formData.skills.includes(skill)}
                                        onChange={() => handleSkillToggle(skill)}
                                    />
                                    {skill}
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Действия */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem' }}>Действия</h3>

                        {formData.actions.length > 0 && (
                            <div style={{ marginBottom: '1rem' }}>
                                {formData.actions.map((action, i) => (
                                    <div key={i} style={{ padding: '0.75rem', marginBottom: '0.5rem', background: 'var(--panel-medium)', borderRadius: '6px', position: 'relative' }}>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveAction(i)}
                                            style={{ position: 'absolute', top: '0.5rem', right: '0.5rem', background: 'transparent', border: 'none', color: '#8b0000', cursor: 'pointer', fontSize: '1.2rem', padding: '0.25rem' }}
                                        >
                                            ×
                                        </button>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                            <strong style={{ fontFamily: "'PT Serif', serif" }}>{action.name}</strong>
                                            <span style={{ fontSize: '0.8rem', opacity: 0.7, fontStyle: 'italic' }}>{action.type}</span>
                                        </div>
                                        <p style={{ fontSize: '0.9rem', margin: '0.25rem 0 0 0' }}>{action.description}</p>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div style={{ padding: '1rem', background: '#3a2a22', borderRadius: '6px', border: '1px dashed var(--border)' }}>
                            <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.95rem' }}>Добавить действие</h4>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                <input
                                    type="text"
                                    placeholder="Название (например: Когти)"
                                    value={newAction.name}
                                    onChange={(e) => setNewAction(prev => ({ ...prev, name: e.target.value }))}
                                    style={{ padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                                <select
                                    value={newAction.type}
                                    onChange={(e) => setNewAction(prev => ({ ...prev, type: e.target.value }))}
                                    style={{ padding: '0.5rem', fontFamily: 'inherit' }}
                                >
                                    <option value="Ближняя атака">Ближняя атака</option>
                                    <option value="Дальняя атака">Дальняя атака</option>
                                    <option value="Заклинание">Заклинание</option>
                                    <option value="Особое">Особое</option>
                                </select>
                                <textarea
                                    placeholder="Описание (например: Попадание: +5 к попаданию, досягаемость 5 фт. Урон: 1к6+3 рубящего урона.)"
                                    value={newAction.description}
                                    onChange={(e) => setNewAction(prev => ({ ...prev, description: e.target.value }))}
                                    rows={2}
                                    style={{ padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }}
                                />
                                <button
                                    type="button"
                                    onClick={handleAddAction}
                                    style={{ padding: '0.5rem', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontFamily: 'inherit' }}
                                >
                                    + Добавить действие
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Изображение */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem' }}>Изображение</h3>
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
                                style={{ width: '150px', height: '150px', objectFit: 'cover', borderRadius: '8px', border: '2px solid var(--border)' }}
                            />
                        )}
                    </div>

                    <div style={{ marginTop: '1rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Описание</label>
                        <textarea
                            value={formData.description}
                            onChange={(e) => handleChange('description', e.target.value)}
                            rows={4}
                            placeholder="Краткое описание существа, его повадки и среда обитания"
                            style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }}
                        />
                    </div>

                    {/* Кнопки */}
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                        <button type="submit">Сохранить</button>
                        <button type="button" onClick={() => navigate(`/worlds/${worldId}`)}>Отмена</button>
                    </div>
                </form>
            </div>
        </div>
    );
}