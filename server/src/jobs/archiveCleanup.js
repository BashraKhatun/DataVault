
const pool = require('../config/db');
const fs = require('fs').promises;
const path = require('path');

// Remove expired archived datasets and their unused physical files.
const runArchiveCleanup = async () => {
    const client = await pool.connect();
    const filesToCheck = [];

    try {
        await client.query('BEGIN');

        // Lock expired datasets so multiple backend instances
        // cannot process the same dataset simultaneously.
        const expiredResult = await client.query(`
            SELECT
                dataset_id,
                dataset_name,
                file_path
            FROM datasets
            WHERE archived_at IS NOT NULL
              AND purge_at IS NOT NULL
              AND purge_at <= NOW()
            ORDER BY purge_at ASC
            LIMIT 10
            FOR UPDATE SKIP LOCKED
        `);

        for (const dataset of expiredResult.rows) {
            // Collect all files associated with this dataset.
            const versionResult = await client.query(
                `SELECT file_path
                 FROM dataset_versions
                 WHERE dataset_id = $1`,
                [dataset.dataset_id]
            );

            const paths = [
                dataset.file_path,
                ...versionResult.rows.map(version => version.file_path)
            ];

            for (const filePath of paths) {
                if (filePath) {
                    filesToCheck.push(filePath);
                }
            }

            // Delete the dataset. Related version records,
            // access requests and tags are removed by CASCADE.
            await client.query(
                'DELETE FROM datasets WHERE dataset_id = $1',
                [dataset.dataset_id]
            );

            console.log(
                `Permanently deleted expired dataset: ${dataset.dataset_name} (ID: ${dataset.dataset_id})`
            );
        }

        await client.query('COMMIT');

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Archive cleanup database error:', error.message);
        throw error;

    } finally {
        client.release();
    }

    // Delete physical files only after the database transaction succeeds.
    const uniquePaths = [...new Set(filesToCheck)];

    for (const filePath of uniquePaths) {
        try {
            // Never delete a file that is still referenced by another record.
            const referenceResult = await pool.query(
                `SELECT 1
                 FROM datasets
                 WHERE file_path = $1

                 UNION ALL

                 SELECT 1
                 FROM dataset_versions
                 WHERE file_path = $1

                 LIMIT 1`,
                [filePath]
            );

            if (referenceResult.rows.length > 0) {
                continue;
            }

            const uploadsDirectory = path.resolve(__dirname, '../../uploads');
            const safeFilePath = path.join(
                uploadsDirectory,
                path.basename(filePath)
            );

            await fs.unlink(safeFilePath);

            console.log(`Removed uploaded file: ${path.basename(filePath)}`);

        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error(
                    `Could not remove archived dataset file: ${error.message}`
                );
            }
        }
    }
};

module.exports = { runArchiveCleanup };
