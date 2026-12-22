export default function PlayerLobby({ campaignName }) {
    return (
        <div style={{ padding: '2rem', maxWidth: 600, margin: '0 auto' }}>
            <div className="panel" style={{ textAlign: 'center', padding: '3rem 2rem' }}>
                <h2 style={{ fontFamily: "'PT Serif', serif", margin: '0 0 1rem 0' }}>Зал ожидания</h2>
                <p style={{ fontSize: '1.1rem', color: '#d4c5b0', marginBottom: '1.5rem' }}>
                    Вы подключены к кампании «{campaignName}».
                </p>
                <p style={{ fontSize: '0.95rem', opacity: 0.8, marginBottom: '2rem', lineHeight: '1.5' }}>
                    Мастер ещё не запустил игровую сессию. Как только он начнёт сессию,
                    вы автоматически попадёте на интерактивную карту.
                </p>
                <div style={{ fontSize: '0.85rem', opacity: 0.7, fontStyle: 'italic' }}>
                    Ожидание запуска сессии мастером…
                </div>
            </div>
        </div>
    );
}