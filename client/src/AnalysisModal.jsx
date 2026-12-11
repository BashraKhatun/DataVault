
import { useMemo, useState } from 'react'
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    PieChart,
    Pie,
    Cell,
    LineChart,
    Line,
    ScatterChart,
    Scatter,
    ZAxis
} from 'recharts'

const chartColors = [
    '#6558df',
    '#3988d4',
    '#299968',
    '#e39a48',
    '#df6680',
    '#43a6a0',
    '#8b70c9',
    '#7d91aa'
]

function getValues(rows, columnName) {
    return (rows || [])
        .map((row) => row?.[columnName])
        .filter((value) => value !== null && value !== undefined && String(value).trim() !== '')
}

function getFrequencyData(values) {
    const counts = {}

    values.forEach((value) => {
        const label = String(value)
        counts[label] = (counts[label] || 0) + 1
    })

    return Object.entries(counts)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 12)
}

function getHistogramData(values) {
    const numbers = values.map(Number).filter(Number.isFinite)

    if (numbers.length === 0) return []

    const minimum = Math.min(...numbers)
    const maximum = Math.max(...numbers)

    if (minimum === maximum) {
        return [{ range: String(minimum), count: numbers.length }]
    }

    const binCount = Math.min(8, Math.max(4, Math.ceil(Math.sqrt(numbers.length))))
    const binSize = (maximum - minimum) / binCount

    const bins = Array.from({ length: binCount }, (_, index) => {
        const start = minimum + index * binSize
        const end = index === binCount - 1 ? maximum : start + binSize

        return {
            range: `${start.toFixed(1)}–${end.toFixed(1)}`,
            count: 0
        }
    })

    numbers.forEach((number) => {
        let index = Math.floor((number - minimum) / binSize)
        if (index >= binCount) index = binCount - 1
        bins[index].count += 1
    })

    return bins
}

function getChartData(rows, column, chartType) {
    const values = getValues(rows, column)

    if (chartType === 'histogram') {
        return getHistogramData(values)
    }

    if (chartType === 'line' || chartType === 'scatter') {
        return values
            .map((value, index) => ({
                index: index + 1,
                value: Number(value)
            }))
            .filter((item) => Number.isFinite(item.value))
            .slice(0, 500)
    }

    return getFrequencyData(values)
}

function formatNumber(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
        return '—'
    }

    return Number(value).toLocaleString(undefined, {
        maximumFractionDigits: 2
    })
}

function ChartView({ type, data }) {
    if (!data || data.length === 0) {
        return <p className="empty-text">No chart data available for this selection.</p>
    }

    if (type === 'pie') {
        return (
            <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                    <Pie
                        data={data}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={105}
                        label
                    >
                        {data.map((entry, index) => (
                            <Cell
                                key={`${entry.name}-${index}`}
                                fill={chartColors[index % chartColors.length]}
                            />
                        ))}
                    </Pie>
                    <Tooltip />
                </PieChart>
            </ResponsiveContainer>
        )
    }

    if (type === 'line') {
        return (
            <ResponsiveContainer width="100%" height={300}>
                <LineChart data={data}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="index" />
                    <YAxis />
                    <Tooltip />
                    <Line
                        type="monotone"
                        dataKey="value"
                        stroke="#6558df"
                        strokeWidth={2}
                        dot={false}
                    />
                </LineChart>
            </ResponsiveContainer>
        )
    }

    if (type === 'scatter') {
        return (
            <ResponsiveContainer width="100%" height={300}>
                <ScatterChart>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="index" name="Record" />
                    <YAxis dataKey="value" name="Value" />
                    <ZAxis range={[60, 60]} />
                    <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                    <Scatter data={data} fill="#6558df" />
                </ScatterChart>
            </ResponsiveContainer>
        )
    }

    const isHistogram = type === 'histogram'

    return (
        <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                    dataKey={isHistogram ? 'range' : 'name'}
                    interval={0}
                    angle={data.length > 6 ? -20 : 0}
                    textAnchor={data.length > 6 ? 'end' : 'middle'}
                    height={data.length > 6 ? 65 : 35}
                />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar
                    dataKey="count"
                    fill="#6558df"
                    radius={[5, 5, 0, 0]}
                />
            </BarChart>
        </ResponsiveContainer>
    )
}

function AnalysisModal({ analysis, onClose }) {
    const columns = analysis?.columns || []
    const sampleRows = analysis?.sampleRows || []
    const summary = analysis?.summary || {}

    const [selectedColumn, setSelectedColumn] = useState(
        columns[0]?.name || ''
    )
    const [selectedChartType, setSelectedChartType] = useState('bar')

    const selectedColumnInfo = columns.find(
        (column) => column.name === selectedColumn
    )

    const customChartData = useMemo(
        () => getChartData(sampleRows, selectedColumn, selectedChartType),
        [sampleRows, selectedColumn, selectedChartType]
    )

    function getAutomaticChartType(suggestion) {
        const column = columns.find(
            (item) => item.name === suggestion.column
        )

        if (suggestion.type === 'histogram') return 'histogram'

        if (suggestion.type === 'pie') return 'pie'

        return column?.dataType === 'Number' ? 'histogram' : 'bar'
    }

    function getAutomaticChartData(suggestion) {
        const type = getAutomaticChartType(suggestion)
        return getChartData(sampleRows, suggestion.column, type)
    }

    const numericColumns = columns.filter(
        (column) => column.dataType === 'Number'
    )

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                className="preview-modal analysis-modal"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="modal-heading">
                    <div>
                        <p className="eyebrow">DATA INSIGHTS</p>
                        <h2>{analysis?.dataset?.dataset_name || 'Dataset Analysis'}</h2>
                        <p className="muted">
                            Explore statistics, data quality and visualizations.
                        </p>
                    </div>

                    <button className="close-button" onClick={onClose}>
                        ✕ Close
                    </button>
                </div>

                <section className="analysis-summary-grid">
                    <div className="analysis-stat-card">
                        <span>▤</span>
                        <p>Total rows</p>
                        <h3>{formatNumber(summary.totalRows)}</h3>
                    </div>

                    <div className="analysis-stat-card">
                        <span>▦</span>
                        <p>Total columns</p>
                        <h3>{formatNumber(summary.totalColumns)}</h3>
                    </div>

                    <div className="analysis-stat-card">
                        <span>!</span>
                        <p>Missing values</p>
                        <h3>{formatNumber(summary.totalMissingValues)}</h3>
                    </div>

                    <div className="analysis-stat-card">
                        <span>⧉</span>
                        <p>Duplicate rows</p>
                        <h3>{formatNumber(summary.duplicateRows)}</h3>
                    </div>
                </section>

                <section className="analysis-section">
                    <div className="analysis-section-heading">
                        <div>
                            <p className="eyebrow">DATA STRUCTURE</p>
                            <h3>Column analysis</h3>
                        </div>
                    </div>

                    <div className="table-wrap">
                        <table>
                            <thead>
                            <tr>
                                <th>Column</th>
                                <th>Data type</th>
                                <th>Missing</th>
                                <th>Unique values</th>
                                <th>Mean</th>
                                <th>Median</th>
                                <th>Minimum</th>
                                <th>Maximum</th>
                                <th>Outliers</th>
                            </tr>
                            </thead>

                            <tbody>
                            {columns.map((column, index) => (
                                <tr key={`${column.name}-${index}`}>
                                    <td><strong>{column.name}</strong></td>
                                    <td>{column.dataType || '—'}</td>
                                    <td>{formatNumber(column.missingValues)}</td>
                                    <td>{formatNumber(column.uniqueValues)}</td>
                                    <td>{formatNumber(column.mean)}</td>
                                    <td>{formatNumber(column.median)}</td>
                                    <td>{formatNumber(column.min)}</td>
                                    <td>{formatNumber(column.max)}</td>
                                    <td>{formatNumber(column.outliers)}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>

                    {columns.length === 0 && (
                        <p className="empty-text">No column information is available.</p>
                    )}
                </section>

                <section className="analysis-section">
                    <div className="analysis-section-heading">
                        <div>
                            <p className="eyebrow">AUTOMATIC INSIGHTS</p>
                            <h3>Suggested visualizations</h3>
                            <p className="muted">
                                Charts are suggested based on the columns in your dataset.
                            </p>
                        </div>
                    </div>

                    <div className="analysis-chart-grid">
                        {(analysis?.chartSuggestions || []).map((suggestion, index) => {
                            const chartType = getAutomaticChartType(suggestion)
                            const chartData = getAutomaticChartData(suggestion)

                            return (
                                <div className="analysis-chart-card" key={`${suggestion.column}-${index}`}>
                                    <div className="analysis-chart-heading">
                                        <div>
                                            <h4>{suggestion.title || `${suggestion.column} chart`}</h4>
                                            <p>{suggestion.column} · {chartType}</p>
                                        </div>
                                        <span className="chart-tag">AUTO</span>
                                    </div>

                                    <ChartView type={chartType} data={chartData} />
                                </div>
                            )
                        })}
                    </div>

                    {(analysis?.chartSuggestions || []).length === 0 && (
                        <p className="empty-text">
                            No automatic chart suggestions are available for this dataset.
                        </p>
                    )}
                </section>

                <section className="analysis-section custom-chart-section">
                    <div className="analysis-section-heading">
                        <div>
                            <p className="eyebrow">BUILD YOUR OWN</p>
                            <h3>Custom chart</h3>
                            <p className="muted">
                                Select a column and chart type to create your own visualization.
                            </p>
                        </div>
                    </div>

                    <div className="custom-chart-controls">
                        <div>
                            <label>Select column</label>
                            <select
                                value={selectedColumn}
                                onChange={(event) => setSelectedColumn(event.target.value)}
                            >
                                {columns.map((column) => (
                                    <option key={column.name} value={column.name}>
                                        {column.name} ({column.dataType})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label>Chart type</label>
                            <select
                                value={selectedChartType}
                                onChange={(event) => setSelectedChartType(event.target.value)}
                            >
                                <option value="bar">Bar chart</option>
                                <option value="pie">Pie chart</option>
                                <option value="histogram">Histogram</option>
                                <option value="line" disabled={!selectedColumnInfo || selectedColumnInfo.dataType !== 'Number'}>
                                    Line chart (numeric)
                                </option>
                                <option value="scatter" disabled={!selectedColumnInfo || selectedColumnInfo.dataType !== 'Number'}>
                                    Scatter plot (numeric)
                                </option>
                            </select>
                        </div>
                    </div>

                    {selectedColumn && (
                        <div className="analysis-chart-card custom-chart-card">
                            <div className="analysis-chart-heading">
                                <div>
                                    <h4>{selectedColumn} · {selectedChartType}</h4>
                                    <p>Custom visualization</p>
                                </div>
                                <span className="chart-tag custom-tag">CUSTOM</span>
                            </div>

                            <ChartView
                                type={selectedChartType}
                                data={customChartData}
                            />
                        </div>
                    )}

                    {columns.length === 0 && (
                        <p className="empty-text">No columns are available for custom charts.</p>
                    )}

                    <p className="analysis-note">
                        Note: Charts use the sample records returned by the analysis API.
                    </p>
                </section>

                <div className="analysis-footer">
          <span>
            {numericColumns.length} numeric column(s) detected
          </span>
                    <button className="close-button" onClick={onClose}>
                        Close analysis
                    </button>
                </div>
            </div>
        </div>
    )
}

export default AnalysisModal
