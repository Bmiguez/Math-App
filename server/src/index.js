import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 3000;
const dbFile = process.env.DB_FILE || path.join(here, '..', 'data.db');
const staticDir = process.env.STATIC_DIR || path.join(here, '..', '..', 'client', 'dist');

const { app } = createApp({ dbFile, staticDir });
app.listen(port, () => {
  console.log(`Cálculo Ágil em http://localhost:${port}`);
});
