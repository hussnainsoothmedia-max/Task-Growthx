// Send a CSV file to the running server: npm run import -- path/to/file.csv
// The server must be running (npm run dev) so its in-memory state stays consistent.

import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: npm run import -- <file.csv>');
  process.exit(1);
}
const port = process.env.PORT || 3000;
const text = readFileSync(file, 'utf8');

try {
  const res = await fetch(`http://localhost:${port}/api/import/csv`, {
    method: 'POST',
    headers: { 'content-type': 'text/csv' },
    body: text,
  });
  const body = await res.json();
  if (!res.ok) {
    console.error(`Import FAILED (${res.status}):\n${body.error}`);
    process.exit(1);
  }
  console.log('Import done:', body);
} catch (err) {
  console.error(`Could not reach the server on port ${port}. Is "npm run dev" running?\n${err.message}`);
  process.exit(1);
}
