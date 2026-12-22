
import 'dotenv/config';
import { createServer } from 'node:http';
import app from './app.js';

import {
    attachSocketServer
} from './services/socketService.js';

const PORT = process.env.PORT || 3001;

const server = createServer(app);

attachSocketServer(server);

server.listen(PORT, () => {
    console.log(
        `Server running on http://localhost:${PORT}`
    );
});
