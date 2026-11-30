import { Navigate } from 'react-router-dom';

export default function ProtectedRoute({ children }) {
    const token = localStorage.getItem('token');

    console.log('[ProtectedRoute] Token:', token);
    console.log('[ProtectedRoute] Token type:', typeof token);
    console.log('[ProtectedRoute] Token length:', token?.length);

    if (!token) {
        console.log('[ProtectedRoute] NO TOKEN — redirecting to /login');
        return <Navigate to="/login" replace />;
    }

    console.log('[ProtectedRoute] Token exists — rendering children');
    return children;
}