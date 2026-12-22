
import { io } from 'socket.io-client';
import api from './api.js';

export function createMapSocket(campaignId) {
    return io(
        new URL(api.defaults.baseURL).origin,
        {
            autoConnect: false,

            auth: callback => callback({
                token: localStorage.getItem('token'),
                campaignId
            })
        }
    );
}
