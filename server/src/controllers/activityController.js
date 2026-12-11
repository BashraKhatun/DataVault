
const pool = require('../config/db');

// Admin: View recent activity logs
const getActivityLogs = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                al.log_id,
                al.user_id,
                u.full_name,
                u.email,
                al.action,
                al.entity_type,
                al.entity_id,
                al.details,
                al.created_at
             FROM activity_logs al
             LEFT JOIN users u ON al.user_id = u.user_id
             ORDER BY al.created_at DESC
             LIMIT 100`
        );

        res.status(200).json({
            message: 'Activity logs retrieved successfully!',
            total: result.rows.length,
            activities: result.rows
        });

    } catch (error) {
        console.error('Get activity logs error:', error.message);

        res.status(500).json({
            message: 'Failed to retrieve activity logs.'
        });
    }
};

module.exports = {
    getActivityLogs
};
