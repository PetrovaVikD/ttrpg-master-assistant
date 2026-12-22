import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import api from '../services/api.js';

const AVAILABLE_SKILLS = [
    'Акробатика', 'Анализ', 'Атлетика', 'Восприятие', 'Выживание',
    'Выступление', 'Запугивание', 'История', 'Ловкость рук', 'Магия', 'Медицина',
    'Обман', 'Природа', 'Проницательность', 'Религия', 'Скрытность',
    'Убеждение', 'Уход за животными'
];

const CLASSES = ['Воин', 'Волшебник', 'Плут', 'Следопыт', 'Жрец', 'Варвар', 'Бард', 'Друид', 'Монах', 'Паладин', 'Колдун', 'Чародей'];

export default function CharacterForm({ playerMode = false }) {
    const { worldId, campaignId, characterId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const isEdit = !!characterId;

    const effectiveCampaignId = campaignId || location.state?.fromCampaign;

    const initialType = searchParams.get('type') || (campaignId ? 'pc' : 'mpc');

    const [charType, setCharType] = useState(initialType);

    const [formData, setFormData] = useState({
        name: '', race: '', class: '', level: 1,
        user_id: '', linked_npc_id: '',
        stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, hp: 10, ac: 10 },
        skills: [], actions: [],
        image_path: null,
    });

    const [participants, setParticipants] = useState([]);
    const [npcs, setNpcs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [imagePreview, setImagePreview] = useState(null);
    const [newAction, setNewAction] = useState({ name: '', type: 'Ближняя атака', description: '' });

    useEffect(() => {
        const init = async () => {
            try {
                // Участники — нужны только для ПС в кампании
                if (
                    !playerMode &&
                    effectiveCampaignId &&
                    (isEdit ? true : initialType === 'pc')
                ) {
                    const res = await api.get(`/campaigns/${effectiveCampaignId}/participants`);
                    setParticipants(res.data || []);
                }

                // НПС — нужны только для МПС
                if (worldId && (isEdit ? true : initialType === 'mpc')) {
                    const npcRes = await api.get(`/worlds/${worldId}/npcs`).catch(() => ({ data: [] }));
                    setNpcs(npcRes.data || []);
                }

                if (isEdit && characterId) {
                    const charRes = playerMode
                        ? await api.get(
                            `/player/campaigns/${campaignId}/characters/${characterId}`
                        )
                        : await api.get(`/characters/${characterId}`);
                    const char = charRes.data;

                    setCharType(char.type || 'pc'); // тип фиксируется из БД и не меняется

                    // Гарантируем, что текущий игрок есть в списке, иначе селект сбросится на заглушку
                    let loadedParticipants = [];
                    if (char.type === 'pc' && campaignId) {
                        const pRes = await api.get(`/campaigns/${campaignId}/participants`);
                        loadedParticipants = pRes.data || [];
                        if (char.user_id && !loadedParticipants.find(p => p.user_id === char.user_id)) {
                            loadedParticipants.push({ user_id: char.user_id, email: char.player_email || `Игрок #${char.user_id}` });
                        }
                        setParticipants(loadedParticipants);
                    }

                    setFormData({
                        name: char.name,
                        race: char.race || '',
                        class: char.class || '',
                        level: char.level || 1,
                        user_id: char.user_id || '',
                        linked_npc_id: char.linked_npc_id || '',
                        stats: char.stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, hp: 10, ac: 10 },
                        skills: char.stats?.skills || [],
                        actions: char.stats?.actions || [],
                        image_path: char.image_path,
                    });
                    if (char.image_path) setImagePreview(`http://localhost:3001${char.image_path}`);
                }
            } catch (err) {
                alert('Ошибка загрузки: ' + (err.response?.data?.error || err.message));
            } finally {
                setLoading(false);
            }
        };
        init();
    }, [worldId, effectiveCampaignId, characterId, isEdit, initialType]);

    const handleChange = (name, value) => setFormData(prev => ({ ...prev, [name]: value }));
    const handleStatChange = (stat, value) => setFormData(prev => ({ ...prev, stats: { ...prev.stats, [stat]: parseInt(value) || 0 } }));
    const handleSkillToggle = (skill) => setFormData(prev => ({
        ...prev, skills: prev.skills.includes(skill) ? prev.skills.filter(s => s !== skill) : [...prev.skills, skill]
    }));

    const handleAddAction = () => {
        if (!newAction.name.trim()) return;
        setFormData(prev => ({ ...prev, actions: [...prev.actions, { ...newAction }] }));
        setNewAction({ name: '', type: 'Ближняя атака', description: '' });
    };
    const handleRemoveAction = (index) => setFormData(prev => ({ ...prev, actions: prev.actions.filter((_, i) => i !== index) }));

    const handleImageChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const uploadData = new FormData();
        uploadData.append('file', file);
        try {
            const res = await api.post('/upload?type=characters', uploadData);
            setFormData(prev => ({ ...prev, image_path: res.data.path }));
            setImagePreview(`http://localhost:3001${res.data.path}`);
        } catch (err) {
            alert('Ошибка загрузки изображения: ' + (err.response?.data?.error || err.message));
        }
    };

    const goBackToCharacters = () => {
        if (playerMode) {
            navigate(-1);
            return;
        }
        if (playerMode && campaignId) {
            navigate(`/worlds/${worldId}/campaigns/${campaignId}/player`);
            return;
        }
        if (effectiveCampaignId && worldId) {
            navigate(`/worlds/${worldId}/campaigns/${effectiveCampaignId}?tab=characters`);
        } else if (worldId) {
            navigate(`/worlds/${worldId}?tab=characters`);
        } else {
            navigate('/dashboard');
        }
    };

    const handleDelete = async () => {
        if (!confirm('Вы уверены, что хотите удалить этого персонажа? Это действие нельзя отменить.')) return;
        try {
            await api.delete(`/characters/${characterId}`);
            goBackToCharacters();
        } catch (err) {
            alert('Ошибка удаления: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (loading) return;

        // Валидация зависит от типа
        if (!playerMode && charType === 'pc' && !formData.user_id) {
            alert('Пожалуйста, выберите игрока для назначения персонажа.');
            return;
        }

        try {
            const payload = {
                type: charType,
                name: formData.name,
                race: formData.race,
                class: formData.class,
                level: formData.level,
                linked_npc_id: charType === 'mpc' && formData.linked_npc_id ? parseInt(formData.linked_npc_id, 10) : null,
                image_path: formData.image_path || null,
                stats: { ...formData.stats, skills: formData.skills, actions: formData.actions }
            };

            let createdCharId = characterId;

            if (playerMode) {
                await api.put(
                    `/player/campaigns/${campaignId}/characters/${characterId}`,
                    payload
                );
            } else if (isEdit) {
                await api.put(`/characters/${characterId}`, payload);
            } else {
                const createRes = await api.post(`/worlds/${worldId}/characters`, payload);
                createdCharId = createRes.data.id;
            }

            if (!playerMode && charType === 'pc' && formData.user_id) {
                await api.post(
                    `/campaigns/${effectiveCampaignId}/assign-character`,
                    {
                        character_id: savedCharacter.id,
                        user_id: formData.user_id
                    }
                );
            }

            goBackToCharacters();
        } catch (err) {
            alert('Ошибка сохранения: ' + (err.response?.data?.error || err.message));
        }
    };

    if (loading) return <div style={{ padding: '2rem', color: 'var(--text-light)' }}>Загрузка...</div>;

    const title = isEdit
        ? (charType === 'pc' ? 'Редактировать ПС' : 'Редактировать МПС')
        : (charType === 'pc' ? 'Новый персонаж игрока' : 'Новый персонаж мастера');

    return (
        <div style={{ maxWidth: 700, margin: '0 auto', padding: '2rem 1rem' }}>
            <div className="panel">
                <h2 style={{ fontFamily: "'PT Serif', serif", color: 'var(--text-light)' }}>{title}</h2>

                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                    {/* Основная информация */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem', color: 'var(--text-light)' }}>Основная информация</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Имя *</label>
                                <input type="text" value={formData.name} onChange={(e) => handleChange('name', e.target.value)} required style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                            </div>

                            {/* Поле Игрок — ТОЛЬКО для ПС */}
                            {charType === 'pc' && !playerMode && (
                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Игрок *</label>
                                    <select
                                        value={formData.user_id}
                                        onChange={(e) => handleChange('user_id', e.target.value)}
                                        required={!isEdit}
                                        disabled={isEdit}
                                        style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', opacity: isEdit ? 0.6 : 1 }}
                                    >
                                        <option value="">— Выберите игрока —</option>
                                        {participants.map(p => (
                                            <option key={p.user_id} value={p.user_id}>{p.email}</option>
                                        ))}
                                    </select>
                                    <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: '0.25rem 0 0 0', color: 'var(--text-light)' }}>
                                        {isEdit ? 'Игрок назначен при создании и не может быть изменён' : 'Персонаж будет назначен на эту кампанию'}
                                    </p>
                                </div>
                            )}

                            {/* Поле Связанный НПС — ТОЛЬКО для МПС */}
                            {charType === 'mpc' && (
                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Связанный НПС</label>
                                    <select
                                        value={formData.linked_npc_id}
                                        onChange={(e) => handleChange('linked_npc_id', e.target.value)}
                                        style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                    >
                                        <option value="">— Без связи —</option>
                                        {npcs.map(n => (
                                            <option key={n.id} value={n.id}>{n.name}</option>
                                        ))}
                                    </select>
                                    <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: '0.25rem 0 0 0', color: 'var(--text-light)' }}>
                                        Статы НПС подтянутся автоматически, если они ещё не заполнены
                                    </p>
                                </div>
                            )}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Раса</label>
                                <input type="text" value={formData.race} onChange={(e) => handleChange('race', e.target.value)} placeholder="Эльф, Дварф..." style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Класс</label>
                                <select value={formData.class} onChange={(e) => handleChange('class', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}>
                                    <option value="">— Выберите класс —</option>
                                    {CLASSES.map(c => <option key={c} value={c}>{c}</option>)}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>Уровень</label>
                                <input type="number" min="1" max="20" value={formData.level} onChange={(e) => handleChange('level', parseInt(e.target.value) || 1)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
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
                                        {stat === 'str' ? 'СИЛ' : stat === 'dex' ? 'ЛОВ' : stat === 'con' ? 'ТЕЛ' : stat === 'int' ? 'ИНТ' : stat === 'wis' ? 'МДР' : 'ХАР'}
                                    </label>
                                    <input type="number" min="1" max="30" value={formData.stats[stat]} onChange={(e) => handleStatChange(stat, e.target.value)} style={{ width: '100%', padding: '0.4rem', fontFamily: 'inherit' }} />
                                </div>
                            ))}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>HP</label>
                                <input type="number" value={formData.stats.hp} onChange={(e) => handleStatChange('hp', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold', color: 'var(--text-light)' }}>AC</label>
                                <input type="number" value={formData.stats.ac} onChange={(e) => handleStatChange('ac', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                            </div>
                        </div>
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
                                <input type="text" placeholder="Название" value={newAction.name} onChange={(e) => setNewAction(prev => ({ ...prev, name: e.target.value }))} style={{ padding: '0.5rem', fontFamily: 'inherit' }} />
                                <select value={newAction.type} onChange={(e) => setNewAction(prev => ({ ...prev, type: e.target.value }))} style={{ padding: '0.5rem', fontFamily: 'inherit' }}>
                                    <option value="Ближняя атака">Ближняя атака</option>
                                    <option value="Дальняя атака">Дальняя атака</option>
                                    <option value="Заклинание">Заклинание</option>
                                    <option value="Особое">Особое</option>
                                </select>
                                <textarea placeholder="Описание" value={newAction.description} onChange={(e) => setNewAction(prev => ({ ...prev, description: e.target.value }))} rows={2} style={{ padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }} />
                                <button type="button" onClick={handleAddAction} style={{ padding: '0.5rem', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontFamily: 'inherit' }}>+ Добавить</button>
                            </div>
                        </div>
                    </div>

                    {/* Изображение */}
                    <div>
                        <h3 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem', color: 'var(--text-light)' }}>Изображение</h3>
                        <input type="file" accept="image/*" onChange={handleImageChange} style={{ width: 'auto', marginBottom: '0.5rem', color: 'var(--text-light)' }} />
                        {imagePreview && <img src={imagePreview} alt="Превью" style={{ width: '120px', height: '120px', objectFit: 'cover', borderRadius: '8px', border: '2px solid var(--border)' }} />}
                    </div>

                    {/* Кнопки */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
                        {isEdit && !playerMode && (
                            <button type="button" onClick={handleDelete} style={{ background: '#8b0000', color: 'var(--text-light)', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer', fontFamily: 'inherit' }}>
                                Удалить персонажа
                            </button>
                        )}
                        <div style={{ display: 'flex', gap: '0.5rem', marginLeft: isEdit ? 'auto' : 0 }}>
                            <button type="submit">{isEdit ? 'Сохранить изменения' : 'Создать'}</button>
                            <button type="button" onClick={goBackToCharacters}>Отмена</button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}