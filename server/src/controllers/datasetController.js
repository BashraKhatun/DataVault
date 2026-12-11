
const pool = require('../config/db');
const fs = require('fs').promises;
const path = require('path');
const XLSX = require('xlsx');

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

// Check whether a user has permission to access a dataset

const checkDatasetAccess = async (datasetId, user) => {
    const result = await pool.query(
        `SELECT
             d.dataset_id,
             d.uploaded_by,
             EXISTS (
                 SELECT 1
                 FROM access_requests ar
                 WHERE ar.dataset_id = d.dataset_id
                   AND ar.user_id = $2
                   AND ar.status = 'approved'
             ) AS has_approved_access
         FROM datasets d
         WHERE d.dataset_id = $1
           AND d.archived_at IS NULL`,
        [datasetId, user.user_id]
    );

    if (result.rows.length === 0) {
        return { exists: false, allowed: false };
    }

    const dataset = result.rows[0];

    const isOwner =
        Number(dataset.uploaded_by) === Number(user.user_id);

    const isAdmin = user.role === 'admin';
    const isApproved = dataset.has_approved_access === true;

    return {
        exists: true,
        allowed: isAdmin || isOwner || isApproved,
        isOwner
    };
};


// Get the stored path of a dataset file
const getDatasetFilePath = (filePath) => {
    return path.join(
        __dirname,
        '../../uploads',
        path.basename(filePath)
    );
};

// Read CSV or Excel dataset into rows and column names
const readDatasetFile = (filePath, fileType) => {
    const workbook = XLSX.readFile(filePath, {
        cellDates: true,
        raw: false
    });

    if (!workbook.SheetNames.length) {
        return { columns: [], rows: [] };
    }

    const worksheet = workbook.Sheets[workbook.SheetNames[0]];

    const sheetData = XLSX.utils.sheet_to_json(worksheet, {
        header: 1,
        defval: '',
        raw: false,
        blankrows: false
    });

    if (!sheetData.length) {
        return { columns: [], rows: [] };
    }

    const originalHeaders = sheetData[0].map((header, index) => {
        const name = String(header || '').trim();
        return name || `Column ${index + 1}`;
    });

    // Ensure column names are unique
    const usedHeaders = new Set();

    const columns = originalHeaders.map((header) => {
        let uniqueName = header;
        let count = 2;

        while (usedHeaders.has(uniqueName)) {
            uniqueName = `${header}_${count}`;
            count++;
        }

        usedHeaders.add(uniqueName);
        return uniqueName;
    });

    const rows = sheetData.slice(1).map((row) => {
        const record = {};

        columns.forEach((column, index) => {
            const value = row[index] === undefined ? '' : row[index];
            record[column] = value;
        });

        return record;
    });

    return { columns, rows };
};

// Check whether a value is a valid number
const toNumber = (value) => {
    if (value === null || value === undefined || String(value).trim() === '') {
        return null;
    }

    const number = Number(String(value).replace(/,/g, '').trim());

    return Number.isFinite(number) ? number : null;
};

// Create a frequency distribution for categorical data
const getFrequency = (values, limit = 10) => {
    const frequency = {};

    values.forEach((value) => {
        const key = String(value);

        frequency[key] = (frequency[key] || 0) + 1;
    });

    return Object.entries(frequency)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([value, count]) => ({
            value,
            count
        }));
};

// Generate histogram bins for numerical data
const createHistogram = (values, binCount = 8) => {
    if (!values.length) {
        return [];
    }

    const min = Math.min(...values);
    const max = Math.max(...values);

    if (min === max) {
        return [{
            range: String(min),
            count: values.length
        }];
    }

    const binSize = (max - min) / binCount;

    const bins = Array.from({ length: binCount }, (_, index) => {
        const start = min + index * binSize;
        const end = index === binCount - 1
            ? max
            : start + binSize;

        return {
            range: `${start.toFixed(2)} - ${end.toFixed(2)}`,
            count: 0
        };
    });

    values.forEach((value) => {
        let index = Math.floor((value - min) / binSize);

        if (index >= binCount) {
            index = binCount - 1;
        }

        bins[index].count++;
    });

    return bins;
};

// Generate dataset analysis
const generateDatasetAnalysis = (columns, rows) => {
    const totalRows = rows.length;
    const totalColumns = columns.length;

    const columnAnalysis = [];
    const chartSuggestions = [];

    let totalMissingValues = 0;

    columns.forEach((column) => {
        const values = rows.map((row) => row[column]);

        const nonEmptyValues = values.filter(
            (value) =>
                value !== null &&
                value !== undefined &&
                String(value).trim() !== ''
        );

        const missingValues = totalRows - nonEmptyValues.length;

        totalMissingValues += missingValues;

        const numericValues = nonEmptyValues
            .map(toNumber)
            .filter((value) => value !== null);

        const isNumeric =
            nonEmptyValues.length > 0 &&
            numericValues.length === nonEmptyValues.length;

        const uniqueValues = new Set(
            nonEmptyValues.map((value) => String(value))
        );

        let dataType = 'Text';

        if (isNumeric) {
            dataType = 'Number';
        } else if (
            nonEmptyValues.length > 0 &&
            nonEmptyValues.every((value) => !Number.isNaN(Date.parse(value)))
        ) {
            dataType = 'Date';
        }

        const columnInfo = {
            name: column,
            dataType,
            totalValues: totalRows,
            nonEmptyValues: nonEmptyValues.length,
            missingValues,
            uniqueValues: uniqueValues.size
        };

        if (isNumeric) {
            const sorted = [...numericValues].sort((a, b) => a - b);

            const sum = numericValues.reduce(
                (total, value) => total + value,
                0
            );

            const mean = sum / numericValues.length;

            const middle = Math.floor(sorted.length / 2);

            const median = sorted.length % 2 === 0
                ? (sorted[middle - 1] + sorted[middle]) / 2
                : sorted[middle];

            const variance = numericValues.reduce(
                (total, value) => total + Math.pow(value - mean, 2),
                0
            ) / numericValues.length;

            const standardDeviation = Math.sqrt(variance);

            const q1 = sorted[Math.floor((sorted.length - 1) * 0.25)];
            const q3 = sorted[Math.floor((sorted.length - 1) * 0.75)];

            const lowerBound = q1 - 1.5 * (q3 - q1);
            const upperBound = q3 + 1.5 * (q3 - q1);

            const outliers = numericValues.filter(
                (value) => value < lowerBound || value > upperBound
            ).length;

            columnInfo.statistics = {
                mean: Number(mean.toFixed(2)),
                median: Number(median.toFixed(2)),
                minimum: Math.min(...numericValues),
                maximum: Math.max(...numericValues),
                standardDeviation: Number(standardDeviation.toFixed(2)),
                outliers
            };

            chartSuggestions.push({
                title: `${column} Distribution`,
                type: 'histogram',
                column,
                data: createHistogram(numericValues)
            });

        } else if (nonEmptyValues.length > 0) {
            const frequency = getFrequency(nonEmptyValues);

            columnInfo.topValues = frequency;

            if (uniqueValues.size > 1) {
                chartSuggestions.push({
                    title: `${column} Frequency`,
                    type: 'bar',
                    column,
                    data: frequency
                });
            }
        }

        columnAnalysis.push(columnInfo);
    });

    // Count duplicate rows
    const seenRows = new Set();
    let duplicateRows = 0;

    rows.forEach((row) => {
        const rowKey = JSON.stringify(
            columns.map((column) => row[column])
        );

        if (seenRows.has(rowKey)) {
            duplicateRows++;
        } else {
            seenRows.add(rowKey);
        }
    });

    return {
        summary: {
            totalRows,
            totalColumns,
            duplicateRows,
            totalMissingValues
        },
        columns: columnAnalysis,
        chartSuggestions,
        sampleRows: rows.slice(0, 2000),
        sampleRowsCount: Math.min(rows.length, 2000),
        totalRowsAvailable: rows.length
    };
};

// Upload a new dataset
const uploadDataset = async (req, res) => {
    try {
        const { dataset_name, description, category_id } = req.body;

        if (!dataset_name || !dataset_name.trim()) {
            return res.status(400).json({
                message: 'Dataset name is required.'
            });
        }

        if (!req.file) {
            return res.status(400).json({
                message: 'Please select a dataset file.'
            });
        }

        const file = req.file;

        const result = await pool.query(
            `INSERT INTO datasets
             (dataset_name, description, file_name, file_path,
              file_type, file_size, category_id, uploaded_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING *`,
            [
                dataset_name.trim(),
                description || null,
                file.originalname,
                file.filename,
                file.originalname.split('.').pop().toLowerCase(),
                file.size,
                category_id || null,
                req.user.user_id
            ]
        );

        const dataset = result.rows[0];

        await logActivity(
            req.user.user_id,
            'DATASET_UPLOADED',
            'dataset',
            dataset.dataset_id,
            `Uploaded dataset: ${dataset.dataset_name}`
        );

        res.status(201).json({
            message: 'Dataset uploaded successfully!',
            dataset
        });

    } catch (error) {
        if (req.file) {
            await fs.unlink(req.file.path).catch(() => {});
        }

        console.error('Dataset upload error:', error.message);

        res.status(500).json({
            message: 'Dataset upload failed.'
        });
    }
};

// Get all datasets

const getAllDatasets = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                 d.dataset_id,
                 d.dataset_name,
                 d.description,
                 d.file_name,
                 d.file_type,
                 d.file_size,
                 d.category_id,
                 d.uploaded_by,
                 d.created_at,
                 u.full_name AS uploaded_by_name
             FROM datasets d
                      LEFT JOIN users u ON d.uploaded_by = u.user_id
             WHERE d.archived_at IS NULL
             ORDER BY d.created_at DESC`
        );

        res.status(200).json({
            message: 'Datasets retrieved successfully!',
            total: result.rows.length,
            datasets: result.rows
        });

    } catch (error) {
        console.error('Fetch datasets error:', error.message);

        res.status(500).json({
            message: 'Unable to retrieve datasets.'
        });
    }
};


// Get individual dataset details

const getDatasetById = async (req, res) => {
    try {
        const { id } = req.params;

        const result = await pool.query(
            `SELECT
                 d.dataset_id,
                 d.dataset_name,
                 d.description,
                 d.file_name,
                 d.file_type,
                 d.file_size,
                 d.category_id,
                 d.uploaded_by,
                 d.created_at,
                 u.full_name AS uploaded_by_name
             FROM datasets d
                      LEFT JOIN users u ON d.uploaded_by = u.user_id
             WHERE d.dataset_id = $1
               AND d.archived_at IS NULL`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Dataset not found.'
            });
        }

        res.status(200).json({
            message: 'Dataset retrieved successfully!',
            dataset: result.rows[0]
        });

    } catch (error) {
        console.error('Get dataset error:', error.message);

        res.status(500).json({
            message: 'Unable to retrieve dataset.'
        });
    }
};


// Download dataset
const downloadDataset = async (req, res) => {
    try {
        const { id } = req.params;

        const access = await checkDatasetAccess(id, req.user);

        if (!access.exists) {
            return res.status(404).json({
                message: 'Dataset not found.'
            });
        }

        if (!access.allowed) {
            return res.status(403).json({
                message: 'Access denied. You need approval to download this dataset.'
            });
        }

        const result = await pool.query(
            `SELECT file_name, file_path
             FROM datasets
             WHERE dataset_id = $1`,
            [id]
        );

        const dataset = result.rows[0];
        const filePath = getDatasetFilePath(dataset.file_path);

        await fs.access(filePath);

        return res.download(filePath, dataset.file_name);

    } catch (error) {
        if (error.code === 'ENOENT') {
            return res.status(404).json({
                message: 'Uploaded file not found.'
            });
        }

        console.error('Download dataset error:', error.message);

        res.status(500).json({
            message: 'Unable to download dataset.'
        });
    }
};

// Get all categories
const getAllCategories = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT *
             FROM categories
             ORDER BY category_name ASC`
        );

        res.status(200).json({
            message: 'Categories retrieved successfully!',
            total: result.rows.length,
            categories: result.rows
        });

    } catch (error) {
        console.error('Get categories error:', error.message);

        res.status(500).json({
            message: 'Unable to retrieve categories.'
        });
    }
};

// Create category
const createCategory = async (req, res) => {
    try {
        const { category_name, description } = req.body;

        if (!category_name || !category_name.trim()) {
            return res.status(400).json({
                message: 'Category name is required.'
            });
        }

        const result = await pool.query(
            `INSERT INTO categories
                (category_name, description)
             VALUES ($1, $2)
             RETURNING *`,
            [
                category_name.trim(),
                description || null
            ]
        );

        res.status(201).json({
            message: 'Category created successfully!',
            category: result.rows[0]
        });

    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                message: 'This category already exists.'
            });
        }

        console.error('Create category error:', error.message);

        res.status(500).json({
            message: 'Unable to create category.'
        });
    }
};

// Upload a new dataset version
const uploadDatasetVersion = async (req, res) => {
    let client;

    try {
        const { id } = req.params;
        const { change_description } = req.body;

        if (!req.file) {
            return res.status(400).json({
                message: 'Please select a file.'
            });
        }

        const access = await checkDatasetAccess(id, req.user);

        if (!access.exists) {
            await fs.unlink(req.file.path).catch(() => {});

            return res.status(404).json({
                message: 'Dataset not found.'
            });
        }

        if (req.user.role !== 'admin' && !access.isOwner) {
            await fs.unlink(req.file.path).catch(() => {});

            return res.status(403).json({
                message: 'Only the dataset owner or admin can upload a new version.'
            });
        }

        client = await pool.connect();

        await client.query('BEGIN');

        const datasetResult = await client.query(
            `SELECT * FROM datasets
             WHERE dataset_id = $1`,
            [id]
        );

        const dataset = datasetResult.rows[0];

        const versionsResult = await client.query(
            `SELECT version_number
             FROM dataset_versions
             WHERE dataset_id = $1
             ORDER BY version_number DESC
             LIMIT 1`,
            [id]
        );

        let nextVersion = 1;

        if (versionsResult.rows.length === 0) {
            await client.query(
                `INSERT INTO dataset_versions
                 (dataset_id, version_number, file_name,
                  file_path, uploaded_by, change_description)
                 VALUES ($1, 1, $2, $3, $4, $5)`,
                [
                    id,
                    dataset.file_name,
                    dataset.file_path,
                    dataset.uploaded_by,
                    'Initial version (existing dataset)'
                ]
            );

            nextVersion = 2;

        } else {
            nextVersion =
                Number(versionsResult.rows[0].version_number) + 1;
        }

        const file = req.file;

        await client.query(
            `INSERT INTO dataset_versions
             (dataset_id, version_number, file_name,
              file_path, uploaded_by, change_description)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
                id,
                nextVersion,
                file.originalname,
                file.filename,
                req.user.user_id,
                change_description || 'New dataset version'
            ]
        );

        await client.query(
            `UPDATE datasets
             SET file_name = $1,
                 file_path = $2,
                 file_type = $3,
                 file_size = $4,
                 uploaded_by = $5,
                 updated_at = NOW()
             WHERE dataset_id = $6`,
            [
                file.originalname,
                file.filename,
                file.originalname.split('.').pop().toLowerCase(),
                file.size,
                req.user.user_id,
                id
            ]
        );

        await client.query(
            `INSERT INTO activity_logs
             (user_id, action, entity_type, entity_id, details)
             VALUES ($1, $2, $3, $4, $5)`,
            [
                req.user.user_id,
                'DATASET_VERSION_UPLOADED',
                'dataset',
                Number(id),
                `Uploaded version ${nextVersion} for dataset: ${dataset.dataset_name}`
            ]
        );

        await client.query('COMMIT');

        res.status(201).json({
            message: 'New dataset version uploaded successfully!',
            version: nextVersion
        });

    } catch (error) {
        if (client) {
            await client.query('ROLLBACK').catch(() => {});
        }

        if (req.file) {
            await fs.unlink(req.file.path).catch(() => {});
        }

        console.error('Upload version error:', error.message);

        res.status(500).json({
            message: 'Could not upload dataset version.'
        });

    } finally {
        if (client) {
            client.release();
        }
    }
};

// Get dataset version history
const getDatasetVersions = async (req, res) => {
    try {
        const { id } = req.params;

        const access = await checkDatasetAccess(id, req.user);

        if (!access.exists) {
            return res.status(404).json({
                message: 'Dataset not found.'
            });
        }

        if (!access.allowed) {
            return res.status(403).json({
                message: 'Access denied. Approval is required to view version history.'
            });
        }

        const result = await pool.query(
            `SELECT
                version_id,
                dataset_id,
                version_number,
                file_name,
                uploaded_by,
                change_description,
                created_at
             FROM dataset_versions
             WHERE dataset_id = $1
             ORDER BY version_number DESC`,
            [id]
        );

        res.status(200).json({
            message: 'Version history retrieved successfully!',
            total: result.rows.length,
            versions: result.rows
        });

    } catch (error) {
        console.error('Version history error:', error.message);

        res.status(500).json({
            message: 'Unable to retrieve version history.'
        });
    }
};

// Preview CSV dataset
const previewDataset = async (req, res) => {
    try {
        const datasetId = req.params.id;

        const access = await checkDatasetAccess(datasetId, req.user);

        if (!access.exists) {
            return res.status(404).json({
                message: 'Dataset not found.'
            });
        }

        if (!access.allowed) {
            return res.status(403).json({
                message: 'Access denied. Approval is required to preview this dataset.'
            });
        }

        const result = await pool.query(
            'SELECT file_path, file_type FROM datasets WHERE dataset_id = $1',
            [datasetId]
        );

        const dataset = result.rows[0];

        if (dataset.file_type.toLowerCase() !== 'csv') {
            return res.status(400).json({
                message: 'Preview is currently available for CSV files only.'
            });
        }

        const filePath = getDatasetFilePath(dataset.file_path);
        const content = await fs.readFile(filePath, 'utf8');

        const lines = content
            .replace(/^\uFEFF/, '')
            .split(/\r?\n/)
            .filter(line => line.trim() !== '');

        const parseLine = (line) => {
            const values = [];
            let value = '';
            let insideQuotes = false;

            for (let i = 0; i < line.length; i++) {
                const char = line[i];

                if (char === '"' && insideQuotes && line[i + 1] === '"') {
                    value += '"';
                    i++;
                } else if (char === '"') {
                    insideQuotes = !insideQuotes;
                } else if (char === ',' && !insideQuotes) {
                    values.push(value);
                    value = '';
                } else {
                    value += char;
                }
            }

            values.push(value);
            return values;
        };

        if (lines.length === 0) {
            return res.json({
                message: 'Dataset is empty.',
                columns: [],
                rows: [],
                totalRows: 0
            });
        }

        const columns = parseLine(lines[0]);
        const allRows = lines.slice(1).map(parseLine);
        const rows = allRows.slice(0, 10);

        res.status(200).json({
            message: 'Dataset preview retrieved successfully!',
            columns,
            rows,
            totalRows: allRows.length,
            showing: rows.length
        });

    } catch (error) {
        console.error('Dataset preview error:', error.message);

        if (error.code === 'ENOENT') {
            return res.status(404).json({
                message: 'Uploaded file not found.'
            });
        }

        res.status(500).json({
            message: 'Could not preview this dataset.'
        });
    }
};

// Analyze CSV or Excel dataset
const analyzeDataset = async (req, res) => {
    try {
        const datasetId = req.params.id;

        const access = await checkDatasetAccess(datasetId, req.user);

        if (!access.exists) {
            return res.status(404).json({
                message: 'Dataset not found.'
            });
        }

        if (!access.allowed) {
            return res.status(403).json({
                message: 'Access denied. Approval is required to analyze this dataset.'
            });
        }

        const result = await pool.query(
            `SELECT dataset_name, file_name, file_path, file_type, file_size
             FROM datasets
             WHERE dataset_id = $1`,
            [datasetId]
        );

        const dataset = result.rows[0];
        const fileType = dataset.file_type.toLowerCase();

        if (!['csv', 'xlsx', 'xls'].includes(fileType)) {
            return res.status(400).json({
                message: 'Analysis supports CSV and Excel files only.'
            });
        }

        const filePath = getDatasetFilePath(dataset.file_path);

        await fs.access(filePath);

        const { columns, rows } = readDatasetFile(filePath, fileType);

        if (columns.length === 0) {
            return res.status(200).json({
                message: 'The dataset is empty or has no columns.',
                dataset: {
                    datasetId: Number(datasetId),
                    datasetName: dataset.dataset_name,
                    fileName: dataset.file_name,
                    fileType,
                    fileSize: Number(dataset.file_size)
                },
                summary: {
                    totalRows: 0,
                    totalColumns: 0,
                    duplicateRows: 0,
                    totalMissingValues: 0
                },
                columns: [],
                chartSuggestions: [],
                sampleRows: [],
                sampleRowsCount: 0,
                totalRowsAvailable: 0
            });
        }

        const analysis = generateDatasetAnalysis(columns, rows);

        res.status(200).json({
            message: 'Dataset analysis generated successfully!',
            dataset: {
                datasetId: Number(datasetId),
                datasetName: dataset.dataset_name,
                fileName: dataset.file_name,
                fileType,
                fileSize: Number(dataset.file_size)
            },
            ...analysis
        });

    } catch (error) {
        console.error('Dataset analysis error:', error.message);

        if (error.code === 'ENOENT') {
            return res.status(404).json({
                message: 'Uploaded file not found.'
            });
        }

        res.status(500).json({
            message: 'Could not analyze this dataset. Please check the file format.'
        });
    }
};

module.exports = {
    uploadDataset,
    getAllDatasets,
    getDatasetById,
    downloadDataset,
    getAllCategories,
    createCategory,
    uploadDatasetVersion,
    getDatasetVersions,
    previewDataset,
    analyzeDataset
};
