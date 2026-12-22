
const SOURCE_TYPES = [
    { id: 'character', label: 'Персонажи' },
    { id: 'npc', label: 'НПС' },
    { id: 'creature', label: 'Бестиарий' }
];

export default function CombatSetupModal({
    available,
    selected,
    onAdd,
    onRemove,
    onInitiativeChange,
    onStart,
    onClose,
    busy
}) {
    return (
        <div
            onClick={busy ? undefined : onClose}
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.7)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1000
            }}
        >
            <div
                className="panel"
                onClick={e => e.stopPropagation()}
                style={{
                    width: '90%',
                    maxWidth: '650px',
                    maxHeight: '85vh',
                    overflowY: 'auto',
                    padding: '1.5rem'
                }}
            >
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '1rem'
                }}>
                    <h3 style={{
                        fontFamily: "'PT Serif', serif",
                        margin: 0
                    }}>
                        Участники боя
                    </h3>

                    <button
                        disabled={busy}
                        onClick={onClose}
                        aria-label="Закрыть"
                        style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#d4c5b0',
                            cursor: 'pointer',
                            fontSize: '1.2rem'
                        }}
                    >
                        ×
                    </button>
                </div>

                <div style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '1rem'
                }}>
                    <div>
                        <strong>Доступные участники</strong>

                        <div style={{
                            maxHeight: '350px',
                            overflowY: 'auto'
                        }}>
                            {SOURCE_TYPES.map(type => (
                                <div key={type.id}>
                                    <h4 style={{
                                        margin: '0.75rem 0 0.4rem'
                                    }}>
                                        {type.label}
                                    </h4>

                                    {available
                                        .filter(p =>
                                            p.sourceType === type.id
                                        )
                                        .map(p => (
                                            <div
                                                key={p.sourceId}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    gap: '0.5rem',
                                                    padding: '0.4rem',
                                                    borderBottom: '1px solid var(--border)'
                                                }}
                                            >
                                                <span>{p.name}</span>

                                                <button
                                                    disabled={busy}
                                                    onClick={() => onAdd(p)}
                                                    title="Добавить"
                                                >
                                                    +
                                                </button>
                                            </div>
                                        ))}
                                </div>
                            ))}
                        </div>
                    </div>

                    <div>
                        <strong>
                            Выбрано: {selected.length}
                        </strong>

                        <div style={{
                            maxHeight: '350px',
                            overflowY: 'auto'
                        }}>
                            {selected.map(p => (
                                <div
                                    key={p.localId}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.5rem',
                                        padding: '0.4rem',
                                        borderBottom: '1px solid var(--border)'
                                    }}
                                >
                                    <span style={{ flex: 1 }}>
                                        {p.name}
                                    </span>

                                    <input
                                        type="number"
                                        step="1"
                                        title="Инициатива"
                                        value={p.initiative}
                                        disabled={busy}
                                        onChange={e =>
                                            onInitiativeChange(
                                                p.localId,
                                                e.target.value
                                            )
                                        }
                                        style={{ width: '55px' }}
                                    />

                                    <button
                                        disabled={busy}
                                        onClick={() =>
                                            onRemove(p.localId)
                                        }
                                        title="Удалить"
                                    >
                                        ×
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <button
                    disabled={busy || !selected.length}
                    onClick={onStart}
                    style={{
                        marginTop: '1rem',
                        width: '100%',
                        padding: '0.75rem',
                        background: 'var(--accent)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '6px',
                        fontFamily: 'inherit',
                        cursor: 'pointer',
                        opacity: busy || !selected.length
                            ? 0.5 : 1
                    }}
                >
                    {busy ? 'Загрузка...' : 'Начать бой'}
                </button>
            </div>
        </div>
    );
}
