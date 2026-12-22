import { Routes, Route, Navigate, useParams } from 'react-router-dom';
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
import Campaigns from './pages/Campaigns.jsx';
import PlayerPartyCreatureForm from './pages/PlayerPartyCreatureForm.jsx';
import SessionView from './pages/SessionView.jsx';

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
                    path="/worlds/:worldId/npcs/:npcId/edit"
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
                <Route
                    path="/worlds/:worldId/locations/:locationId/edit"
                    element={
                        <ProtectedRoute>
                            <LocationForm />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/worlds/:worldId/characters/new"
                    element={
                        <ProtectedRoute>
                            <CharacterForm />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/worlds/:worldId/characters/:characterId/edit"
                    element={
                        <ProtectedRoute>
                            <CharacterForm />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/worlds/:worldId/campaigns/:campaignId/characters/new"
                    element={
                        <ProtectedRoute>
                            <CharacterForm />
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
                    path="/worlds/:worldId/campaigns/:campaignId/notes/master/:sectionId/edit"
                    element={
                        <ProtectedRoute>
                            <MasterNoteForm />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/worlds/:worldId/campaigns/:campaignId/notes/master/:sectionId"
                    element={
                        <ProtectedRoute>
                            <SessionView />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/player/campaigns"
                    element={
                        <ProtectedRoute>
                            <Campaigns />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/player/campaigns/:campaignId/characters/:characterId/edit"
                    element={
                        <ProtectedRoute>
                            <CharacterForm playerMode />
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
                <Route
                    path="/worlds/:worldId/campaigns/:campaignId/party-creatures/:creatureId/edit"
                    element={
                        <ProtectedRoute>
                            <PlayerPartyCreatureForm />
                        </ProtectedRoute>
                    }
                />
                

                <Route
                    path="/worlds/:worldId/items/new"
                    element={
                        <ProtectedRoute>
                            <ItemForm />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/worlds/:worldId/items/:itemId/edit"
                    element={
                        <ProtectedRoute>
                            <ItemForm />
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
                    path="/worlds/:worldId/bestiary/:creatureId/edit"
                    element={
                        <ProtectedRoute>
                            <CreatureForm />
                        </ProtectedRoute>
                    }
                />
                <Route path="*" element={<ProtectedRoute><RootRedirect /></ProtectedRoute>} />
            </Routes>
        </ErrorBoundary>
    );
}

export default App; 