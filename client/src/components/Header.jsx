import { useNavigate } from 'react-router-dom';

export default function Header() {
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem('user') || '{}');

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/login');
    };

    return (
        <header style={{
            background: '#3e2723',
            padding: '1rem 2rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '2px solid #5d4037',
            minHeight: '64px'
        }}>
            <h1
                onClick={() => navigate(user.role === 'master' ? '/dashboard' : '/campaigns')}
                style={{
                    cursor: 'pointer',
                    margin: 0,
                    color: '#d7ccc8',
                    fontSize: '1.5rem',
                    fontWeight: 'bold'
                }}
            >
                🎲 TTRPG Master Assistant
            </h1>
            <button
                onClick={handleLogout}
                style={{
                    background: '#8d6e63',
                    color: '#fff',
                    border: 'none',
                    padding: '0.5rem 1rem',
                    cursor: 'pointer',
                    borderRadius: '4px',
                    fontSize: '0.9rem'
                }}
            >
                Выйти
            </button>
        </header>
    );
}