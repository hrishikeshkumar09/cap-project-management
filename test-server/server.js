// test-server/server.js

//run using 'node test-server/server.js'

const express = require('express');
const app = express();
const port = 3002; // We'll use a different port from CAP

// Middleware to parse JSON bodies
app.use(express.json());

// This is the dummy "events" endpoint
// It will catch any POST request to /api/events
app.post('/api/events', (req, res) => {
    console.log('--- MOCK CALENDAR EVENT RECEIVED ---');
    console.log('Headers:', req.headers);
    console.log('Payload:', JSON.stringify(req.body, null, 2));

    // Send back a "201 Created" response, just like the real API
    res.status(201).json({
        id: 'mock-event-id-12345',
        subject: req.body.subject,
        status: 'created'
    });
});

app.listen(port, () => {
    console.log(`[Test Webhook Server] listening at http://localhost:${port}`);
});