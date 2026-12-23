import { Component } from 'react';

export default class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        console.error('ErrorBoundary caught:', error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div style={{ padding: '2rem', maxWidth: 600, margin: '2rem auto' }}>
                    <div className="panel">
                        <h2>Произошла ошибка</h2>
                        <p style={{ marginTop: '1rem', opacity: 0.9 }}>
                            Не удалось отобразить страницу. Попробуйте перезагрузить её.
                        </p>
                        <button
                            onClick={() => window.location.reload()}
                            style={{ marginTop: '1rem' }}
                        >
                            Перезагрузить страницу
                        </button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}
