
import { useState } from 'react'
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    Legend
} from 'recharts'

import './Comparison.css'

const API = 'http://localhost:5000/api'

function DatasetComparison({
                               datasets,
                               token,
                               userId,
                               isAdmin,
                               myRequests
                           }) {
    const [datasetA, setDatasetA] = useState('')
    const [datasetB, setDatasetB] = useState('')
    const [comparison, setComparison] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    const accessibleDatasets = datasets.filter((dataset) => {
        if (isAdmin) return true

        const isOwner =
            Number(dataset.uploaded_by) === Number(userId)

        const hasApprovedAccess = myRequests.some(
            (request) =>
                Number(request.dataset_id) === Number(dataset.dataset_id) &&
                request.status === 'approved'
        )

        return isOwner || hasApprovedAccess
    })

    async function compareDatasets(event) {
        event.preventDefault()

        setError('')
        setComparison(null)

        if (!datasetA || !datasetB) {
            setError('Please select both datasets.')
            return
        }

        if (datasetA === datasetB) {
            setError('Please select two different datasets.')
            return
        }

        setLoading(true)

        try {
            const response = await fetch(
                `${API}/datasets/compare?datasetA=${datasetA}&datasetB=${datasetB}`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            )

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.message || 'Comparison failed.')
            }

            setComparison(data)
        } catch (err) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    function toNumber(value) {
        const number = Number(value)
        return Number.isFinite(number) ? number : 0
    }

    function renderSummary(dataset) {
        return (
            <div className="comparison-summary">
                <h3>{dataset.datasetName}</h3>

                <div className="comparison-summary-grid">
                    <div className="comparison-stat">
                        <span>Rows</span>
                        <strong>{dataset.summary.totalRows}</strong>
                    </div>

                    <div className="comparison-stat">
                        <span>Columns</span>
                        <strong>{dataset.summary.totalColumns}</strong>
                    </div>

                    <div className="comparison-stat">
                        <span>Missing values</span>
                        <strong>{dataset.summary.missingValues}</strong>
                    </div>

                    <div className="comparison-stat">
                        <span>Duplicate rows</span>
                        <strong>{dataset.summary.duplicateRows}</strong>
                    </div>
                </div>
            </div>
        )
    }

    const structureChartData = comparison
        ? [
            {
                metric: 'Rows',
                first: toNumber(comparison.datasetA.summary.totalRows),
                second: toNumber(comparison.datasetB.summary.totalRows)
            },
            {
                metric: 'Columns',
                first: toNumber(comparison.datasetA.summary.totalColumns),
                second: toNumber(comparison.datasetB.summary.totalColumns)
            }
        ]
        : []

    const qualityChartData = comparison
        ? [
            {
                metric: 'Missing values',
                first: toNumber(comparison.datasetA.summary.missingValues),
                second: toNumber(comparison.datasetB.summary.missingValues)
            },
            {
                metric: 'Duplicate rows',
                first: toNumber(comparison.datasetA.summary.duplicateRows),
                second: toNumber(comparison.datasetB.summary.duplicateRows)
            }
        ]
        : []

    const averageChartData = comparison
        ? comparison.numericComparisons.map((item) => ({
            column: item.column,
            first: toNumber(item.datasetA.mean),
            second: toNumber(item.datasetB.mean)
        }))
        : []

    return (
        <section className="panel library-panel" id="dataset-comparison">
            <div className="library-heading">
                <div>
                    <p className="eyebrow">DATA INSIGHTS</p>
                    <h2>Dataset comparison</h2>
                    <p className="muted">
                        Compare dataset structure, quality and numeric values.
                    </p>
                </div>
            </div>

            <form
                className="comparison-form"
                onSubmit={compareDatasets}
            >
                <div className="comparison-selects">
                    <div>
                        <label>First dataset</label>
                        <select
                            value={datasetA}
                            onChange={(event) => setDatasetA(event.target.value)}
                            required
                        >
                            <option value="">Select dataset</option>

                            {accessibleDatasets.map((dataset) => (
                                <option
                                    key={dataset.dataset_id}
                                    value={dataset.dataset_id}
                                >
                                    {dataset.dataset_name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="comparison-versus">VS</div>

                    <div>
                        <label>Second dataset</label>
                        <select
                            value={datasetB}
                            onChange={(event) => setDatasetB(event.target.value)}
                            required
                        >
                            <option value="">Select dataset</option>

                            {accessibleDatasets.map((dataset) => (
                                <option
                                    key={dataset.dataset_id}
                                    value={dataset.dataset_id}
                                >
                                    {dataset.dataset_name}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                <button
                    className="primary-button"
                    type="submit"
                    disabled={loading || accessibleDatasets.length < 2}
                >
                    {loading ? 'Comparing datasets...' : 'Compare datasets'}
                </button>

                {accessibleDatasets.length < 2 && (
                    <p className="muted">
                        You need access to at least two datasets to compare them.
                    </p>
                )}
            </form>

            {error && <p className="alert error">{error}</p>}

            {comparison && (
                <div className="comparison-results">
                    <div className="comparison-result-heading">
                        <p className="eyebrow">COMPARISON RESULTS</p>
                        <h3>Dataset overview</h3>
                    </div>

                    <div className="comparison-dataset-grid">
                        {renderSummary(comparison.datasetA)}
                        {renderSummary(comparison.datasetB)}
                    </div>

                    <div className="comparison-section">
                        <h3>Visual comparison</h3>

                        <div className="comparison-chart-grid">
                            <div className="comparison-chart-card">
                                <h4>Dataset structure</h4>
                                <p className="muted">
                                    Number of rows and columns.
                                </p>

                                <ResponsiveContainer width="100%" height={280}>
                                    <BarChart data={structureChartData}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="metric" />
                                        <YAxis />
                                        <Tooltip />
                                        <Legend />
                                        <Bar
                                            dataKey="first"
                                            name={comparison.datasetA.datasetName}
                                            fill="#4f46e5"
                                        />
                                        <Bar
                                            dataKey="second"
                                            name={comparison.datasetB.datasetName}
                                            fill="#06b6d4"
                                        />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>

                            <div className="comparison-chart-card">
                                <h4>Data quality comparison</h4>
                                <p className="muted">
                                    Missing values and duplicate rows.
                                </p>

                                <ResponsiveContainer width="100%" height={280}>
                                    <BarChart data={qualityChartData}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="metric" />
                                        <YAxis />
                                        <Tooltip />
                                        <Legend />
                                        <Bar
                                            dataKey="first"
                                            name={comparison.datasetA.datasetName}
                                            fill="#f59e0b"
                                        />
                                        <Bar
                                            dataKey="second"
                                            name={comparison.datasetB.datasetName}
                                            fill="#10b981"
                                        />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="comparison-chart-card comparison-average-chart">
                            <h4>Average values of numeric columns</h4>
                            <p className="muted">
                                Compare the average of matching numeric columns.
                            </p>

                            {averageChartData.length > 0 ? (
                                <ResponsiveContainer width="100%" height={320}>
                                    <BarChart data={averageChartData}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis
                                            dataKey="column"
                                            interval={0}
                                            angle={-20}
                                            textAnchor="end"
                                            height={80}
                                        />
                                        <YAxis />
                                        <Tooltip />
                                        <Legend />
                                        <Bar
                                            dataKey="first"
                                            name={comparison.datasetA.datasetName}
                                            fill="#4f46e5"
                                        />
                                        <Bar
                                            dataKey="second"
                                            name={comparison.datasetB.datasetName}
                                            fill="#06b6d4"
                                        />
                                    </BarChart>
                                </ResponsiveContainer>
                            ) : (
                                <p className="muted">
                                    No matching numeric columns were found in both datasets.
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="comparison-section">
                        <h3>Column structure</h3>

                        <div className="comparison-column-grid">
                            <div>
                                <strong>Common columns</strong>
                                <p>
                                    {comparison.columnComparison.commonColumnCount}
                                </p>
                                {comparison.columnComparison.commonColumns.length > 0
                                    ? comparison.columnComparison.commonColumns.join(', ')
                                    : 'None'}
                            </div>

                            <div>
                                <strong>Only in first dataset</strong>
                                <p>
                                    {comparison.columnComparison.onlyInA.length}
                                </p>
                                {comparison.columnComparison.onlyInA.length > 0
                                    ? comparison.columnComparison.onlyInA.join(', ')
                                    : 'None'}
                            </div>

                            <div>
                                <strong>Only in second dataset</strong>
                                <p>
                                    {comparison.columnComparison.onlyInB.length}
                                </p>
                                {comparison.columnComparison.onlyInB.length > 0
                                    ? comparison.columnComparison.onlyInB.join(', ')
                                    : 'None'}
                            </div>
                        </div>
                    </div>

                    <div className="comparison-section">
                        <h3>Numeric column comparison</h3>

                        {comparison.numericComparisons.length > 0 ? (
                            <div className="table-wrap">
                                <table>
                                    <thead>
                                    <tr>
                                        <th>Column</th>
                                        <th>First average</th>
                                        <th>Second average</th>
                                        <th>Average difference</th>
                                        <th>First min–max</th>
                                        <th>Second min–max</th>
                                    </tr>
                                    </thead>

                                    <tbody>
                                    {comparison.numericComparisons.map((item) => (
                                        <tr key={item.column}>
                                            <td>
                                                <strong>{item.column}</strong>
                                            </td>
                                            <td>{item.datasetA.mean}</td>
                                            <td>{item.datasetB.mean}</td>
                                            <td>{item.meanDifference}</td>
                                            <td>
                                                {item.datasetA.minimum} – {item.datasetA.maximum}
                                            </td>
                                            <td>
                                                {item.datasetB.minimum} – {item.datasetB.maximum}
                                            </td>
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p className="muted">
                                No matching numeric columns were found in both datasets.
                            </p>
                        )}
                    </div>
                </div>
            )}
        </section>
    )
}

export default DatasetComparison
