import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';

export default function Campaigns() {
    const [campaigns, setCampaigns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [showJoinModal, setShowJoinModal] = useState(false);
    const [accessCode, setAccessCode] = useState('');
    const [joinMessage, setJoinMessage] = useState('');

    const fetchCampaigns = async () => {
        try {
            setError('');
            // Игрокский эндпоинт: только approved-участие, с флагом сессии
            const { data } = await api.get('/player/campaigns');
            setCampaigns(data);
        } catch (err) {
            setError(err.response?.data?.error || 'Ошибка загрузки');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCampaigns();
        // Раз в 10 сек обновляем, чтобы игрок видел, когда мастер запустил сессию
        const interval = setInterval(fetchCampaigns, 10000);
        return () => clearInterval(interval);
    }, []);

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
            fetchCampaigns();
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
                    <button onClick={() => setShowJoinModal(true)}>Подключиться по коду</button>
                </div>

                {campaigns.length === 0 ? (
                    <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                        У вас пока нет кампаний. Попросите мастера предоставить код доступа.
                    </div>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                        {campaigns.map(campaign => (
                            <div key={campaign.id} className="panel">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                                    <h3 style={{ margin: 0 }}>{campaign.name}</h3>
                                    <span style={{
                                        fontSize: '0.75rem',
                                        padding: '0.2rem 0.5rem',
                                        borderRadius: '4px',
                                        whiteSpace: 'nowrap',
                                        background: campaign.is_session_active ? 'rgba(74, 124, 89, 0.3)' : 'rgba(139, 0, 0, 0.3)',
                                        color: campaign.is_session_active ? '#90ee90' : '#ff8a80',
                                        border: '1px solid ' + (campaign.is_session_active ? '#4a7c59' : '#8b0000')
                                    }}>
                                        {campaign.is_session_active ? 'Сессия идёт' : 'Не запущена'}
                                    </span>
                                </div>
                                <p style={{ fontSize: '0.9rem', opacity: 0.8, margin: '0.5rem 0' }}>
                                    Мир: {campaign.world_name}
                                </p>
                                <p style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>
                                    {campaign.description || 'Нет описания'}
                                </p>
                                <Link to={`/worlds/${campaign.world_id}/campaigns/${campaign.id}/player`}>
                                    <button>Войти в сессию</button>
                                </Link>
                            </div>
                        ))}
                    </div>
                )}

                {showJoinModal && (
                    <div style={{
                        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                        background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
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
                                    <div style={{ color: joinMessage.includes('Ошибка') || joinMessage.includes('Неверный') ? '#ff8a80' : '#90ee90', fontSize: '0.9rem' }}>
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