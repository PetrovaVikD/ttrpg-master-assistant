import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const AVAILABLE_SKILLS = [
    'Акробатика', 'Анализ', 'Атлетика', 'Восприятие', 'Выживание',
    'Выступление', 'Запугивание', 'История', 'Магия', 'Медицина',
    'Обман', 'Природа', 'Проницательность', 'Религия', 'Скрытность',
    'Убеждение', 'Уход за животными', 'Уличная грамота'
];

const DEMO_NPCS = [
    { id: 1, name: 'Галдор Зетри' },
    { id: 2, name: 'Филорен Мелсат' },
    { id: 3, name: 'Тархун' },
];

const DEMO_PLAYERS = [
    { id: 10, name: 'user2@test.ru' },
    { id: 11, name: 'user3@test.ru' },
];

export default function CharacterForm() {
    const { worldId, campaignId } = useParams();
    const navigate = useNavigate();

    // Определяем режим по наличию campaignId в URL
    const mode = campaignId ? 'ps' : 'mps';

    const backPath = campaignId
        ? `/worlds/${worldId}/campaigns/${campaignId}`
        : `/worlds/${worldId}`;

    const [formData, setFormData] = useState({
        name: '',
        race: '',
        class: '',
        level: 1,
        hp: 10,
        ac: 10,
        linked_npc_id: '',
        player_id: '',
        stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        skills: [],
        actions: [],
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
        if (mode === 'mps') {
            const linkedNpc = DEMO_NPCS.find(n => n.id === parseInt(formData.linked_npc_id));
            alert(`МПС сохранён: ${formData.name}${linkedNpc ? '\nСвязан с НПС: ' + linkedNpc.name : ''}`);
        } else {
            const player = DEMO_PLAYERS.find(p => p.id === parseInt(formData.player_id));
            alert(`ПС сохранён: ${formData.name}${player ? '\nНазначен игроку: ' + player.email : ''}`);
        }
        navigate(backPath);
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
                <div style={{ marginBottom: '1rem' }}>
                    <h2 style={{ fontFamily: "'PT Serif', serif", margin: 0 }}>
                        {mode === 'ps' ? 'Новый персонаж игрока (ПС)' : 'Новый игровой персонаж мастера (МПС)'}
                    </h2>
                </div>

                <p style={{ fontSize: '0.9rem', opacity: 0.8, marginTop: 0, marginBottom: '1rem' }}>
                    {mode === 'ps'
                        ? 'Персонаж игрока будет назначен на текущую кампанию. Его видимость и доступность определяются участниками кампании.'
                        : 'Игровой персонаж мастера — альтер эго НПС в бою. Свяжите его с существующим НПС мира, чтобы автоматически подтянуть описание и предысторию.'}
                </p>

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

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
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Раса *</label>
                                <input
                                    type="text"
                                    value={formData.race}
                                    onChange={(e) => handleChange('race', e.target.value)}
                                    required
                                    placeholder="Например: Тифлинг, Аасимар, Голиаф"
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Класс *</label>
                                <select
                                    value={formData.class}
                                    onChange={(e) => handleChange('class', e.target.value)}
                                    required
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                >
                                    <option value="">— Выберите класс —</option>
                                    <option value="Воин">Воин</option>
                                    <option value="Маг">Маг</option>
                                    <option value="Плут">Плут</option>
                                    <option value="Следопыт">Следопыт</option>
                                    <option value="Жрец">Жрец</option>
                                    <option value="Варвар">Варвар</option>
                                    <option value="Бард">Бард</option>
                                    <option value="Друид">Друид</option>
                                    <option value="Монах">Монах</option>
                                    <option value="Паладин">Паладин</option>
                                    <option value="Чернокнижник">Чернокнижник</option>
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Уровень</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="20"
                                    value={formData.level}
                                    onChange={(e) => handleChange('level', e.target.value)}
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>HP</label>
                                <input
                                    type="number"
                                    value={formData.hp}
                                    onChange={(e) => handleChange('hp', e.target.value)}
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            </div>
                        </div>

                        {/* ПОЛЕ ПРИВЯЗКИ — зависит от режима */}
                        {mode === 'mps' ? (
                            <div style={{ marginTop: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Связанный НПС</label>
                                <select
                                    value={formData.linked_npc_id}
                                    onChange={(e) => handleChange('linked_npc_id', e.target.value)}
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                >
                                    <option value="">— Не выбран —</option>
                                    {DEMO_NPCS.map(npc => (
                                        <option key={npc.id} value={npc.id}>{npc.name}</option>
                                    ))}
                                </select>
                                <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: '0.25rem 0 0 0' }}>
                                    При наличии связанного НПС описание и предыстория берутся из его карточки
                                </p>
                            </div>
                        ) : (
                            <div style={{ marginTop: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Игрок *</label>
                                <select
                                    value={formData.player_id}
                                    onChange={(e) => handleChange('player_id', e.target.value)}
                                    required
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                >
                                    <option value="">— Выберите игрока —</option>
                                    {DEMO_PLAYERS.map(player => (
                                        <option key={player.id} value={player.id}>{player.email}</option>
                                    ))}
                                </select>
                                <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: '0.25rem 0 0 0' }}>
                                    Персонаж будет автоматически назначен на эту кампанию и доступен выбранному игроку
                                </p>
                            </div>
                        )}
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
                        {formData.skills.length > 0 && (
                            <div style={{ marginTop: '0.75rem', padding: '0.5rem', background: 'var(--panel-medium)', borderRadius: '6px' }}>
                                <strong style={{ fontSize: '0.85rem' }}>Выбрано: </strong>
                                <span style={{ fontSize: '0.85rem' }}>{formData.skills.join(', ')}</span>
                            </div>
                        )}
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
                                    placeholder="Название (например: Короткий меч)"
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
                                    placeholder="Описание (например: Попадание: +6 к попаданию, досягаемость 5 фт. Урон: 1к6+4 колющего урона.)"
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

                    {/* Кнопки */}
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                        <button type="submit">Сохранить</button>
                        <button type="button" onClick={() => navigate(backPath)}>Отмена</button>
                    </div>
                </form>
            </div>
        </div>
    );
}