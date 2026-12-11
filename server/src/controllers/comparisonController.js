
const pool = require('../config/db');
const fs = require('fs').promises;
const path = require('path');
const XLSX = require('xlsx');

// Check whether the user can access a dataset
const checkDatasetAccess = async (dataset, user) => {
    const isOwner =
        Number(dataset.uploaded_by) === Number(user.user_id);

    if (user.role === 'admin' || isOwner) {
        return true;
    }

    const result = await pool.query(
        `SELECT EXISTS (
            SELECT 1
            FROM access_requests
            WHERE dataset_id = $1
              AND user_id = $2
              AND status = 'approved'
        ) AS has_access`,
        [dataset.dataset_id, user.user_id]
    );

    return result.rows[0].has_access === true;
};

// Read a dataset file
const readDataset = (filePath) => {
    const workbook = XLSX.readFile(filePath, {
        cellDates: true,
        raw: false
    });

    if (!workbook.SheetNames.length) {
        return { columns: [], rows: [] };
    }

    const worksheet = workbook.Sheets[workbook.SheetNames[0]];

    const data = XLSX.utils.sheet_to_json(worksheet, {
        header: 1,
        defval: '',
        raw: false,
        blankrows: false
    });

    if (!data.length) {
        return { columns: [], rows: [] };
    }

    const usedHeaders = new Set();

    const columns = data[0].map((header, index) => {
        const original = String(header || '').trim() ||
            `Column ${index + 1}`;

        let name = original;
        let count = 2;

        while (usedHeaders.has(name)) {
            name = `${original}_${count}`;
            count++;
        }

        usedHeaders.add(name);
        return name;
    });

    const rows = data.slice(1).map((row) => {
        const record = {};

        columns.forEach((column, index) => {
            record[column] = row[index] ?? '';
        });

        return record;
    });

    return { columns, rows };
};

// Calculate basic dataset statistics
const getDatasetSummary = (columns, rows) => {
    let missingValues = 0;
    let duplicateRows = 0;

    const seenRows = new Set();

    rows.forEach((row) => {
        columns.forEach((column) => {
            const value = row[column];

            if (
                value === null ||
                value === undefined ||
                String(value).trim() === ''
            ) {
                missingValues++;
            }
        });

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
        totalRows: rows.length,
        totalColumns: columns.length,
        missingValues,
        duplicateRows
    };
};

// Convert a value to a number when possible
const toNumber = (value) => {
    if (
        value === null ||
        value === undefined ||
        String(value).trim() === ''
    ) {
        return null;
    }

    const number = Number(String(value).replace(/,/g, '').trim());

    return Number.isFinite(number) ? number : null;
};

// Compare numeric values in matching columns
const compareNumericColumns = (
    commonColumns,
    firstData,
    secondData
) => {
    const comparisons = [];

    commonColumns.forEach((column) => {
        const valuesA = firstData.rows
            .map((row) => toNumber(row[column]))
            .filter((value) => value !== null);

        const valuesB = secondData.rows
            .map((row) => toNumber(row[column]))
            .filter((value) => value !== null);

        // Compare only when both datasets have numeric values
        if (!valuesA.length || !valuesB.length) {
            return;
        }

        const meanA =
            valuesA.reduce((sum, value) => sum + value, 0) /
            valuesA.length;

        const meanB =
            valuesB.reduce((sum, value) => sum + value, 0) /
            valuesB.length;

        comparisons.push({
            column,
            datasetA: {
                numericValues: valuesA.length,
                mean: Number(meanA.toFixed(2)),
                minimum: Math.min(...valuesA),
                maximum: Math.max(...valuesA)
            },
            datasetB: {
                numericValues: valuesB.length,
                mean: Number(meanB.toFixed(2)),
                minimum: Math.min(...valuesB),
                maximum: Math.max(...valuesB)
            },
            meanDifference: Number((meanB - meanA).toFixed(2))
        });
    });

    return comparisons;
};

// Compare two different datasets
const compareDatasets = async (req, res) => {
    try {
        const firstId = Number(req.query.datasetA);
        const secondId = Number(req.query.datasetB);

        if (
            !Number.isInteger(firstId) ||
            !Number.isInteger(secondId) ||
            firstId <= 0 ||
            secondId <= 0
        ) {
            return res.status(400).json({
                message: 'Please provide two valid dataset IDs.'
            });
        }

        if (firstId === secondId) {
            return res.status(400).json({
                message: 'Please select two different datasets.'
            });
        }

        // Retrieve both datasets

        const result = await pool.query(
            `SELECT
                 dataset_id,
                 dataset_name,
                 file_name,
                 file_path,
                 file_type,
                 file_size,
                 uploaded_by
             FROM datasets
             WHERE dataset_id = ANY($1::int[])
               AND archived_at IS NULL`,
            [[firstId, secondId]]
        );


        const datasets = result.rows;

        const datasetA = datasets.find(
            (dataset) => Number(dataset.dataset_id) === firstId
        );

        const datasetB = datasets.find(
            (dataset) => Number(dataset.dataset_id) === secondId
        );

        if (!datasetA || !datasetB) {
            return res.status(404).json({
                message: 'One or both datasets were not found.'
            });
        }

        // Verify access to BOTH datasets before reading either file
        const accessA = await checkDatasetAccess(datasetA, req.user);
        const accessB = await checkDatasetAccess(datasetB, req.user);

        if (!accessA || !accessB) {
            return res.status(403).json({
                message: 'Access denied. You need ownership or approved access to both datasets before comparing them.'
            });
        }

        const supportedTypes = ['csv', 'xlsx', 'xls'];

        if (
            !supportedTypes.includes(datasetA.file_type.toLowerCase()) ||
            !supportedTypes.includes(datasetB.file_type.toLowerCase())
        ) {
            return res.status(400).json({
                message: 'Comparison supports CSV and Excel files only.'
            });
        }

        // Read files from the uploads folder
        const filePathA = path.join(
            __dirname,
            '../../uploads',
            path.basename(datasetA.file_path)
        );

        const filePathB = path.join(
            __dirname,
            '../../uploads',
            path.basename(datasetB.file_path)
        );

        await Promise.all([
            fs.access(filePathA),
            fs.access(filePathB)
        ]);

        const dataA = readDataset(filePathA);
        const dataB = readDataset(filePathB);

        // Find matching and different columns
        const commonColumns = dataA.columns.filter(
            (column) => dataB.columns.includes(column)
        );

        const onlyInA = dataA.columns.filter(
            (column) => !dataB.columns.includes(column)
        );

        const onlyInB = dataB.columns.filter(
            (column) => !dataA.columns.includes(column)
        );

        const summaryA = getDatasetSummary(
            dataA.columns,
            dataA.rows
        );

        const summaryB = getDatasetSummary(
            dataB.columns,
            dataB.rows
        );

        const numericComparisons = compareNumericColumns(
            commonColumns,
            dataA,
            dataB
        );

        return res.status(200).json({
            message: 'Datasets compared successfully!',

            datasetA: {
                datasetId: firstId,
                datasetName: datasetA.dataset_name,
                fileName: datasetA.file_name,
                fileType: datasetA.file_type,
                summary: summaryA
            },

            datasetB: {
                datasetId: secondId,
                datasetName: datasetB.dataset_name,
                fileName: datasetB.file_name,
                fileType: datasetB.file_type,
                summary: summaryB
            },

            columnComparison: {
                commonColumns,
                onlyInA,
                onlyInB,
                commonColumnCount: commonColumns.length
            },

            numericComparisons
        });

    } catch (error) {
        console.error('Dataset comparison error:', error.message);

        if (error.code === 'ENOENT') {
            return res.status(404).json({
                message: 'One of the uploaded dataset files could not be found.'
            });
        }

        return res.status(500).json({
            message: 'Could not compare the selected datasets.'
        });
    }
};

module.exports = {
    compareDatasets
};
