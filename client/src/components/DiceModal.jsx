
import { useState } from 'react';
import api from '../services/api.js';

const DICE_TYPES = [4, 6, 8, 10, 12, 20, 100];

export default function DiceModal({ onClose }) {
    const [diceType, setDiceType] = useState(20);
    const [diceCount, setDiceCount] = useState(1);
    const [diceResult, setDiceResult] = useState(null);

    const [rollMode, setRollMode] = useState('normal');
    const [rolling, setRolling] = useState(false);
    const [error, setError] = useState('');

    const canUseSpecialMode =
        diceType === 20 && diceCount === 1;

    const handleDiceTypeChange = (type) => {
        setDiceType(type);

        if (type !== 20) {
            setRollMode('normal');
        }
    };

    const handleDiceCountChange = (value) => {
        const count = Math.min(
            10,
            Math.max(1, parseInt(value, 10) || 1)
        );

        setDiceCount(count);

        if (count !== 1) {
            setRollMode('normal');
        }
    };

    const handleRollDice = async () => {
        setRolling(true);
        setError('');
        setDiceResult(null);

        try {
            const response = await api.post('/dice/roll', {
                sides: diceType,
                count: diceCount,
                mode: rollMode
            });

            setDiceResult(response.data);
        } catch (err) {
            console.error(err);
            setError('Не удалось выполнить бросок кубиков.');
        } finally {
            setRolling(false);
        }
    };

    return (
        <div
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.7)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1000
            }}
            onClick={onClose}
        >
            <div
                className="panel"
                style={{
                    maxWidth: '400px',
                    width: '90%',
                    padding: '1.5rem'
                }}
                onClick={(e) => e.stopPropagation()}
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
                        Бросок кубиков
                    </h3>

                    <button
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
                        <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                    </button>
                </div>

                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: '0.5rem',
                    marginBottom: '1rem'
                }}>
                    {DICE_TYPES.map(d => (
                        <button
                            key={d}
                            disabled={rolling}
                            onClick={() => handleDiceTypeChange(d)}
                            style={{
                                padding: '0.6rem',
                                borderRadius: '6px',
                                border: diceType === d
                                    ? '2px solid var(--accent)'
                                    : '1px solid var(--border)',
                                background: diceType === d
                                    ? 'rgba(139, 90, 43, 0.3)'
                                    : 'transparent',
                                color: diceType === d
                                    ? '#fff'
                                    : '#d4c5b0',
                                cursor: 'pointer',
                                fontFamily: 'inherit',
                                fontSize: '0.9rem'
                            }}
                        >
                            d{d}
                        </button>
                    ))}
                </div>

                <div style={{ marginBottom: '1rem' }}>
                    <label
                        htmlFor="dice-count"
                        style={{
                            display: 'block',
                            marginBottom: '0.25rem',
                            fontWeight: 'bold',
                            fontSize: '0.9rem'
                        }}
                    >
                        Количество кубиков
                    </label>

                    <input
                        id="dice-count"
                        type="number"
                        min="1"
                        max="10"
                        disabled={rolling}
                        value={diceCount}
                        onChange={(e) =>
                            handleDiceCountChange(e.target.value)
                        }
                        style={{
                            width: '80px',
                            padding: '0.5rem',
                            fontFamily: 'inherit'
                        }}
                    />
                </div>

                {/* Режимы броска */}
                <div style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    marginBottom: '1rem',
                    fontSize: '0.85rem'
                }}>
                    <label>
                        <input
                            type="checkbox"
                            checked={rollMode === 'advantage'}
                            disabled={!canUseSpecialMode || rolling}
                            onChange={(e) =>
                                setRollMode(
                                    e.target.checked
                                        ? 'advantage'
                                        : 'normal'
                                )
                            }
                        />
                        {' '}Преимущество
                    </label>

                    <label>
                        <input
                            type="checkbox"
                            checked={rollMode === 'disadvantage'}
                            disabled={!canUseSpecialMode || rolling}
                            onChange={(e) =>
                                setRollMode(
                                    e.target.checked
                                        ? 'disadvantage'
                                        : 'normal'
                                )
                            }
                        />
                        {' '}Помеха
                    </label>
                </div>

                <button
                    onClick={handleRollDice}
                    disabled={rolling}
                    style={{
                        width: '100%',
                        padding: '0.75rem',
                        background: 'var(--accent)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: rolling ? 'wait' : 'pointer',
                        fontFamily: 'inherit',
                        fontSize: '1rem',
                        opacity: rolling ? 0.7 : 1
                    }}
                >
                    {rolling
                        ? 'Выполняется бросок...'
                        : `Бросить ${diceCount}d${diceType}`}
                </button>

                {error && (
                    <div
                        role="alert"
                        style={{
                            marginTop: '0.75rem',
                            color: '#e57373',
                            fontSize: '0.85rem'
                        }}
                    >
                        {error}
                    </div>
                )}

                {diceResult && (
                    <div style={{
                        marginTop: '1rem',
                        padding: '1rem',
                        background: 'var(--panel-medium)',
                        borderRadius: '6px',
                        textAlign: 'center'
                    }}>
                        <div style={{
                            fontSize: '0.8rem',
                            opacity: 0.7,
                            marginBottom: '0.5rem'
                        }}>
                            Результат (приватный бросок)
                        </div>

                        <div style={{
                            fontSize: '2rem',
                            fontFamily: "'PT Serif', serif",
                            fontWeight: 'bold',
                            color: '#fff'
                        }}>
                            {diceResult.total}
                        </div>

                        {diceResult.rolls.length > 1 && (
                            <div style={{
                                fontSize: '0.85rem',
                                opacity: 0.8,
                                marginTop: '0.25rem'
                            }}>
                                {diceResult.mode === 'normal'
                                    ? diceResult.rolls.join(' + ')
                                    : diceResult.rolls.join(' / ')}
                            </div>
                        )}

                        {diceResult.mode !== 'normal' && (
                            <div style={{
                                fontSize: '0.8rem',
                                opacity: 0.7,
                                marginTop: '0.25rem'
                            }}>
                                {diceResult.mode === 'advantage'
                                    ? 'Преимущество'
                                    : 'Помеха'}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
