import { statInput } from '../utils/statInput.js';
import { validateStats } from '../../../shared/validateStats.mjs';
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import { calculateXP } from '../utils/creatureUtils.js';
import {toggleSkill, parseTextArray, addAction, removeByIndex} from '../utils/formUtils.js';

const AVAILABLE_SKILLS = [
    'Акробатика', 'Анализ', 'Атлетика', 'Восприятие', 'Выживание',
    'Выступление', 'Запугивание', 'История', 'Ловкость рук', 'Магия', 'Медицина',
    'Обман', 'Природа', 'Проницательность', 'Религия', 'Скрытность',
    'Убеждение', 'Уход за животными'
];

const CREATURE_TYPES = [
    'Аберрация', 'Зверь', 'Великан', 'Гуманоид', 'Дракон', 'Нежить',
    'Растение', 'Слизь', 'Фея', 'Конструкт', 'Исчадие', 'Небожитель',
    'Элементаль', 'Монстр'
];

const SIZES = ['Крошечный', 'Маленький', 'Средний', 'Большой', 'Огромный', 'Гигантский'];

const ALIGNMENTS = [
    'Законно-добрый', 'Нейтрально-добрый', 'Хаотично-добрый',
    'Законно-нейтральный', 'Истинно нейтральный', 'Хаотично-нейтральный',
    'Законно-злой', 'Нейтрально-злой', 'Хаотично-злой'
];

const ACTION_TYPES = ['Ближняя атака', 'Дальняя атака', 'Заклинание', 'Особое', 'Легендарное действие'];

const SUPPORTED_SYSTEM_ID = 1;

const labelStyle = {
    display: 'block',
    marginBottom: '0.25rem',
    fontWeight: 'bold',
    color: 'var(--text-light)',
    minHeight: '2.2em',
    lineHeight: '1.1em'
};

const inputStyle = { width: '100%', padding: '0.5rem', fontFamily: 'inherit' };

export default function CreatureForm() {
    const { worldId, creatureId } = useParams();
    const navigate = useNavigate();
    const isEdit = !!creatureId;

    const [formData, setFormData] = useState({
        name: '', type: '', size: '', alignment: '',
        hp: 10, current_hp: 10, ac: 10, speed: '30 фт.', cr: '0', xp: 10,
        ability_scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        skills: [],
        damage_resistances: [],
        damage_immunities: [],
        condition_immunities: [],
        senses: '',
        languages: '',
        actions: [],
        description: '',
    });

    const [resistText, setResistText] = useState('');
    const [dmgImmuneText, setDmgImmuneText] = useState('');
    const [condImmuneText, setCondImmuneText] = useState('');

    const [imagePreview, setImagePreview] = useState(null);
    const [newAction, setNewAction] = useState({ name: '', type: 'Ближняя атака', description: '' });
    const [loading, setLoading] = useState(true);
    const [worldData, setWorldData] = useState(null);

    // Загрузка данных мира и существа
    useEffect(() => {
        const init = async () => {
            try {
                const worldRes = await api.get(`/worlds/${worldId}`);
                setWorldData(worldRes.data);

                if (isEdit) {
                    const creatureRes = await api.get(`/creatures/${creatureId}`);
                    const c = creatureRes.data;
                    const stats = c.stats || {};

                    const skills = Array.isArray(stats.skills) ? stats.skills : [];
                    const dmgRes = Array.isArray(stats.damage_resistances) ? stats.damage_resistances : [];
                    const dmgImm = Array.isArray(stats.damage_immunities) ? stats.damage_immunities : [];
                    const condImm = Array.isArray(stats.condition_immunities) ? stats.condition_immunities : [];

                    setFormData({
                        name: c.name,
                        type: c.type || '',
                        size: stats.size || '',
                        alignment: stats.alignment || '',
                        hp: stats.hp ?? stats.hit_points ?? 10,
                        current_hp: stats.current_hp ?? stats.currentHp ?? stats.hp ?? stats.hit_points ?? 10,
                        ac: stats.ac ?? stats.armor_class ?? 10,
                        speed: stats.speed || '30 фт.',
                        cr: stats.cr ?? stats.level ?? '0',
                        xp: stats.xp ?? stats.experience ?? 10,
                        ability_scores: stats.ability_scores || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
                        skills,
                        damage_resistances: dmgRes,
                        damage_immunities: dmgImm,
                        condition_immunities: condImm,
                        senses: stats.senses || '',
                        languages: stats.languages || '',
                        actions: Array.isArray(stats.actions) ? stats.actions : [],
                        description: c.description || '',
                    });

                    setResistText(dmgRes.join(', '));
                    setDmgImmuneText(dmgImm.join(', '));
                    setCondImmuneText(condImm.join(', '));

                    if (c.image_path) {
                        setImagePreview(`http://localhost:3001${c.image_path}`);
                    }
                }
            } catch (err) {
                console.error('Ошибка инициализации формы:', err);
                alert('Ошибка загрузки данных: ' + (err.response?.data?.error || err.message));
            } finally {
                setLoading(false);
            }
        };

        init();
    }, [worldId, creatureId, isEdit]);

    const handleChange = (name, value) => {
        setFormData(prev => {
            const updated = { ...prev, [name]: value };
            if (name === 'cr') {
                updated.xp = calculateXP(value.replace(',', '.'));
            }
            return updated;
        });
    };

    const handleAbilityChange = (stat, value) => {
        setFormData(prev => ({
            ...prev,
            ability_scores: { ...prev.ability_scores, [stat]: parseInt(value) || 0 }
        }));
    };


    const handleSkillToggle = (skill) => {
        setFormData(prev => ({
            ...prev,
            skills: toggleSkill(prev.skills, skill)
        }));
    };

    const handleArrayBlur = (field, text) => {
        setFormData(prev => ({
            ...prev,
            [field]: parseTextArray(text)
        }));
    };

    const handleAddAction = () => {
        if (!newAction.name.trim()) return alert('Введите название действия.');

        setFormData(prev => ({
            ...prev,
            actions: addAction(prev.actions, newAction)
        }));

        setNewAction({
            name: '',
            type: 'Ближняя атака',
            description: ''
        });
    };

    const handleRemoveAction = (index) => {
        setFormData(prev => ({
            ...prev,
            actions: removeByIndex(prev.actions, index)
        }));
    };


    const handleImageChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const uploadData = new FormData();
        uploadData.append('file', file);
        try {
            const res = await api.post('/upload?type=creatures', uploadData, { headers: { 'Content-Type': 'multipart/form-data' } });
            setFormData(prev => ({ ...prev, image_path: res.data.path }));
            setImagePreview(URL.createObjectURL(file));
        } catch (err) {
            alert('Ошибка загрузки изображения: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleDelete = async () => {
        if (!confirm('Удалить это существо? Это действие нельзя отменить.')) return;
        try {
            await api.delete(`/creatures/${creatureId}`);
            navigate(`/worlds/${worldId}?tab=bestiary`);
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const error = validateStats(formData, 'creature');
        if (error) return alert(error);
        try {
            const stats = {
                size: formData.size,
                type: formData.type,
                hp: Number(formData.hp),
                current_hp: Number(formData.current_hp),
                ac: Number(formData.ac),
                cr: formData.cr,
                xp: Number(formData.xp),
                speed: formData.speed,
                alignment: formData.alignment,
                senses: formData.senses,
                languages: formData.languages,
                ability_scores: formData.ability_scores,
                skills: formData.skills,
                damage_resistances: formData.damage_resistances,
                damage_immunities: formData.damage_immunities,
                condition_immunities: formData.condition_immunities,
                actions: formData.actions,
            };

            const payload = {
                name: formData.name,
                type: formData.type,
                description: formData.description,
                stats,
                image_path: formData.image_path || null,
            };

            if (isEdit) {
                await api.put(`/creatures/${creatureId}`, payload);
            } else {
                await api.post(`/worlds/${worldId}/creatures`, payload);
            }
            navigate(`/worlds/${worldId}?tab=bestiary`);
        } catch (err) {
            alert('Ошибка сохранения: ' + (err.response?.data?.error || err.message));
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;

    if (worldData && worldData.game_system_id !== SUPPORTED_SYSTEM_ID) {
        return (
            <div className="panel" style={{ padding: '2rem', textAlign: 'center' }}>
                <h3>Создание существ доступно только для D&D 5e</h3>
                <p>Для других систем используйте встроенный бестиарий.</p>
                <button onClick={() => navigate(-1)}>Назад</button>
            </div>
        );
    }

    return (
        <div style={{ maxWidth: 700, margin: '0 auto', padding: '2rem 1rem' }}>
            <div className="panel">
                <h2 style={{ fontFamily: "'PT Serif', serif", color: 'var(--text-light)' }}>
                    {isEdit ? 'Редактировать существо' : 'Новое существо'}
                </h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                    {/* Основная информация */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem', color: 'var(--text-light)' }}>Основная информация</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                            <div>
                                <label style={labelStyle}>Имя *</label>
                                <input type="text" value={formData.name} onChange={(e) => handleChange('name', e.target.value)} required style={inputStyle} />
                            </div>
                            <div>
                                <label style={labelStyle}>Тип *</label>
                                <select value={formData.type} onChange={(e) => handleChange('type', e.target.value)} required style={inputStyle}>
                                    <option value="">— Выберите тип —</option>
                                    {CREATURE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                </select>
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                            <div>
                                <label style={labelStyle}>Размер *</label>
                                <select value={formData.size} onChange={(e) => handleChange('size', e.target.value)} required style={inputStyle}>
                                    <option value="">— Выберите размер —</option>
                                    {SIZES.map(s => <option key={s} value={s}>{s}</option>)}
                                </select>
                            </div>
                            <div>
                                <label style={labelStyle}>Мировоззрение</label>
                                <select value={formData.alignment} onChange={(e) => handleChange('alignment', e.target.value)} style={inputStyle}>
                                    <option value="">— Не выбрано —</option>
                                    {ALIGNMENTS.map(a => <option key={a} value={a}>{a}</option>)}
                                </select>
                            </div>
                            <div>
                                <label style={labelStyle}>Скорость</label>
                                <input type="text" value={formData.speed} onChange={(e) => handleChange('speed', e.target.value)} style={inputStyle} />
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '1rem', marginTop: '1rem' }}>
                            <div>
                                <label style={labelStyle}>Класс брони</label>
                                <input {...statInput} value={formData.ac} onChange={(e) => handleChange('ac', e.target.value)} style={inputStyle} />
                            </div>
                            <div>
                                <label style={labelStyle}>Максимальные ХП</label>
                                <input {...statInput} value={formData.hp} onChange={(e) => handleChange('hp', e.target.value)} style={inputStyle} />
                            </div>
                            <div>
                                <label style={labelStyle}>Текущие ХП</label>
                                <input {...statInput} value={formData.current_hp} onChange={(e) => handleChange('current_hp', e.target.value)} style={inputStyle} />
                            </div>
                            <div>
                                <label style={labelStyle}>Уровень опасности</label>
                                <input type="text" value={formData.cr} onChange={(e) => handleChange('cr', e.target.value)} placeholder="0, 1/4, 1, 5, 30" style={inputStyle} />
                            </div>
                            <div>
                                <label style={labelStyle}>Опыт</label>
                                <input {...statInput} value={formData.xp} onChange={(e) => handleChange('xp', e.target.value)} style={inputStyle} />
                            </div>
                        </div>
                    </div>

                    {/* Характеристики */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem', color: 'var(--text-light)' }}>Характеристики</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.5rem' }}>
                            {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(stat => (
                                <div key={stat}>
                                    <label style={{ fontSize: '0.75rem', opacity: 0.8, textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem', color: 'var(--text-light)' }}>
                                        {stat === 'str' ? 'СИЛ' : stat === 'dex' ? 'ЛОВ' : stat === 'con' ? 'ТЕЛ' : stat === 'int' ? 'ИНТ' : stat === 'wis' ? 'МУД' : 'ХАР'}
                                    </label>
                                    <input type="number" min="1" max="30" value={formData.ability_scores[stat]} onChange={(e) => handleAbilityChange(stat, e.target.value)} style={{ width: '100%', padding: '0.4rem', fontFamily: 'inherit' }} />
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Чувства и языки */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem', color: 'var(--text-light)' }}>Чувства и языки</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                            <div>
                                <label style={labelStyle}>Чувства</label>
                                <input type="text" value={formData.senses} onChange={(e) => handleChange('senses', e.target.value)} placeholder="Тёмное зрение 60 фт." style={inputStyle} />
                            </div>
                            <div>
                                <label style={labelStyle}>Языки</label>
                                <input type="text" value={formData.languages} onChange={(e) => handleChange('languages', e.target.value)} placeholder="Общий, Гоблинский" style={inputStyle} />
                            </div>
                        </div>
                    </div>

                    {/* Сопротивления и иммунитеты */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem', color: 'var(--text-light)' }}>Сопротивления и иммунитеты</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                            <div>
                                <label style={labelStyle}>Сопротивления урону</label>
                                <input
                                    type="text"
                                    value={resistText}
                                    onChange={(e) => setResistText(e.target.value)}
                                    onBlur={() => handleArrayBlur('damage_resistances', resistText)}
                                    placeholder="Холод, Огонь"
                                    style={inputStyle}
                                />
                            </div>
                            <div>
                                <label style={labelStyle}>Иммунитеты к урону</label>
                                <input
                                    type="text"
                                    value={dmgImmuneText}
                                    onChange={(e) => setDmgImmuneText(e.target.value)}
                                    onBlur={() => handleArrayBlur('damage_immunities', dmgImmuneText)}
                                    placeholder="Яд, Психический"
                                    style={inputStyle}
                                />
                            </div>
                            <div>
                                <label style={labelStyle}>Иммунитеты к состояниям</label>
                                <input
                                    type="text"
                                    value={condImmuneText}
                                    onChange={(e) => setCondImmuneText(e.target.value)}
                                    onBlur={() => handleArrayBlur('condition_immunities', condImmuneText)}
                                    placeholder="Очарование, Испуг"
                                    style={inputStyle}
                                />
                            </div>
                        </div>
                        <p style={{ fontSize: '0.8rem', opacity: 0.6, margin: '0.5rem 0 0 0', color: 'var(--text-light)' }}>
                            Разделяйте значения запятой. Сохраняется при потере фокуса.
                        </p>
                    </div>

                    {/* Навыки */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem', color: 'var(--text-light)' }}>Навыки</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                            {AVAILABLE_SKILLS.map(skill => (
                                <label key={skill} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.9rem', color: 'var(--text-light)' }}>
                                    <input type="checkbox" checked={formData.skills.includes(skill)} onChange={() => handleSkillToggle(skill)} />
                                    {skill}
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Действия */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem', color: 'var(--text-light)' }}>Действия</h3>
                        {formData.actions.length > 0 && (
                            <div style={{ marginBottom: '1rem' }}>
                                {formData.actions.map((action, i) => (
                                    <div key={i} style={{ padding: '0.75rem', marginBottom: '0.5rem', background: 'var(--panel-medium)', borderRadius: '6px', position: 'relative' }}>
                                        <button type="button" onClick={() => handleRemoveAction(i)} style={{ position: 'absolute', top: '0.5rem', right: '0.5rem', background: 'transparent', border: 'none', color: '#8b0000', cursor: 'pointer', fontSize: '1.2rem', padding: '0.25rem' }}>×</button>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                                            <strong style={{ fontFamily: "'PT Serif', serif", color: 'var(--text-light)' }}>{action.name}</strong>
                                            <span style={{ fontSize: '0.8rem', opacity: 0.7, fontStyle: 'italic', color: 'var(--text-light)' }}>{action.type}</span>
                                        </div>
                                        <p style={{ fontSize: '0.9rem', margin: '0.25rem 0 0 0', color: 'var(--text-light)' }}>{action.description}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div style={{ padding: '1rem', background: '#3a2a22', borderRadius: '6px', border: '1px dashed var(--border)' }}>
                            <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.95rem', color: 'var(--text-light)' }}>Добавить действие</h4>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                <input type="text" placeholder="Название (например: Когти)" value={newAction.name} onChange={(e) => setNewAction(prev => ({ ...prev, name: e.target.value }))} style={inputStyle} />
                                <select value={newAction.type} onChange={(e) => setNewAction(prev => ({ ...prev, type: e.target.value }))} style={inputStyle}>
                                    {ACTION_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                </select>
                                <textarea placeholder="Описание" value={newAction.description} onChange={(e) => setNewAction(prev => ({ ...prev, description: e.target.value }))} rows={2} style={{ ...inputStyle, resize: 'vertical' }} />
                                <button type="button" onClick={handleAddAction} style={{ padding: '0.5rem', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontFamily: 'inherit' }}>+ Добавить действие</button>
                            </div>
                        </div>
                    </div>

                    {/* Изображение */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem', color: 'var(--text-light)' }}>Изображение</h3>
                        <input type="file" accept="image/*" onChange={handleImageChange} style={{ marginBottom: '0.5rem', color: 'var(--text-light)' }} />
                        {imagePreview && (
                            <img src={imagePreview} alt="Превью" style={{ width: '150px', height: '150px', objectFit: 'cover', borderRadius: '8px', border: '2px solid var(--border)' }} />
                        )}
                    </div>

                    <div>
                        <label style={labelStyle}>Описание</label>
                        <textarea value={formData.description} onChange={(e) => handleChange('description', e.target.value)} rows={4} placeholder="Краткое описание существа" style={{ ...inputStyle, resize: 'vertical' }} />
                    </div>

                    {/* Кнопки */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
                        {isEdit && (
                            <button type="button" onClick={handleDelete} style={{ background: '#8b0000', color: 'var(--text-light)', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer', fontFamily: 'inherit' }}>
                                Удалить существо
                            </button>
                        )}
                        <div style={{ display: 'flex', gap: '0.5rem', marginLeft: isEdit ? 'auto' : 0 }}>
                            <button type="submit">{isEdit ? 'Сохранить изменения' : 'Создать'}</button>
                            <button type="button" onClick={() => navigate(`/worlds/${worldId}?tab=bestiary`)}>Отмена</button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
