import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';

export default function WorldForm() {
    const { id } = useParams();
    const isEdit = Boolean(id);
    const navigate = useNavigate();

    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [gameSystemId, setGameSystemId] = useState('');
    const [gameSystems, setGameSystems] = useState([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(isEdit);

    useEffect(() => {
        api.get('/game-systems')
            .then(res => setGameSystems(res.data))
            .catch(() => { });

        if (isEdit) {
            api.get(`/worlds/${id}`)
                .then(res => {
                    setName(res.data.name);
                    setDescription(res.data.description || '');
                    setGameSystemId(res.data.game_system_id || '');
                })
                .catch(() => {
                    alert('Мир не найден');
                    navigate('/dashboard');
                })
                .finally(() => setLoading(false));
        } else {
            setLoading(false);
        }
    }, [id, navigate]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        const payload = {
            name,
            description: description || null,
            game_system_id: gameSystemId ? parseInt(gameSystemId) : null,
        };

        try {
            if (isEdit) {
                await api.put(`/worlds/${id}`, payload);
            } else {
                await api.post('/worlds', payload);
            }
            navigate('/dashboard');
        } catch (err) {
            setError(err.response?.data?.error || 'Ошибка сохранения');
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;

    return (
        <>
            <Header />
            <div style={{ maxWidth: 600, margin: '2rem auto', padding: '0 1rem' }}>
                <div className="panel">
                    <h2>{isEdit ? 'Редактировать мир' : 'Новый мир'}</h2>
                    <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem' }}>Название *</label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                required
                                style={{ width: '100%' }}
                            />
                        </div>

                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem' }}>Описание</label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                rows={4}
                                style={{ width: '100%', resize: 'vertical' }}
                            />
                        </div>

                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem' }}>Ролевая система</label>
                            <select
                                value={gameSystemId}
                                onChange={(e) => setGameSystemId(e.target.value)}
                                style={{ width: '100%', padding: '0.5rem' }}
                            >
                                <option value="">— Не выбрана —</option>
                                {gameSystems.map(gs => (
                                    <option key={gs.id} value={gs.id}>{gs.name}</option>
                                ))}
                            </select>
                        </div>

                        {error && <div style={{ color: '#ff8a80' }}>{error}</div>}

                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button type="submit">Сохранить</button>
                            <button type="button" onClick={() => navigate(-1)}>Отмена</button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}