
function WorkspaceNavigation({
                                 activePage,
                                 onNavigate,
                                 isAdmin,
                                 onLogout,
                                 userName
                             }) {
    const navigationItems = [
        { id: 'dashboard', label: 'Dashboard', icon: '▦' },
        { id: 'upload', label: 'Upload dataset', icon: '↑' },
        { id: 'library', label: 'Dataset library', icon: '▤' },
        { id: 'archived', label: 'Archived datasets', icon: '▣' },
        { id: 'comparison', label: 'Dataset comparison', icon: '⇄' }
    ]

    if (isAdmin) {
        navigationItems.push(
            { id: 'access-requests', label: 'Access requests', icon: '✓' },
            { id: 'activity-logs', label: 'Activity log', icon: '◷' }
        )
    }

    const displayName = userName || (isAdmin ? 'Administrator' : 'DataVault User')

    return (
        <aside className="sidebar">
            <div className="sidebar-brand">
                <div className="brand-mark small">D</div>
                <span>DataVault</span>
            </div>

            <p className="sidebar-label">WORKSPACE</p>

            <nav className="workspace-navigation">
                {navigationItems.map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        className={`nav-link ${activePage === item.id ? 'active' : ''}`}
                        onClick={() => onNavigate(item.id)}
                    >
                        <span className="nav-icon">{item.icon}</span>
                        <span>{item.label}</span>
                    </button>
                ))}
            </nav>

            <div className="sidebar-bottom">
                <div className="user-avatar">
                    {displayName.charAt(0).toUpperCase()}
                </div>

                <div className="user-info">
                    <strong title={displayName}>{displayName}</strong>
                    <span>{isAdmin ? 'Admin account' : 'User account'}</span>
                </div>

                <button
                    className="logout-button"
                    onClick={onLogout}
                    title="Logout"
                    type="button"
                >
                    ↪
                </button>
            </div>
        </aside>
    )
}

export default WorkspaceNavigation
