
import { useEffect, useState } from 'react'
import './App.css'
import AnalysisModal from './AnalysisModal.jsx'
import DatasetComparison from './DatasetComparison.jsx'
import WorkspaceNavigation from './WorkspaceNavigation.jsx'

const API = 'http://localhost:5000/api'

function getUserFromToken(token) {
  try {
    const payload = token.split('.')[1]
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(normalized))
  } catch {
    return null
  }
}

function App() {
  const [token, setToken] = useState(localStorage.getItem('datavault_token') || '')
  const [currentUser, setCurrentUser] = useState(() =>
      getUserFromToken(localStorage.getItem('datavault_token') || '')
  )

  const [activePage, setActivePage] = useState('dashboard')

  const [authMode, setAuthMode] = useState('login')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [datasets, setDatasets] = useState([])
  const [categories, setCategories] = useState([])
  const [accessRequests, setAccessRequests] = useState([])
  const [myRequests, setMyRequests] = useState([])
  const [activities, setActivities] = useState([])

  const [archivedDatasets, setArchivedDatasets] = useState([])

  const [currentTime, setCurrentTime] = useState(Date.now())

  const [search, setSearch] = useState('')

  const [selectedCategoryId, setSelectedCategoryId] = useState(null)

  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const [datasetName, setDatasetName] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [file, setFile] = useState(null)

  const [preview, setPreview] = useState(null)
  const [versionHistory, setVersionHistory] = useState(null)
  const [analysis, setAnalysis] = useState(null)

  const [showCategoryForm, setShowCategoryForm] = useState(false)
  const [newCategory, setNewCategory] = useState('')

  // Access request form
  const [selectedDataset, setSelectedDataset] = useState(null)
  const [requestMessage, setRequestMessage] = useState('')

  const isAdmin = currentUser?.role === 'admin'
  const userId = Number(currentUser?.user_id)

  const pageTitles = {
    dashboard: 'Dashboard',
    upload: 'Upload dataset',
    library: 'Dataset library',
    archived: 'Archived datasets',
    comparison: 'Dataset comparison',
    'access-requests': 'Access requests',
    'activity-logs': 'Activity log'
  }

  const pageDescriptions = {
    dashboard: 'Your DataVault workspace overview.',
    upload: 'Add new datasets to your repository.',
    library: 'Browse, manage and access your datasets.',
    archived: 'Manage archived datasets and restore them before permanent deletion.',
    comparison: 'Compare datasets and explore differences.',
    'access-requests': 'Review and manage dataset access permissions.',
    'activity-logs': 'Monitor activities across your DataVault workspace.'
  }

  const pageTitle = pageTitles[activePage] || 'Dashboard'

  function navigateTo(page) {
    if (
        ['access-requests', 'activity-logs'].includes(page) &&
        !isAdmin
    ) {
      return
    }

    setActivePage(page)
    setMessage('')
    setError('')
  }

  async function login(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setLoading(true)

    try {
      const response = await fetch(`${API}/users/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Login failed')
      }

      localStorage.setItem('datavault_token', data.token)

      // Use the user object returned by the backend.
      // This includes the actual full name from the database.
      setCurrentUser(data.user || getUserFromToken(data.token))

      setToken(data.token)
      setActivePage('dashboard')
      setMessage('Welcome to DataVault!')
      setPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function register(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (!fullName.trim()) {
      setError('Please enter your full name.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    if (password.length < 8) {
      setError('Password must contain at least 8 characters.')
      return
    }

    setLoading(true)

    try {
      const response = await fetch(`${API}/users/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          password
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Registration failed')
      }

      setMessage('Account created successfully! You can now sign in.')
      setAuthMode('login')
      setFullName('')
      setEmail('')
      setPassword('')
      setConfirmPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function loadDashboard() {
    try {
      const headers = { Authorization: `Bearer ${token}` }

      const [datasetResponse, categoryResponse] = await Promise.all([
        fetch(`${API}/datasets`, { headers }),
        fetch(`${API}/datasets/categories`, { headers })
      ])

      if (
          datasetResponse.status === 401 ||
          datasetResponse.status === 403 ||
          categoryResponse.status === 401 ||
          categoryResponse.status === 403
      ) {
        logout()
        throw new Error('Your session expired. Please log in again.')
      }

      const datasetData = await datasetResponse.json()
      const categoryData = await categoryResponse.json()

      if (!datasetResponse.ok) {
        throw new Error(datasetData.message || 'Could not load datasets')
      }

      if (!categoryResponse.ok) {
        throw new Error(categoryData.message || 'Could not load categories')
      }

      setDatasets(datasetData.datasets || [])
      setCategories(categoryData.categories || [])
    } catch (err) {
      setError(err.message)
    }
  }

  const loadArchivedDatasets = async () => {
    if (!token) return

    try {
      const response = await fetch(`${API}/datasets/archived`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Failed to load archived datasets.')
      }

      setArchivedDatasets(data.datasets || [])
    } catch (error) {
      console.error('Error loading archived datasets:', error)
    }
  }


  const archiveDataset = async (dataset) => {
    const confirmed = window.confirm(
        `Are you sure you want to archive "${dataset.dataset_name}"? It will be permanently deleted after 30 days unless restored.`
    )

    if (!confirmed) return

    try {
      const response = await fetch(
          `${API}/datasets/${dataset.dataset_id}/archive`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Failed to archive dataset.')
      }

      setMessage('Dataset archived successfully.')
      setError('')

      await loadDashboard()
      await loadArchivedDatasets()

      if (isAdmin) {
        await loadActivityLogs()
      }
    } catch (error) {
      setError(error.message)
      setMessage('')
    }
  }

  const restoreDataset = async (dataset) => {
    const confirmed = window.confirm(
        `Are you sure you want to restore "${dataset.dataset_name}"?`
    )

    if (!confirmed) return

    try {
      const response = await fetch(
          `${API}/datasets/${dataset.dataset_id}/restore`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Failed to restore dataset.')
      }

      setMessage('Dataset restored successfully.')
      setError('')

      await loadDashboard()
      await loadArchivedDatasets()

      if (isAdmin) {
        await loadActivityLogs()
      }
    } catch (error) {
      setError(error.message)
      setMessage('')
    }
  }


  async function loadMyRequests() {
    if (isAdmin) return

    try {
      const response = await fetch(`${API}/access-requests/my-requests`, {
        headers: { Authorization: `Bearer ${token}` }
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Could not load your access requests')
      }

      setMyRequests(data.requests || [])
    } catch (err) {
      setError(err.message)
    }
  }

  async function loadAccessRequests() {
    if (!isAdmin) return

    try {
      const response = await fetch(`${API}/access-requests`, {
        headers: { Authorization: `Bearer ${token}` }
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Could not load access requests')
      }

      setAccessRequests(data.requests || [])
    } catch (err) {
      setError(err.message)
    }
  }

  async function loadActivityLogs() {
    if (!isAdmin) return

    try {
      const response = await fetch(`${API}/activities`, {
        headers: { Authorization: `Bearer ${token}` }
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Could not load activity logs')
      }

      setActivities(data.activities || [])
    } catch (err) {
      setError(err.message)
    }
  }

  useEffect(() => {
    if (token) {
      loadDashboard()

      loadArchivedDatasets()

      if (isAdmin) {
        loadAccessRequests()
        loadActivityLogs()
      } else {
        loadMyRequests()
      }
    }
  }, [token, currentUser?.role])

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now())
    }, 60000)

    return () => clearInterval(timer)
  }, [])

  function logout() {
    localStorage.removeItem('datavault_token')
    setToken('')
    setCurrentUser(null)
    setDatasets([])
    setCategories([])
    setAccessRequests([])
    setMyRequests([])
    setActivities([])
    setPreview(null)
    setVersionHistory(null)
    setAnalysis(null)
    setSelectedDataset(null)
    setRequestMessage('')
    setActivePage('dashboard')
    setMessage('')
    setError('')
    setAuthMode('login')
  }

  async function uploadDataset(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (!file) {
      setError('Please choose a CSV or Excel file.')
      return
    }

    const formData = new FormData()
    formData.append('dataset_name', datasetName)
    formData.append('description', description)
    formData.append('category_id', categoryId)
    formData.append('file', file)

    setLoading(true)

    try {
      const response = await fetch(`${API}/datasets/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Upload failed')
      }

      setMessage('Dataset uploaded successfully!')
      setDatasetName('')
      setDescription('')
      setCategoryId('')
      setFile(null)
      event.target.reset()

      await loadDashboard()

      if (isAdmin) {
        await loadActivityLogs()
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function addCategory(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    try {
      const response = await fetch(`${API}/datasets/categories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          category_name: newCategory,
          description: `${newCategory} datasets`
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Could not add category')
      }

      setNewCategory('')
      setShowCategoryForm(false)
      setMessage('Category added successfully!')
      await loadDashboard()
    } catch (err) {
      setError(err.message)
    }
  }

  // Open the custom access request form.
  function requestAccess(dataset) {
    setSelectedDataset(dataset)
    setRequestMessage('')
    setError('')
    setMessage('')
  }

  // Submit the user's own reason to the existing backend endpoint.
  async function submitAccessRequest(event) {
    event.preventDefault()

    if (!selectedDataset) return

    if (!requestMessage.trim()) {
      setError('Please enter a reason for requesting access.')
      return
    }

    setError('')
    setMessage('')
    setLoading(true)

    try {
      const response = await fetch(
          `${API}/access-requests/datasets/${selectedDataset.dataset_id}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
              request_message: requestMessage.trim()
            })
          }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Could not submit access request')
      }

      setMessage(
          `Access request submitted for "${selectedDataset.dataset_name}".`
      )

      setSelectedDataset(null)
      setRequestMessage('')

      await loadMyRequests()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function closeAccessRequestForm() {
    setSelectedDataset(null)
    setRequestMessage('')
    setError('')
  }

  async function reviewAccessRequest(requestId, status) {
    setError('')
    setMessage('')

    try {
      const response = await fetch(`${API}/access-requests/${requestId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Could not update access request')
      }

      setMessage(`Access request ${status} successfully!`)
      await loadAccessRequests()
      await loadActivityLogs()
    } catch (err) {
      setError(err.message)
    }
  }

  async function downloadDataset(dataset) {
    setError('')

    try {
      const response = await fetch(
          `${API}/datasets/${dataset.dataset_id}/download`,
          { headers: { Authorization: `Bearer ${token}` } }
      )

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.message || 'Download failed')
      }

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = dataset.file_name
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.message)
    }
  }

  async function previewDataset(dataset) {
    setError('')
    setPreview({ loading: true })

    try {
      const response = await fetch(
          `${API}/datasets/${dataset.dataset_id}/preview`,
          { headers: { Authorization: `Bearer ${token}` } }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Preview failed')
      }

      setPreview({
        ...data,
        datasetName: dataset.dataset_name
      })
    } catch (err) {
      setPreview(null)
      setError(err.message)
    }
  }

  async function loadVersionHistory(dataset) {
    setError('')
    setVersionHistory({ loading: true })

    try {
      const response = await fetch(
          `${API}/datasets/${dataset.dataset_id}/versions`,
          { headers: { Authorization: `Bearer ${token}` } }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Could not load version history')
      }

      setVersionHistory({
        ...data,
        datasetName: dataset.dataset_name
      })
    } catch (err) {
      setVersionHistory(null)
      setError(err.message)
    }
  }

  async function loadDatasetAnalysis(dataset) {
    setError('')
    setAnalysis({ loading: true })

    try {
      const response = await fetch(
          `${API}/datasets/${dataset.dataset_id}/analysis`,
          { headers: { Authorization: `Bearer ${token}` } }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Could not analyze dataset')
      }

      setAnalysis({
        ...data,
        dataset: {
          ...(data.dataset || {}),
          dataset_name: dataset.dataset_name
        }
      })
    } catch (err) {
      setAnalysis(null)
      setError(err.message)
    }
  }

  function getRequestStatus(datasetId) {
    const request = myRequests.find(
        (item) => Number(item.dataset_id) === Number(datasetId)
    )

    return request?.status || null
  }

  function getRemainingTime(purgeAt) {
    const difference = new Date(purgeAt).getTime() - currentTime

    if (difference <= 0) {
      return 'Deletion pending'
    }

    const totalMinutes = Math.floor(difference / (1000 * 60))
    const days = Math.floor(totalMinutes / (60 * 24))
    const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
    const minutes = totalMinutes % 60

    return `${days} days, ${hours} hours, ${minutes} minutes`
  }

  const filteredDatasets = datasets.filter((dataset) => {
    const matchesSearch =
        `${dataset.dataset_name} ${dataset.description || ''} ${dataset.file_name}`
            .toLowerCase()
            .includes(search.toLowerCase())

    const matchesCategory =
        selectedCategoryId === null ||
        Number(dataset.category_id) === Number(selectedCategoryId)

    return matchesSearch && matchesCategory
  })

  if (!token) {
    return (
        <main className="login-page">
          <section className="login-card">
            <div className="brand-mark">D</div>
            <p className="eyebrow">DATA MANAGEMENT PLATFORM</p>

            <h1>
              {authMode === 'login'
                  ? 'Welcome to DataVault'
                  : 'Create your account'}
            </h1>

            <p className="muted">
              {authMode === 'login'
                  ? 'Organize, manage and access your datasets in one place.'
                  : 'Join DataVault to organize and manage your datasets.'}
            </p>

            <form
                onSubmit={authMode === 'login' ? login : register}
                className="login-form"
            >
              {authMode === 'register' && (
                  <>
                    <label>Full name</label>
                    <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Enter your full name"
                        required
                    />
                  </>
              )}

              <label>Email address</label>
              <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  required
              />

              <label>Password</label>
              <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  minLength={8}
              />

              {authMode === 'register' && (
                  <>
                    <label>Confirm password</label>
                    <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        required
                        minLength={8}
                    />
                  </>
              )}

              <button className="primary-button" disabled={loading}>
                {loading
                    ? authMode === 'login'
                        ? 'Signing in...'
                        : 'Creating account...'
                    : authMode === 'login'
                        ? 'Sign in'
                        : 'Create account'}
              </button>
            </form>

            <p className="muted" style={{ textAlign: 'center', marginTop: '20px' }}>
              {authMode === 'login'
                  ? "Don't have an account? "
                  : 'Already have an account? '}

              <button
                  type="button"
                  className="preview-button"
                  disabled={loading}
                  onClick={() => {
                    setAuthMode(authMode === 'login' ? 'register' : 'login')
                    setError('')
                    setMessage('')
                    setPassword('')
                    setConfirmPassword('')
                  }}
              >
                {authMode === 'login' ? 'Sign up' : 'Sign in'}
              </button>
            </p>

            {message && <p className="alert success">{message}</p>}
            {error && <p className="alert error">{error}</p>}

            <p className="login-footer">
              DataVault · Dataset Repository System
            </p>
          </section>
        </main>
    )
  }

  return (
      <div className="app-shell">
        <WorkspaceNavigation
            activePage={activePage}
            onNavigate={navigateTo}
            isAdmin={isAdmin}
            onLogout={logout}
            userName={currentUser?.full_name}
        />

        <main className="main-content">
          <header className="topbar">
            <div>
              <p className="eyebrow">YOUR WORKSPACE</p>
              <h1>{pageTitle}</h1>
              <p className="muted">
                {pageDescriptions[activePage]} Signed in as{' '}
                <strong>
                  {currentUser?.full_name ||
                      (isAdmin ? 'Administrator' : 'Regular User')}
                </strong>.
              </p>
            </div>

            <button
                className="outline-button"
                onClick={() => {
                  loadDashboard()

                  if (isAdmin) {
                    loadAccessRequests()
                    loadActivityLogs()
                  } else {
                    loadMyRequests()
                  }
                }}
            >
              ↻ Refresh
            </button>
          </header>

          {message && <p className="alert success">{message}</p>}
          {error && <p className="alert error">{error}</p>}

          {activePage === 'dashboard' && (
              <>
                <section className="welcome-banner" id="dashboard">
                  <div>
                    <p className="eyebrow light">DATA REPOSITORY</p>
                    <h2>Your datasets, organized.</h2>
                    <p>Upload and manage your data files from one central workspace.</p>
                    <button
                        className="primary-button"
                        type="button"
                        onClick={() => navigateTo('upload')}
                    >
                      + Upload a dataset
                    </button>
                  </div>
                  <div className="banner-symbol">▤</div>
                </section>

                <section className="stats-grid">
                  <div className="stat-card">
                    <span className="stat-icon purple">▤</span>
                    <p>Total datasets</p>
                    <h2>{datasets.length}</h2>
                  </div>

                  <div className="stat-card">
                    <span className="stat-icon blue">▦</span>
                    <p>Categories</p>
                    <h2>{categories.length}</h2>
                  </div>

                  <div className="stat-card">
                    <span className="stat-icon green">✓</span>
                    <p>{isAdmin ? 'Pending requests' : 'My access requests'}</p>
                    <h2>
                      {isAdmin
                          ? accessRequests.filter((r) => r.status === 'pending').length
                          : myRequests.length}
                    </h2>
                  </div>
                </section>

                <section className="panel library-panel">
                  <div className="library-heading">
                    <div>
                      <p className="eyebrow">YOUR COLLECTION</p>
                      <h2>Recently available datasets</h2>
                      <p className="muted">
                        Your dataset collection at a glance.
                      </p>
                    </div>

                    <button
                        className="outline-button"
                        onClick={() => navigateTo('library')}
                    >
                      View dataset library →
                    </button>
                  </div>

                  <div className="table-wrap">
                    <table>
                      <thead>
                      <tr>
                        <th>Dataset</th>
                        <th>File type</th>
                        <th>Uploaded by</th>
                        <th>Date</th>
                      </tr>
                      </thead>
                      <tbody>
                      {datasets.slice(0, 5).map((dataset) => (
                          <tr key={dataset.dataset_id}>
                            <td>
                              <strong>{dataset.dataset_name}</strong>
                              <span className="table-description">
                            {dataset.description || 'No description'}
                          </span>
                            </td>
                            <td>
                              <span className="file-badge">{dataset.file_type}</span>
                            </td>
                            <td>{dataset.uploaded_by_name || 'User'}</td>
                            <td>
                              {dataset.created_at
                                  ? new Date(dataset.created_at).toLocaleDateString()
                                  : '—'}
                            </td>
                          </tr>
                      ))}
                      </tbody>
                    </table>

                    {datasets.length === 0 && (
                        <div className="empty-state">
                          <h3>Your repository is ready</h3>
                          <p>Upload your first dataset to get started.</p>
                          <button
                              className="primary-button"
                              onClick={() => navigateTo('upload')}
                          >
                            Upload dataset
                          </button>
                        </div>
                    )}
                  </div>
                </section>
              </>
          )}

          {activePage === 'upload' && (
              <section className="content-grid">
                <div className="panel upload-panel" id="upload">
                  <div className="panel-heading">
                    <div>
                      <p className="eyebrow">ADD TO YOUR REPOSITORY</p>
                      <h2>Upload a dataset</h2>
                    </div>
                    <span className="heading-icon">↑</span>
                  </div>

                  <form onSubmit={uploadDataset} className="upload-form">
                    <label>Dataset name</label>
                    <input
                        value={datasetName}
                        onChange={(e) => setDatasetName(e.target.value)}
                        placeholder="e.g. Student performance data"
                        required
                    />

                    <label>Description</label>
                    <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Briefly describe this dataset"
                        rows="3"
                    />

                    <label>Category</label>
                    <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                    >
                      <option value="">Select a category</option>
                      {categories.map((category) => (
                          <option
                              key={category.category_id}
                              value={category.category_id}
                          >
                            {category.category_name}
                          </option>
                      ))}
                    </select>

                    <label>Dataset file</label>
                    <input
                        type="file"
                        accept=".csv,.xlsx,.xls"
                        onChange={(e) => setFile(e.target.files[0])}
                        required
                    />

                    <p className="file-hint">
                      Supported formats: CSV, XLSX, XLS · Max 10 MB
                    </p>

                    <button className="primary-button" disabled={loading}>
                      {loading ? 'Uploading...' : '↑ Upload dataset'}
                    </button>
                  </form>
                </div>

                <div className="panel category-panel">
                  <div className="panel-heading">
                    <div>
                      <p className="eyebrow">ORGANIZATION</p>
                      <h2>Categories</h2>
                    </div>

                    <button
                        className="small-add-button"
                        onClick={() => setShowCategoryForm(!showCategoryForm)}
                    >
                      + Add
                    </button>
                  </div>

                  {showCategoryForm && (
                      <form onSubmit={addCategory} className="category-form">
                        <input
                            value={newCategory}
                            onChange={(e) => setNewCategory(e.target.value)}
                            placeholder="New category name"
                            required
                        />
                        <button className="primary-button">Save category</button>
                      </form>
                  )}

                  <div className="category-list">
                    {categories.map((category, index) => (
                        <div
                            className="category-item"
                            key={category.category_id}
                            onClick={() => {
                              setSelectedCategoryId(category.category_id)
                              setSearch('')
                              navigateTo('library')
                            }}
                        >
                          <span className={`category-icon color-${index % 4}`}>▦</span>
                          <span>{category.category_name}</span>
                          <span className="category-arrow">›</span>
                        </div>
                    ))}

                    {categories.length === 0 && (
                        <p className="empty-text">No categories available.</p>
                    )}
                  </div>
                </div>
              </section>
          )}

          {activePage === 'library' && (
              <section className="panel library-panel" id="library">
                <div className="library-heading">
                  <div>
                    <p className="eyebrow">YOUR COLLECTION</p>
                    <h2>Dataset library</h2>
                    <p className="muted">
                      Browse datasets and manage access permissions.
                    </p>
                  </div>

                  <input
                      className="search-input"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search datasets..."
                  />
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                    <tr>
                      <th>Dataset</th>
                      <th>File</th>
                      <th>Uploaded by</th>
                      <th>Date</th>
                      <th>Actions / Access status</th>
                    </tr>
                    </thead>

                    <tbody>
                    {filteredDatasets.map((dataset) => {
                      const isOwner = Number(dataset.uploaded_by) === userId
                      const status = getRequestStatus(dataset.dataset_id)
                      const canAccess = isAdmin || isOwner || status === 'approved'

                      return (
                          <tr key={dataset.dataset_id}>
                            <td>
                              <strong>{dataset.dataset_name}</strong>
                              <span className="table-description">
                            {dataset.description || 'No description'}
                          </span>
                            </td>

                            <td>
                              <span className="file-badge">{dataset.file_type}</span>
                            </td>

                            <td>{dataset.uploaded_by_name || 'User'}</td>

                            <td>
                              {dataset.created_at
                                  ? new Date(dataset.created_at).toLocaleDateString()
                                  : '—'}
                            </td>

                            <td>
                              <div className="table-actions">
                                {canAccess ? (
                                    <>
                                      <button
                                          className="preview-button"
                                          onClick={() => previewDataset(dataset)}
                                      >
                                        ◉ Preview
                                      </button>

                                      <button
                                          className="preview-button"
                                          onClick={() => loadVersionHistory(dataset)}
                                      >
                                        ↻ Versions
                                      </button>

                                      <button
                                          className="preview-button"
                                          onClick={() => downloadDataset(dataset)}
                                      >
                                        ↓ Download
                                      </button>

                                      <button
                                          className="analysis-button"
                                          onClick={() => loadDatasetAnalysis(dataset)}
                                      >
                                        ▥ Analyze
                                      </button>
                                    </>
                                ) : status === 'pending' ? (
                                    <span className="file-badge">Request pending</span>
                                ) : status === 'rejected' ? (
                                    <>
                                      <span className="file-badge">Request rejected</span>
                                      <button
                                          className="preview-button"
                                          onClick={() => requestAccess(dataset)}
                                      >
                                        Request again
                                      </button>
                                    </>
                                ) : (
                                    <button
                                        className="preview-button"
                                        onClick={() => requestAccess(dataset)}
                                    >
                                      Request access
                                    </button>
                                )}


                                {(isAdmin || Number(dataset.uploaded_by) === Number(currentUser?.user_id)) && (
                                    <button
                                        type="button"
                                        className="preview-button"
                                        onClick={() => archiveDataset(dataset)}
                                    >
                                      Archive
                                    </button>
                                )}

                              </div>
                            </td>
                          </tr>
                      )
                    })}
                    </tbody>
                  </table>

                  {filteredDatasets.length === 0 && (
                      <div className="empty-state">
                        <div>▤</div>
                        <h3>No datasets found</h3>
                        <p>Upload a dataset or try a different search.</p>
                      </div>
                  )}
                </div>
              </section>
          )}

          {activePage === 'comparison' && (
              <section className="panel library-panel" id="dataset-comparison">
                <DatasetComparison
                    datasets={datasets}
                    token={token}
                    userId={userId}
                    isAdmin={isAdmin}
                    myRequests={myRequests}
                />
              </section>
          )}


          {activePage === 'archived' && (
              <section className="panel library-panel">
                <div className="library-heading">
                  <div>
                    <p className="eyebrow">DATASET MANAGEMENT</p>
                    <h2>Archived datasets</h2>
                    <p className="muted">
                      Restore your datasets within 30 days before permanent deletion.
                    </p>
                  </div>

                  <button
                      className="outline-button"
                      onClick={loadArchivedDatasets}
                  >
                    ↻ Refresh
                  </button>
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                    <tr>
                      <th>Dataset</th>
                      <th>Uploaded by</th>
                      <th>Archived on</th>
                      <th>Deletion date</th>
                      <th>Time remaining</th>
                      <th>Action</th>
                    </tr>
                    </thead>

                    <tbody>
                    {archivedDatasets.map((dataset) => {
                      const expired =
                          new Date(dataset.purge_at).getTime() <= currentTime

                      return (
                          <tr key={dataset.dataset_id}>
                            <td>
                              <strong>{dataset.dataset_name}</strong>
                              <span className="table-description">
                                        {dataset.file_name || 'Dataset file'}
                                    </span>
                            </td>

                            <td>
                              {dataset.uploaded_by_name || 'User'}
                            </td>

                            <td>
                              {dataset.archived_at
                                  ? new Date(dataset.archived_at).toLocaleDateString()
                                  : '—'}
                            </td>

                            <td>
                              {dataset.purge_at
                                  ? new Date(dataset.purge_at).toLocaleDateString()
                                  : '—'}
                            </td>

                            <td>
                              {getRemainingTime(dataset.purge_at)}
                            </td>

                            <td>
                              <button
                                  type="button"
                                  className="preview-button"
                                  disabled={expired}
                                  onClick={() => restoreDataset(dataset)}
                              >
                                Restore
                              </button>
                            </td>
                          </tr>
                      )
                    })}
                    </tbody>
                  </table>

                  {archivedDatasets.length === 0 && (
                      <div className="empty-state">
                        <div>▤</div>
                        <h3>No archived datasets</h3>
                        <p>
                          Datasets you archive will appear here.
                        </p>
                      </div>
                  )}
                </div>
              </section>
          )}


          {activePage === 'access-requests' && isAdmin && (
              <section className="panel library-panel" id="access-requests">
                <div className="library-heading">
                  <div>
                    <p className="eyebrow">PERMISSIONS MANAGEMENT</p>
                    <h2>Dataset access requests</h2>
                    <p className="muted">
                      Review and manage requests submitted by users.
                    </p>
                  </div>

                  <button className="outline-button" onClick={loadAccessRequests}>
                    ↻ Refresh requests
                  </button>
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                    <tr>
                      <th>User</th>
                      <th>Dataset</th>
                      <th>Message</th>
                      <th>Requested date</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                    </thead>

                    <tbody>
                    {accessRequests.map((request) => (
                        <tr key={request.request_id}>
                          <td>
                            <strong>{request.full_name || 'Unknown user'}</strong>
                            <span className="table-description">
                          {request.email || 'No email available'}
                        </span>
                          </td>

                          <td>{request.dataset_name}</td>
                          <td>{request.request_message || 'No message provided'}</td>
                          <td>
                            {request.requested_at
                                ? new Date(request.requested_at).toLocaleDateString()
                                : '—'}
                          </td>
                          <td>{request.status}</td>

                          <td>
                            {request.status === 'pending' ? (
                                <div className="table-actions">
                                  <button
                                      className="preview-button"
                                      onClick={() =>
                                          reviewAccessRequest(request.request_id, 'approved')
                                      }
                                  >
                                    Approve
                                  </button>

                                  <button
                                      className="preview-button"
                                      onClick={() =>
                                          reviewAccessRequest(request.request_id, 'rejected')
                                      }
                                  >
                                    Reject
                                  </button>
                                </div>
                            ) : (
                                'Reviewed'
                            )}
                          </td>
                        </tr>
                    ))}
                    </tbody>
                  </table>

                  {accessRequests.length === 0 && (
                      <div className="empty-state">
                        <h3>No access requests</h3>
                        <p>Requests submitted by users will appear here.</p>
                      </div>
                  )}
                </div>
              </section>
          )}

          {activePage === 'activity-logs' && isAdmin && (
              <section className="panel library-panel" id="activity-logs">
                <div className="library-heading">
                  <div>
                    <p className="eyebrow">SYSTEM MONITORING</p>
                    <h2>Activity log</h2>
                    <p className="muted">
                      Track dataset and access-management activities.
                    </p>
                  </div>

                  <button className="outline-button" onClick={loadActivityLogs}>
                    ↻ Refresh activity
                  </button>
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                    <tr>
                      <th>User</th>
                      <th>Activity</th>
                      <th>Details</th>
                      <th>Date and time</th>
                    </tr>
                    </thead>

                    <tbody>
                    {activities.map((activity) => (
                        <tr key={activity.log_id}>
                          <td>
                            <strong>{activity.full_name || 'Unknown user'}</strong>
                            <span className="table-description">
                          {activity.email || 'No email available'}
                        </span>
                          </td>

                          <td>
                        <span className="file-badge">
                          {(activity.action || '').replace(/_/g, ' ')}
                        </span>
                          </td>

                          <td>{activity.details || '—'}</td>

                          <td>
                            {activity.created_at
                                ? new Date(activity.created_at).toLocaleString()
                                : '—'}
                          </td>
                        </tr>
                    ))}
                    </tbody>
                  </table>

                  {activities.length === 0 && (
                      <div className="empty-state">
                        <h3>No activity recorded yet</h3>
                        <p>
                          System activities will appear here when users perform actions.
                        </p>
                      </div>
                  )}
                </div>
              </section>
          )}

          {/* Custom access request modal */}
          {selectedDataset && (
              <div className="modal-overlay">
                <div className="preview-modal">
                  <div className="modal-heading">
                    <div>
                      <p className="eyebrow">ACCESS PERMISSION</p>
                      <h2>Request dataset access</h2>
                      <p className="muted">{selectedDataset.dataset_name}</p>
                    </div>

                    <button
                        type="button"
                        className="close-button"
                        onClick={closeAccessRequestForm}
                    >
                      ✕
                    </button>
                  </div>

                  <form onSubmit={submitAccessRequest} className="upload-form">
                    <label htmlFor="request-message">
                      Reason for requesting access
                    </label>

                    <textarea
                        id="request-message"
                        value={requestMessage}
                        onChange={(e) => setRequestMessage(e.target.value)}
                        placeholder="Explain why you need access to this dataset..."
                        rows="4"
                        maxLength={500}
                        required
                    />

                    <p className="file-hint">
                      Explain how you plan to use this dataset. Maximum 500 characters.
                    </p>

                    {error && <p className="alert error">{error}</p>}

                    <div className="table-actions">
                      <button
                          type="button"
                          className="outline-button"
                          onClick={closeAccessRequestForm}
                          disabled={loading}
                      >
                        Cancel
                      </button>

                      <button className="primary-button" disabled={loading}>
                        {loading ? 'Submitting...' : 'Submit request'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
          )}

          {preview && (
              <div className="modal-overlay">
                <div className="preview-modal">
                  <div className="modal-heading">
                    <div>
                      <p className="eyebrow">DATASET DETAILS</p>
                      <h2>{preview.loading ? 'Loading...' : preview.datasetName}</h2>
                    </div>

                    <button className="close-button" onClick={() => setPreview(null)}>
                      ✕
                    </button>
                  </div>

                  {!preview.loading && (
                      <>
                        <p className="muted">
                          Showing {preview.showing} of {preview.totalRows} records
                        </p>

                        <div className="table-wrap">
                          <table>
                            <thead>
                            <tr>
                              {preview.columns.map((column, index) => (
                                  <th key={index}>{column}</th>
                              ))}
                            </tr>
                            </thead>

                            <tbody>
                            {preview.rows.map((row, rowIndex) => (
                                <tr key={rowIndex}>
                                  {row.map((value, colIndex) => (
                                      <td key={colIndex}>{value}</td>
                                  ))}
                                </tr>
                            ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                  )}
                </div>
              </div>
          )}

          {versionHistory && (
              <div className="modal-overlay">
                <div className="preview-modal">
                  <div className="modal-heading">
                    <div>
                      <p className="eyebrow">VERSION HISTORY</p>
                      <h2>
                        {versionHistory.loading
                            ? 'Loading...'
                            : versionHistory.datasetName}
                      </h2>
                    </div>

                    <button
                        className="close-button"
                        onClick={() => setVersionHistory(null)}
                    >
                      ✕
                    </button>
                  </div>

                  {!versionHistory.loading && (
                      <div className="table-wrap">
                        <table>
                          <thead>
                          <tr>
                            <th>Version</th>
                            <th>File Name</th>
                            <th>Change Description</th>
                            <th>Uploaded Date</th>
                          </tr>
                          </thead>

                          <tbody>
                          {versionHistory.versions.map((version) => (
                              <tr key={version.version_id}>
                                <td>Version {version.version_number}</td>
                                <td>{version.file_name}</td>
                                <td>{version.change_description || '-'}</td>
                                <td>
                                  {new Date(version.created_at).toLocaleDateString()}
                                </td>
                              </tr>
                          ))}
                          </tbody>
                        </table>
                      </div>
                  )}
                </div>
              </div>
          )}

          {analysis && (
              <div className="modal-overlay">
                {analysis.loading ? (
                    <div className="preview-modal analysis-loading">
                      <p className="eyebrow">DATA INSIGHTS</p>
                      <h2>Analyzing dataset...</h2>
                      <p className="muted">
                        Calculating statistics and preparing visualizations. Please wait.
                      </p>
                    </div>
                ) : (
                    <AnalysisModal
                        analysis={analysis}
                        onClose={() => setAnalysis(null)}
                    />
                )}
              </div>
          )}

          <footer className="footer">
            DataVault · Dataset Repository &amp; Access Management System
          </footer>
        </main>
      </div>
  )
}

export default App
