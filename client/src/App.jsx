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
import NpcForm from './pages/NpcForm.jsx';
import LocationForm from './pages/LocationForm.jsx';
import CharacterForm from './pages/CharacterForm.jsx';
import CreatureForm from './pages/CreatureForm.jsx';
import ItemForm from './pages/ItemForm.jsx';
import MasterNoteForm from './pages/MasterNoteForm.jsx';
import PlayerCampaign from './pages/PlayerCampaign.jsx';
import PlayerPartyCreatureForm from './pages/PlayerPartyCreatureForm.jsx';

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
                <Route
                    path="/worlds/:worldId/npcs/new"
                    element={
                        <ProtectedRoute>
                            <NpcForm />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/worlds/:worldId/locations/new"
                    element={
                        <ProtectedRoute>
                            <LocationForm />
                        </ProtectedRoute>
                    }
                />
                {/* МПС — создание из мира */}
                <Route
                    path="/worlds/:worldId/characters/new"
                    element={
                        <ProtectedRoute>
                            <CharacterForm />
                        </ProtectedRoute>
                    }
                />

                {/* ПС — создание из кампании */}
                <Route
                    path="/worlds/:worldId/campaigns/:campaignId/characters/new"
                    element={
                        <ProtectedRoute>
                            <CharacterForm />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/worlds/:worldId/bestiary/new"
                    element={
                        <ProtectedRoute>
                            <CreatureForm />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/worlds/:worldId/campaigns/:campaignId/notes/master/new"
                    element={
                        <ProtectedRoute>
                            <MasterNoteForm />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/worlds/:worldId/campaigns/:campaignId/player"
                    element={
                        <ProtectedRoute>
                            <PlayerCampaign />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/worlds/:worldId/campaigns/:campaignId/party-creatures/new"
                    element={
                        <ProtectedRoute>
                            <PlayerPartyCreatureForm />
                        </ProtectedRoute>
                    }
                />
                <Route path="/worlds/:worldId/items/new" element={<ProtectedRoute><ItemForm /></ProtectedRoute>} />
                <Route path="*" element={<ProtectedRoute><RootRedirect /></ProtectedRoute>} />
            </Routes>
        </ErrorBoundary>
    );
}

export default App; 