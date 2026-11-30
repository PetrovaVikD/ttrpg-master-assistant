import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';

export default function CampaignForm() {
    const { worldId } = useParams();
    const navigate = useNavigate();

    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [error, setError] = useState('');
    const [worldName, setWorldName] = useState('');

    useEffect(() => {
        if (worldId) {
            api.get(`/worlds/${worldId}`)
                .then(res => setWorldName(res.data.name))
                .catch(() => { });
        }
    }, [worldId]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        const payload = {
            name,
            description: description || null,
            world_id: parseInt(worldId),
        };

        try {
            await api.post('/campaigns', payload);
            navigate(`/worlds/${worldId}`);
        } catch (err) {
            setError(err.response?.data?.error || err.message || 'Ошибка сохранения');
        }
    };

    return (
        <>
            <Header />
            <div style={{ maxWidth: 600, margin: '2rem auto', padding: '0 1rem' }}>
                <div className="panel">
                    <h2>Новая кампания в мире "{worldName}"</h2>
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