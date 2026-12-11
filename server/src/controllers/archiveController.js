
const pool = require('../config/db');

// Record archive-related activity
const logActivity = async (userId, action, datasetId, details) => {
    try {
        await pool.query(
            `INSERT INTO activity_logs
             (user_id, action, entity_type, entity_id, details)
             VALUES ($1, $2, $3, $4, $5)`,
            [userId, action, 'dataset', datasetId, details]
        );
    } catch (error) {
        console.error('Archive activity logging error:', error.message);
    }
};

// ARCHIVE: Owner or admin can archive a dataset
const archiveDataset = async (req, res) => {
    try {
        const datasetId = Number(req.params.id);
        const user = req.user;

        if (!Number.isInteger(datasetId) || datasetId <= 0) {
            return res.status(400).json({
                message: 'Invalid dataset ID.'
            });
        }

        const existing = await pool.query(
            `SELECT dataset_id, dataset_name, uploaded_by, archived_at
             FROM datasets
             WHERE dataset_id = $1`,
            [datasetId]
        );

        if (existing.rows.length === 0) {
            return res.status(404).json({
                message: 'Dataset not found.'
            });
        }

        const dataset = existing.rows[0];

        if (
            user.role !== 'admin' &&
            Number(dataset.uploaded_by) !== Number(user.user_id)
        ) {
            return res.status(403).json({
                message: 'You can only archive datasets uploaded by you.'
            });
        }

        if (dataset.archived_at) {
            return res.status(409).json({
                message: 'This dataset is already archived.'
            });
        }

        const result = await pool.query(
            `UPDATE datasets
             SET archived_at = NOW(),
                 purge_at = NOW() + INTERVAL '30 days',
                 updated_at = NOW()
             WHERE dataset_id = $1
               AND archived_at IS NULL
             RETURNING dataset_id, dataset_name, archived_at, purge_at`,
            [datasetId]
        );

        if (result.rows.length === 0) {
            return res.status(409).json({
                message: 'This dataset has already been archived.'
            });
        }

        await logActivity(
            user.user_id,
            'DATASET_ARCHIVED',
            datasetId,
            `Archived dataset: ${dataset.dataset_name}. Scheduled for permanent deletion after 30 days.`
        );

        return res.status(200).json({
            message: 'Dataset archived successfully. It will be permanently deleted after 30 days unless restored.',
            dataset: result.rows[0]
        });

    } catch (error) {
        console.error('Archive dataset error:', error.message);

        return res.status(500).json({
            message: 'Unable to archive this dataset.'
        });
    }
};

// VIEW ARCHIVED DATASETS:
// Admin sees all; normal users see only their own.
const getArchivedDatasets = async (req, res) => {
    try {
        const user = req.user;

        let query = `
            SELECT
                d.dataset_id,
                d.dataset_name,
                d.description,
                d.file_name,
                d.file_type,
                d.file_size,
                d.category_id,
                d.uploaded_by,
                d.created_at,
                d.archived_at,
                d.purge_at,
                u.full_name AS uploaded_by_name
            FROM datasets d
            LEFT JOIN users u
                ON d.uploaded_by = u.user_id
            WHERE d.archived_at IS NOT NULL
        `;

        const values = [];

        if (user.role !== 'admin') {
            query += ' AND d.uploaded_by = $1';
            values.push(user.user_id);
        }

        query += ' ORDER BY d.archived_at DESC';

        const result = await pool.query(query, values);

        return res.status(200).json({
            message: 'Archived datasets retrieved successfully!',
            total: result.rows.length,
            datasets: result.rows
        });

    } catch (error) {
        console.error('Get archived datasets error:', error.message);

        return res.status(500).json({
            message: 'Unable to retrieve archived datasets.'
        });
    }
};

// RESTORE: Owner or admin can restore before the deadline
const restoreDataset = async (req, res) => {
    try {
        const datasetId = Number(req.params.id);
        const user = req.user;

        if (!Number.isInteger(datasetId) || datasetId <= 0) {
            return res.status(400).json({
                message: 'Invalid dataset ID.'
            });
        }

        const existing = await pool.query(
            `SELECT dataset_id, dataset_name, uploaded_by,
                    archived_at, purge_at
             FROM datasets
             WHERE dataset_id = $1
               AND archived_at IS NOT NULL`,
            [datasetId]
        );

        if (existing.rows.length === 0) {
            return res.status(404).json({
                message: 'Archived dataset not found.'
            });
        }

        const dataset = existing.rows[0];

        if (
            user.role !== 'admin' &&
            Number(dataset.uploaded_by) !== Number(user.user_id)
        ) {
            return res.status(403).json({
                message: 'You can only restore datasets uploaded by you.'
            });
        }

        if (
            !dataset.purge_at ||
            new Date(dataset.purge_at).getTime() <= Date.now()
        ) {
            return res.status(410).json({
                message: 'The retention period has expired. This dataset can no longer be restored.'
            });
        }

        const result = await pool.query(
            `UPDATE datasets
             SET archived_at = NULL,
                 purge_at = NULL,
                 updated_at = NOW()
             WHERE dataset_id = $1
               AND archived_at IS NOT NULL
               AND purge_at > NOW()
             RETURNING dataset_id, dataset_name`,
            [datasetId]
        );

        if (result.rows.length === 0) {
            return res.status(410).json({
                message: 'The retention period has expired or the dataset has already been restored.'
            });
        }

        await logActivity(
            user.user_id,
            'DATASET_RESTORED',
            datasetId,
            `Restored dataset: ${dataset.dataset_name}`
        );

        return res.status(200).json({
            message: 'Dataset restored successfully!',
            dataset: result.rows[0]
        });

    } catch (error) {
        console.error('Restore dataset error:', error.message);

        return res.status(500).json({
            message: 'Unable to restore this dataset.'
        });
    }
};

module.exports = {
    archiveDataset,
    getArchivedDatasets,
    restoreDataset
};
