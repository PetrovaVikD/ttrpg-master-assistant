import { useNavigate } from 'react-router-dom';
import logo from '../assets/logo.png'; 

export default function Header() {
    const navigate = useNavigate();

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/login');
    };

    return (
        <header style={{
            background: '#2c1e1a',
            padding: '1rem 2rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '2px solid #4a3b32',
            boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
        }}>
            <div
                style={{ display: 'flex', alignItems: 'center', gap: '1rem', cursor: 'pointer' }}
                onClick={() => navigate('/dashboard')}
            >
                {/* ЛОГОТИП */}
                <img
                    src={logo}
                    alt="Логотип"
                    style={{
                        width: '40px',
                        height: '40px',
                        objectFit: 'contain'
                    }}
                />

                <h1 style={{
                    margin: 0,
                    color: '#ffffff',
                    fontFamily: "'PT Serif', serif",
                    fontSize: '1.8rem',
                    letterSpacing: '0.02em'
                }}>
                    Ассистент Мастера НРИ
                </h1>
            </div>

            <button
                onClick={handleLogout}
                style={{
                    background: 'transparent',
                    border: '1px solid rgba(255,255,255,0.4)',
                    color: 'white',
                    padding: '0.5rem 1.2rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    fontSize: '0.95rem',
                    transition: 'background 0.2s'
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
            >
                Выйти
            </button>
        </header>
    );
}