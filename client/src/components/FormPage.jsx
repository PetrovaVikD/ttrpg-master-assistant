import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function FormPage({
    title,
    fields = [],
    onSubmit,
    initialData = {},
    backPath,
    children
}) {
    const navigate = useNavigate();
    const [formData, setFormData] = useState(initialData);
    const [error, setError] = useState('');

    const handleChange = (name, value) => {
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        setError('');
        try {
            onSubmit(formData);
        } catch (err) {
            setError(err.message || 'Ошибка сохранения');
        }
    };

    return (
        <div style={{ maxWidth: 600, margin: '0 auto' }}>
            <div className="panel">
                <h2 style={{ fontFamily: "'PT Serif', serif" }}>{title}</h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {fields.map(field => (
                        <div key={field.name}>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>
                                {field.label} {field.required && '*'}
                            </label>
                            {field.type === 'textarea' ? (
                                <textarea
                                    value={formData[field.name] || ''}
                                    onChange={(e) => handleChange(field.name, e.target.value)}
                                    rows={field.rows || 4}
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }}
                                />
                            ) : field.type === 'select' ? (
                                <select
                                    value={formData[field.name] || ''}
                                    onChange={(e) => handleChange(field.name, e.target.value)}
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                >
                                    <option value="">— Не выбрано —</option>
                                    {field.options?.map(opt => (
                                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                </select>
                            ) : (
                                <input
                                    type={field.type || 'text'}
                                    value={formData[field.name] || ''}
                                    onChange={(e) => handleChange(field.name, e.target.value)}
                                    required={field.required}
                                    style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }}
                                />
                            )}
                        </div>
                    ))}

                    {error && <div style={{ color: '#ff8a80' }}>{error}</div>}

                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button type="submit">Сохранить</button>
                        <button type="button" onClick={() => navigate(backPath || -1)}>Отмена</button>
                    </div>
                </form>
            </div>
        </div>
    );
}