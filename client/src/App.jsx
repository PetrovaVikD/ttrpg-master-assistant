import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/Dashboard.jsx';
import CampaignsDashboard from './pages/CampaignsDashboard.jsx';
import WorldForm from './pages/WorldForm.jsx';
import WorldWorkspace from './pages/WorldWorkspace.jsx';
import CampaignForm from './pages/CampaignForm.jsx';
import CampaignWorkspace from './pages/CampaignWorkspace.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import RootRedirect from './components/RootRedirect.jsx';

function App() {
    return (
        <ErrorBoundary>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/campaigns" element={<ProtectedRoute><CampaignsDashboard /></ProtectedRoute>} />
                <Route path="/worlds/new" element={<ProtectedRoute><WorldForm /></ProtectedRoute>} />
                <Route path="/worlds/:id" element={<ProtectedRoute><WorldWorkspace /></ProtectedRoute>} />
                <Route path="/worlds/:worldId/campaigns/new" element={<ProtectedRoute><CampaignForm /></ProtectedRoute>} />
                <Route path="/worlds/:worldId/campaigns/:campaignId" element={<ProtectedRoute><CampaignWorkspace /></ProtectedRoute>} />
                <Route path="*" element={<ProtectedRoute><RootRedirect /></ProtectedRoute>} />
            </Routes>
        </ErrorBoundary>
    );
}

export default App; 