import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../services/api.js';
import Header from '../components/Header.jsx';
import CampaignCharactersList from './CampaignCharactersList.jsx';
import MasterNotesList from './MasterNotesList.jsx';
import MapWorkspace from './MapWorkspace.jsx';

const CAMPAIGN_TABS = [
    { id: 'info', label: 'Информация' },
    { id: 'participants', label: 'Участники' },
    { id: 'characters', label: 'Персонажи' },
    { id: 'master_notes', label: 'Заметки мастера' },
    { id: 'maps', label: 'Карта' },
];

export default function CampaignWorkspace() {
    const { worldId, campaignId } = useParams();
    const navigate = useNavigate();
    const [campaign, setCampaign] = useState(null);
    const [participants, setParticipants] = useState([]);
    const [activeTab, setActiveTab] = useState('info');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [campaignRes, participantsRes] = await Promise.all([
                    api.get(`/campaigns/${campaignId}`),
                    api.get(`/campaigns/${campaignId}/participants`).catch(() => ({ data: [] })),
                ]);
                setCampaign(campaignRes.data);
                setParticipants(participantsRes.data);
            } catch (err) {
                console.error('Ошибка загрузки кампании:', err);
                setError('Кампания не найдена');
                setTimeout(() => navigate(`/worlds/${worldId}`), 2000);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [campaignId, worldId, navigate]);

    const handleParticipantAction = async (userId, status) => {
        try {
            await api.put(`/campaigns/${campaignId}/participants/${userId}`, { status });
            setParticipants(participants.map(p =>
                p.user_id === userId ? { ...p, status } : p
            ));
        } catch (err) {
            alert('Ошибка: ' + (err.response?.data?.error || err.message));
        }
    };

    const copyAccessCode = () => {
        if (campaign?.access_code) {
            navigator.clipboard.writeText(campaign.access_code);
            alert('Код скопирован: ' + campaign.access_code);
        }
    };

    if (loading) return <div style={{ padding: '2rem' }}>Загрузка...</div>;
    if (error) return <div style={{ padding: '2rem' }}>{error}</div>;
    if (!campaign) return <div style={{ padding: '2rem' }}>Кампания не найдена</div>;

    // Получаем текущего пользователя из API (надёжнее, чем localStorage)
    const userId = campaign.world_owner_id; // Это ID владельца мира
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
    const isMaster = currentUser.id === userId;

    return (
        <>
            <Header />
            <nav style={{
                background: 'var(--panel-dark)',
                padding: '0.5rem 2rem',
                display: 'flex',
                gap: '0.5rem',
                borderBottom: '2px solid var(--border)',
                flexWrap: 'wrap'
            }}>
                <Link to={`/worlds/${worldId}`} style={{ color: 'var(--text-light)', textDecoration: 'none', marginRight: '1rem', display: 'flex', alignItems: 'center' }}>
                    ← Назад к миру
                </Link>
                {CAMPAIGN_TABS.map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        style={{
                            background: activeTab === tab.id ? 'var(--accent)' : 'transparent',
                            color: 'var(--text-light)',
                            border: 'none',
                            padding: '0.5rem 1rem',
                            cursor: 'pointer',
                            fontFamily: 'inherit'
                        }}
                    >
                        {tab.label}
                    </button>
                ))}
            </nav>

            <div style={{ padding: activeTab === 'maps' ? 0 : '2rem' }}>
                <h2 style={{ marginBottom: '1rem' }}>{campaign.name}</h2>

                {activeTab === 'info' && (
                    <div className="panel" style={{ maxWidth: 600 }}>
                        <p><strong>Мир:</strong> {campaign.world_name}</p>
                        <p style={{ marginTop: '1rem' }}><strong>Описание:</strong></p>
                        <p>{campaign.description || 'Нет описания'}</p>

                        {isMaster && campaign.access_code && (
                            <div style={{ marginTop: '2rem', padding: '1rem', background: 'var(--panel-medium)', borderRadius: '4px' }}>
                                <p><strong>Код доступа для игроков:</strong></p>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                                    <code style={{ fontSize: '1.5rem', letterSpacing: '0.2rem', background: 'var(--bg-light)', padding: '0.5rem 1rem', borderRadius: '4px', color: 'var(--text-dark)' }}>
                                        {campaign.access_code}
                                    </code>
                                    <button onClick={copyAccessCode}>Скопировать</button>
                                </div>
                                <p style={{ fontSize: '0.85rem', marginTop: '0.5rem', opacity: 0.8 }}>
                                    Передайте этот код игрокам, чтобы они могли подключиться к кампании.
                                </p>
                            </div>
                        )}

                        {isMaster && (
                            <div style={{ marginTop: '1.5rem', padding: '1.5rem', background: 'rgba(139, 90, 43, 0.15)', borderRadius: '8px', border: '1px solid var(--accent)', textAlign: 'center' }}>
                                <p style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0', fontSize: '1.1rem', color: '#d4c5b0' }}>
                                    Начать игровую сессию
                                </p>
                                <button
                                    onClick={() => { setActiveTab('maps'); }}
                                    style={{
                                        padding: '0.75rem 2rem',
                                        background: 'var(--accent)',
                                        color: 'white',
                                        border: 'none',
                                        borderRadius: '8px',
                                        fontSize: '1rem',
                                        fontFamily: "'PT Serif', serif",
                                        fontWeight: 'bold',
                                        cursor: 'pointer',
                                        letterSpacing: '0.05em',
                                        textTransform: 'uppercase',
                                        transition: 'all 0.2s'
                                    }}
                                    onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.03)'}
                                    onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                                >
                                    ▶ Запустить сессию
                                </button>
                                <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: '0.75rem 0 0 0', color: '#b8a89a' }}>
                                    Откроется карта кампании с инструментами мастера, трекером инициативы и бросками кубиков
                                </p>
                            </div>
                        )}

                        {/* Отладочная информация (можно убрать потом) */}
                        {isMaster && !campaign.access_code && (
                            <div style={{ marginTop: '1rem', padding: '1rem', background: '#8b0000', borderRadius: '4px', color: 'white' }}>
                                <p>Код доступа не найден в данных кампании</p>
                                <p style={{ fontSize: '0.85rem', marginTop: '0.5rem' }}>
                                    ID кампании: {campaign.id}, world_owner_id: {campaign.world_owner_id}, ваш ID: {currentUser.id}
                                </p>
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'participants' && (
                    <div>
                        {isMaster ? (
                            participants.length === 0 ? (
                                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                                    Пока нет заявок от игроков.
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    {participants.map(p => (
                                        <div key={p.user_id} className="panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                                            <div>
                                                <strong>{p.email}</strong>
                                                <span style={{ marginLeft: '1rem', fontSize: '0.85rem', opacity: 0.8 }}>
                                                    ({p.role === 'master' ? 'Мастер' : 'Игрок'})
                                                </span>
                                            </div>
                                            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                                <span style={{
                                                    fontSize: '0.85rem',
                                                    color: p.status === 'approved' ? '#90ee90' : p.status === 'rejected' ? '#ff8a80' : '#ffd700'
                                                }}>
                                                    {p.status === 'approved' ? 'Одобрен' : p.status === 'rejected' ? 'Отклонён' : 'Ожидает'}
                                                </span>
                                                {p.status === 'pending' && (
                                                    <>
                                                        <button onClick={() => handleParticipantAction(p.user_id, 'approved')} style={{ background: '#2e7d32' }}>
                                                            Одобрить
                                                        </button>
                                                        <button onClick={() => handleParticipantAction(p.user_id, 'rejected')} style={{ background: '#8b0000' }}>
                                                            Отклонить
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )
                        ) : (
                            <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                                Только мастер может видеть список участников.
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'master_notes' && <MasterNotesList campaignId={campaignId} isMaster={isMaster} />}
                {activeTab === 'characters' && <CampaignCharactersList campaignId={campaignId} worldId={worldId} isMaster={isMaster} />}
                {activeTab === 'maps' && <MapWorkspace campaignId={campaignId} isMaster={isMaster} />}
            </div>
        </>
    );
}