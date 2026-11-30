import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';

export default function Campaigns() {
    const [campaigns, setCampaigns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [showJoinModal, setShowJoinModal] = useState(false);
    const [accessCode, setAccessCode] = useState('');
    const navigate = useNavigate();

    useEffect(() => {
        fetchCampaigns();
    }, []);

    const fetchCampaigns = async () => {
        try {
            setError('');
            const { data } = await api.get('/campaigns');
            setCampaigns(data);
        } catch (err) {
            setError(err.response?.data?.error || 'Ошибка загрузки');
        } finally {
            setLoading(false);
        }
    };

    const handleJoin = async (e) => {
        e.preventDefault();
        try {
            const { data } = await api.post('/campaigns/join', { access_code: accessCode });
            alert(data.message);
            setShowJoinModal(false);
            setAccessCode('');
        } catch (err) {
            alert(err.response?.data?.error || 'Ошибка подключения');
        }
    };

    const handleDelete = async (id, name) => {
        if (!confirm(`Удалить кампанию "${name}"?`)) return;
        try {
            await api.delete(`/campaigns/${id}`);
            setCampaigns(campaigns.filter(c => c.id !== id));
        } catch (err) {
            alert('Ошибка удаления: ' + (err.response?.data?.error || err.message));
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;

    if (error) {
        return (
            <>
                <Header />
                <div style={{ padding: '2rem' }}>
                    <div className="panel">
                        <h2>Ошибка загрузки</h2>
                        <p>{error}</p>
                        <button onClick={fetchCampaigns} style={{ marginTop: '1rem' }}>
                            Попробовать снова
                        </button>
                    </div>
                </div>
            </>
        );
    }

    return (
        <>
            <Header />
            <div style={{ padding: '2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                    <h1>Мои кампании</h1>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button onClick={() => setShowJoinModal(true)}>
                            Подключиться по коду
                        </button>
                        <Link to="/campaigns/new">
                            <button>+ Создать кампанию</button>
                        </Link>
                    </div>
                </div>

                {campaigns.length === 0 ? (
                    <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                        У вас пока нет кампаний.
                    </div>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                        {campaigns.map(campaign => (
                            <div key={campaign.id} className="panel">
                                <h3>{campaign.name}</h3>
                                <p style={{ fontSize: '0.9rem', opacity: 0.8 }}>Мир: {campaign.world_name}</p>
                                <p style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>
                                    {campaign.description || 'Нет описания'}
                                </p>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <Link to={`/campaigns/${campaign.id}`}>
                                        <button>Открыть</button>
                                    </Link>
                                    <button
                                        onClick={() => handleDelete(campaign.id, campaign.name)}
                                        style={{ background: '#8b0000' }}
                                    >
                                        Удалить
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {showJoinModal && (
                    <div style={{
                        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                        background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        <div className="panel" style={{ maxWidth: 400, width: '90%' }}>
                            <h2>Подключиться к кампании</h2>
                            <form onSubmit={handleJoin} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                <input
                                    type="text"
                                    placeholder="Код доступа (6 цифр)"
                                    value={accessCode}
                                    onChange={(e) => setAccessCode(e.target.value)}
                                    maxLength={6}
                                    required
                                    style={{ width: '100%', padding: '0.5rem' }}
                                />
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <button type="submit">Подключиться</button>
                                    <button type="button" onClick={() => setShowJoinModal(false)}>
                                        Отмена
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}