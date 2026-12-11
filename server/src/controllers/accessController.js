
const pool = require('../config/db');

// Record an activity without interrupting the main operation
const logActivity = async (userId, action, entityType, entityId, details) => {
    try {
        await pool.query(
            `INSERT INTO activity_logs
                 (user_id, action, entity_type, entity_id, details)
             VALUES ($1, $2, $3, $4, $5)`,
            [userId, action, entityType, entityId, details]
        );
    } catch (error) {
        console.error('Activity logging error:', error.message);
    }
};

// USER: Submit an access request
const createAccessRequest = async (req, res) => {
    try {
        const datasetId = Number(req.params.datasetId);
        const userId = req.user.user_id;
        const { request_message } = req.body;

        if (!Number.isInteger(datasetId) || datasetId <= 0) {
            return res.status(400).json({ message: 'Invalid dataset ID.' });
        }

        const dataset = await pool.query(
            `SELECT dataset_id, dataset_name
             FROM datasets
             WHERE dataset_id = $1
               AND archived_at IS NULL`,
            [datasetId]
        );

        if (dataset.rows.length === 0) {
            return res.status(404).json({ message: 'Dataset not found.' });
        }

        const existingRequest = await pool.query(
            `SELECT request_id FROM access_requests
             WHERE dataset_id = $1 AND user_id = $2
               AND status = 'pending'`,
            [datasetId, userId]
        );

        if (existingRequest.rows.length > 0) {
            return res.status(409).json({
                message: 'You already have a pending request for this dataset.'
            });
        }

        const result = await pool.query(
            `INSERT INTO access_requests
                 (dataset_id, user_id, request_message, status, requested_at)
             VALUES ($1, $2, $3, 'pending', NOW())
                 RETURNING *`,
            [datasetId, userId, request_message || 'Requesting dataset access']
        );

        await logActivity(
            userId,
            'ACCESS_REQUEST_SUBMITTED',
            'access_request',
            result.rows[0].request_id,
            `Submitted an access request for dataset: ${dataset.rows[0].dataset_name}`
        );

        res.status(201).json({
            message: 'Access request submitted successfully!',
            request: result.rows[0]
        });

    } catch (error) {
        console.error('Create access request error:', error.message);
        res.status(500).json({
            message: 'Server error while submitting access request.'
        });
    }
};


// USER: View own access requests
const getMyAccessRequests = async (req, res) => {
    try {
        const userId = req.user.user_id;

        const result = await pool.query(
            `SELECT
                 ar.request_id,
                 ar.dataset_id,
                 ar.request_message,
                 ar.status,
                 ar.requested_at,
                 ar.reviewed_at,
                 d.dataset_name
             FROM access_requests ar
                      JOIN datasets d ON ar.dataset_id = d.dataset_id
             WHERE ar.user_id = $1
             ORDER BY ar.requested_at DESC`,
            [userId]
        );

        res.status(200).json({
            message: 'Your access requests retrieved successfully!',
            total: result.rows.length,
            requests: result.rows
        });

    } catch (error) {
        console.error('Get own access requests error:', error.message);
        res.status(500).json({
            message: 'Server error while retrieving your access requests.'
        });
    }
};


// ADMIN: View all access requests
const getAccessRequests = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                 ar.request_id,
                 ar.dataset_id,
                 ar.user_id,
                 ar.request_message,
                 ar.status,
                 ar.requested_at,
                 ar.reviewed_at,
                 d.dataset_name,
                 u.full_name,
                 u.email
             FROM access_requests ar
                      JOIN datasets d ON ar.dataset_id = d.dataset_id
                      JOIN users u ON ar.user_id = u.user_id
             ORDER BY ar.requested_at DESC`
        );

        res.status(200).json({
            message: 'Access requests retrieved successfully!',
            total: result.rows.length,
            requests: result.rows
        });

    } catch (error) {
        console.error('Get access requests error:', error.message);
        res.status(500).json({
            message: 'Server error while retrieving access requests.'
        });
    }
};


// ADMIN: Approve or reject an access request
const reviewAccessRequest = async (req, res) => {
    try {
        const requestId = Number(req.params.requestId);
        const { status } = req.body;

        if (!Number.isInteger(requestId) || requestId <= 0) {
            return res.status(400).json({ message: 'Invalid request ID.' });
        }

        if (!['approved', 'rejected'].includes(status)) {
            return res.status(400).json({
                message: 'Status must be approved or rejected.'
            });
        }

        const result = await pool.query(
            `UPDATE access_requests
             SET status = $1, reviewed_at = NOW()
             WHERE request_id = $2
               AND status = 'pending'
               AND (
                 $1 = 'rejected'
                    OR EXISTS (
                     SELECT 1
                     FROM datasets d
                     WHERE d.dataset_id = access_requests.dataset_id
                       AND d.archived_at IS NULL
                 )
                )
                 RETURNING *`,
            [status, requestId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Pending access request not found or the dataset is archived.'
            });
        }

        const request = result.rows[0];

        const dataset = await pool.query(
            'SELECT dataset_name FROM datasets WHERE dataset_id = $1',
            [request.dataset_id]
        );

        const requester = await pool.query(
            'SELECT full_name FROM users WHERE user_id = $1',
            [request.user_id]
        );

        const action = status === 'approved'
            ? 'ACCESS_REQUEST_APPROVED'
            : 'ACCESS_REQUEST_REJECTED';

        await logActivity(
            req.user.user_id,
            action,
            'access_request',
            request.request_id,
            `${status === 'approved' ? 'Approved' : 'Rejected'} access request from ${requester.rows[0]?.full_name || 'user'} for dataset: ${dataset.rows[0]?.dataset_name || request.dataset_id}`
        );

        res.status(200).json({
            message: `Access request ${status} successfully!`,
            request
        });

    } catch (error) {
        console.error('Review access request error:', error.message);
        res.status(500).json({
            message: 'Server error while reviewing access request.'
        });
    }
};


module.exports = {
    createAccessRequest,
    getMyAccessRequests,
    getAccessRequests,
    reviewAccessRequest
};
