import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function PlayerPartyCreatureForm() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        name: '', type: '', hp: '', ac: '', vulnerabilities: '', resistances: '', description: '',
    });

    const handleChange = (name, value) => setFormData(prev => ({ ...prev, [name]: value }));

    const handleSubmit = (e) => {
        e.preventDefault();
        alert('Запись добавлена в групповой бестиарий: ' + formData.name);
        navigate('/worlds/2/campaigns/4/player');
    };

    return (
        <div style={{ maxWidth: 600, margin: '0 auto', padding: '2rem 1rem' }}>
            <div className="panel">
                <h2 style={{ fontFamily: "'PT Serif', serif" }}>Новая запись в групповом бестиарии</h2>
                <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Название *</label>
                        <input type="text" value={formData.name} onChange={(e) => handleChange('name', e.target.value)} required style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Тип</label>
                            <input type="text" value={formData.type} onChange={(e) => handleChange('type', e.target.value)} placeholder="Например: Гуманоид" style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>КБ</label>
                            <input type="number" value={formData.ac} onChange={(e) => handleChange('ac', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                        </div>
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>ОЗ</label>
                        <input type="number" value={formData.hp} onChange={(e) => handleChange('hp', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Уязвимости</label>
                        <input type="text" value={formData.vulnerabilities} onChange={(e) => handleChange('vulnerabilities', e.target.value)} placeholder="Например: Дробящий" style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Сопротивления</label>
                        <input type="text" value={formData.resistances} onChange={(e) => handleChange('resistances', e.target.value)} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit' }} />
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 'bold' }}>Описание</label>
                        <textarea value={formData.description} onChange={(e) => handleChange('description', e.target.value)} rows={4} style={{ width: '100%', padding: '0.5rem', fontFamily: 'inherit', resize: 'vertical' }} />
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                        <button type="submit">Сохранить</button>
                        <button type="button" onClick={() => navigate('/worlds/2/campaigns/4/player')}>Отмена</button>
                    </div>
                </form>
            </div>
        </div>
    );
}