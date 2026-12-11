
const express = require('express');
const router = express.Router();

const authenticateToken = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

const {
    uploadDataset,
    getAllDatasets,
    getDatasetById,
    downloadDataset,
    getAllCategories,
    createCategory,
    previewDataset,
    uploadDatasetVersion,
    getDatasetVersions,
    analyzeDataset
} = require('../controllers/datasetController');

const {
    compareDatasets
} = require('../controllers/comparisonController');

const {
    archiveDataset,
    getArchivedDatasets,
    restoreDataset
} = require('../controllers/archiveController');

// Dataset upload
router.post(
    '/upload',
    authenticateToken,
    upload.single('file'),
    uploadDataset
);

// Get all archived datasets
router.get('/archived', authenticateToken, getArchivedDatasets);

// Archive a dataset
router.patch('/:id/archive', authenticateToken, archiveDataset);

// Restore an archived dataset
router.patch('/:id/restore', authenticateToken, restoreDataset);

// Get all active datasets
router.get('/', authenticateToken, getAllDatasets);

// Get all categories
router.get('/categories', authenticateToken, getAllCategories);

// Create category
router.post('/categories', authenticateToken, createCategory);

// Compare two different datasets
router.get('/compare', authenticateToken, compareDatasets);

// Upload a new dataset version
router.post(
    '/:id/versions',
    authenticateToken,
    upload.single('file'),
    uploadDatasetVersion
);

// Get dataset version history
router.get('/:id/versions', authenticateToken, getDatasetVersions);

// Preview dataset
router.get('/:id/preview', authenticateToken, previewDataset);

// Analyze dataset
router.get('/:id/analysis', authenticateToken, analyzeDataset);

// Download dataset
router.get('/:id/download', authenticateToken, downloadDataset);

// Get individual dataset
router.get('/:id', authenticateToken, getDatasetById);

module.exports = router;
