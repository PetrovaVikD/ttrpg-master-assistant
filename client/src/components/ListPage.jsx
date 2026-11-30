import { useNavigate } from 'react-router-dom';

export default function ListPage({
    title,
    items = [],
    createPath,
    createLabel = '+ Создать',
    emptyText = 'Пока ничего нет',
    onEdit,
    onDelete,
    renderCard
}) {
    const navigate = useNavigate();

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <h2 style={{ fontFamily: "'PT Serif', serif", margin: 0 }}>{title}</h2>
                {createPath && (
                    <button onClick={() => navigate(createPath)}>{createLabel}</button>
                )}
            </div>

            {items.length === 0 ? (
                <div className="panel" style={{ textAlign: 'center', padding: '2rem' }}>
                    {emptyText}
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                    {items.map(item => (
                        <div key={item.id} className="panel">
                            {renderCard ? renderCard(item) : (
                                <>
                                    <h3>{item.name}</h3>
                                    <p style={{ fontSize: '0.9rem', opacity: 0.8 }}>
                                        {item.description || 'Нет описания'}
                                    </p>
                                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                                        {onEdit && <button onClick={() => onEdit(item)}>Редактировать</button>}
                                        {onDelete && (
                                            <button onClick={() => onDelete(item)} style={{ background: '#8b0000' }}>
                                                Удалить
                                            </button>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}