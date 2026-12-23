import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { setupFormValidation } from './utils/formValidation.js';
import './assets/styles/theme.css';

const root = document.getElementById('root');
setupFormValidation(root);
ReactDOM.createRoot(root).render(
    <React.StrictMode>
        <BrowserRouter>
            <App />
        </BrowserRouter>
    </React.StrictMode>
);
