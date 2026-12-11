
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const pool = require('./config/db');
const userRoutes = require('./routes/userRoutes');
const datasetRoutes = require('./routes/datasetRoutes');
const accessRoutes = require('./routes/accessRoutes');
const activityRoutes = require('./routes/activityRoutes');

const { runArchiveCleanup } = require('./jobs/archiveCleanup');

const app = express();

app.use(cors());
app.use(express.json());

// API routes
app.use('/api/users', userRoutes);
app.use('/api/datasets', datasetRoutes);
app.use('/api/access-requests', accessRoutes);
app.use('/api/activities', activityRoutes);

// Test API
app.get('/api/health', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT current_database() AS database_name'
        );

        res.status(200).json({
            status: 'success',
            message: 'DataVault backend connected successfully!',
            database: result.rows[0].database_name
        });
    } catch (error) {
        console.error('Database error:', error.message);

        res.status(500).json({
            status: 'error',
            message: 'Database connection failed.'
        });
    }
});

// Start server
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`DataVault server running on port ${PORT}`);
});

// Run archive cleanup immediately when the backend starts.
const startArchiveCleanup = async () => {
    try {
        await runArchiveCleanup();
    } catch (error) {
        console.error('Scheduled archive cleanup failed:', error.message);
    }
};

startArchiveCleanup();

// Repeat cleanup every 5 minutes.
setInterval(startArchiveCleanup, 5 * 60 * 1000);