
export default function CombatTimerModal({
    name,
    color,
    duration,
    onNameChange,
    onColorChange,
    onDurationChange,
    onAdd,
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
                    maxWidth: '400px',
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
                        Добавить таймер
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

                <div style={{ marginBottom: '1rem' }}>
                    <label>
                        Название
                        <input
                            type="text"
                            value={name}
                            disabled={busy}
                            onChange={e =>
                                onNameChange(e.target.value)
                            }
                            style={{
                                display: 'block',
                                width: '100%',
                                marginTop: '0.25rem'
                            }}
                        />
                    </label>
                </div>

                <div style={{ marginBottom: '1rem' }}>
                    <label>
                        Длительность (ходов)
                        <input
                            type="number"
                            min="1"
                            step="1"
                            value={duration}
                            disabled={busy}
                            onChange={e =>
                                onDurationChange(e.target.value)
                            }
                            style={{
                                display: 'block',
                                width: '80px',
                                marginTop: '0.25rem'
                            }}
                        />
                    </label>
                </div>

                <div style={{ marginBottom: '1rem' }}>
                    <label>
                        Цвет таймера
                        <input
                            type="color"
                            value={color}
                            disabled={busy}
                            onChange={e =>
                                onColorChange(e.target.value)
                            }
                            style={{
                                display: 'block',
                                marginTop: '0.25rem'
                            }}
                        />
                    </label>
                </div>

                <button
                    disabled={busy || !name.trim()}
                    onClick={onAdd}
                    style={{
                        width: '100%',
                        padding: '0.75rem',
                        background: 'var(--accent)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '6px',
                        fontFamily: 'inherit',
                        cursor: 'pointer'
                    }}
                >
                    Добавить таймер
                </button>
            </div>
        </div>
    );
}
