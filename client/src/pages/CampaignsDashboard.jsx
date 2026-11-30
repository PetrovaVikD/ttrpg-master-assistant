import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';

export default function CampaignsDashboard() {
    const [user, setUser] = useState(null);
    const [campaigns, setCampaigns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [showJoinModal, setShowJoinModal] = useState(false);
    const [accessCode, setAccessCode] = useState('');
    const [joinMessage, setJoinMessage] = useState('');
    const navigate = useNavigate();

    useEffect(() => {
        const fetchData = async () => {
            try {
                setError('');
                const [userRes, campaignsRes] = await Promise.all([
                    api.get('/auth/me'),
                    api.get('/campaigns'),
                ]);
                setUser(userRes.data);
                setCampaigns(campaignsRes.data);
            } catch (err) {
                setError(err.response?.data?.error || 'Ошибка загрузки');
                if (err.response?.status === 401) navigate('/login');
            } finally {
                setLoading(false);
            }
        };

        fetchData();

        // Автообновление каждые 10 секунд для игроков
        if (user?.role === 'player') {
            const interval = setInterval(fetchData, 10000);
            return () => clearInterval(interval);
        }
    }, [navigate, user?.role]);

    const handleJoin = async (e) => {
        e.preventDefault();
        setJoinMessage('');

        if (!/^\d{6}$/.test(accessCode)) {
            setJoinMessage('Код должен содержать 6 цифр');
            return;
        }

        try {
            const { data } = await api.post('/campaigns/join', { access_code: accessCode });
            setJoinMessage(data.message);
            setAccessCode('');
            // Перезагружаем список кампаний
            const campaignsRes = await api.get('/campaigns');
            setCampaigns(campaignsRes.data);
        } catch (err) {
            setJoinMessage(err.response?.data?.error || 'Ошибка подключения');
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
                        <button onClick={() => window.location.reload()} style={{ marginTop: '1rem' }}>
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
                        <button onClick={() => {
                            api.get('/campaigns')
                                .then(res => setCampaigns(res.data))
                                .catch(() => { });
                        }}>
                            Обновить
                        </button>
                        <button onClick={() => setShowJoinModal(true)}>Подключиться по коду</button>
                    </div>
                </div>

                {campaigns.length === 0 ? (
                    <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                        У вас пока нет кампаний. Попросите мастера предоставить код доступа.
                    </div>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                        {campaigns.map(campaign => (
                            <div
                                key={campaign.id}
                                className="panel"
                                onClick={() => navigate(`/worlds/${campaign.world_id}/campaigns/${campaign.id}`)}
                                style={{ cursor: 'pointer', transition: 'transform 0.2s' }}
                                onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
                                onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
                            >
                                <h3>{campaign.name}</h3>
                                <p style={{ margin: '0.5rem 0', fontSize: '0.9rem', opacity: 0.8 }}>
                                    Мир: {campaign.world_name}
                                </p>
                                <p style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>
                                    {campaign.description || 'Нет описания'}
                                </p>
                            </div>
                        ))}
                    </div>
                )}

                {showJoinModal && (
                    <div style={{
                        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                        background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        zIndex: 1000
                    }}>
                        <div className="panel" style={{ maxWidth: 400, width: '90%' }}>
                            <h2>Подключиться к кампании</h2>
                            <p style={{ fontSize: '0.9rem', opacity: 0.8, marginTop: '0.5rem' }}>
                                Введите 6-значный код, который вам дал мастер.
                            </p>
                            <form onSubmit={handleJoin} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                <input
                                    type="text"
                                    placeholder="Код доступа (6 цифр)"
                                    value={accessCode}
                                    onChange={(e) => {
                                        const cleaned = e.target.value.replace(/[^0-9]/g, '');
                                        setAccessCode(cleaned.slice(0, 6));
                                    }}
                                    maxLength={6}
                                    required
                                    style={{ width: '100%', padding: '0.5rem', fontSize: '1.2rem', textAlign: 'center', letterSpacing: '0.3rem' }}
                                />
                                {joinMessage && (
                                    <div style={{
                                        color: joinMessage.includes('Ошибка') || joinMessage.includes('Неверный') ? '#ff8a80' : '#90ee90',
                                        fontSize: '0.9rem'
                                    }}>
                                        {joinMessage}
                                    </div>
                                )}
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <button type="submit">Подключиться</button>
                                    <button type="button" onClick={() => { setShowJoinModal(false); setJoinMessage(''); setAccessCode(''); }}>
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