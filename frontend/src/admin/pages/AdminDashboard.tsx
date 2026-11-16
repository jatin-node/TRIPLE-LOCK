
import {
  Activity,
  AlertTriangle,
  Bell,
  ChevronDown,
  Clock,
  LayoutDashboard,
  Monitor,
  Search,
  Shield,
  ShieldAlert,
  Users,
} from 'lucide-react'

import '../styles/admin.css'

const statistics = [
  {
    title: 'Total Users',
    value: '—',
    note: 'Awaiting admin API',
    icon: Users,
    trend: null,
  },
  {
    title: 'Active Sessions',
    value: '—',
    note: 'Awaiting session API',
    icon: Activity,
    trend: null,
  },
  {
    title: 'Registered Devices',
    value: '—',
    note: 'Awaiting device API',
    icon: Monitor,
    trend: null,
  },
  {
    title: 'Security Alerts',
    value: '—',
    note: 'Awaiting security API',
    icon: ShieldAlert,
    trend: null,
  },
]

const navigation = [
  { label: 'Dashboard', icon: LayoutDashboard, active: true },
  { label: 'User Management', icon: Users, active: false },
  { label: 'Device Management', icon: Monitor, active: false },
  { label: 'Security Events', icon: ShieldAlert, active: false },
]

function AdminDashboard() {
  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <div className="admin-brand-icon">
            <Shield size={23} />
          </div>

          <div>
            <h2>TRIPLE-LOCK</h2>
            <span>ADMIN CONSOLE</span>
          </div>
        </div>

        <div className="admin-nav-heading">
          WORKSPACE
        </div>

        <nav className="admin-navigation">
          {navigation.map((item) => {
            const Icon = item.icon

            return (
              <button
                key={item.label}
                className={`admin-nav-item ${
                  item.active ? 'active' : ''
                }`}
                type="button"
                disabled={!item.active}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-avatar">A</div>

          <div className="admin-profile">
            <strong>Administrator</strong>
            <span>Admin account</span>
          </div>

          <ChevronDown size={16} />
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <span className="admin-breadcrumb">
              Workspace / Dashboard
            </span>
            <h1>Dashboard</h1>
          </div>

          <div className="admin-top-actions">
            <button
              className="admin-icon-button"
              type="button"
              aria-label="Search"
              disabled
            >
              <Search size={19} />
            </button>

            <button
              className="admin-icon-button"
              type="button"
              aria-label="Notifications"
              disabled
            >
              <Bell size={19} />
            </button>
          </div>
        </header>

        <section className="admin-welcome">
          <div>
            <p className="admin-eyebrow">
              SECURITY OVERVIEW
            </p>

            <h2>Welcome to your Admin Console</h2>

            <p>
              Monitor accounts, registered devices and
              security activity from one place.
            </p>
          </div>

          <div className="admin-welcome-icon">
            <Shield size={42} />
          </div>
        </section>

        <section className="admin-section">
          <div className="admin-section-heading">
            <div>
              <h2>Overview</h2>
              <p>Your platform statistics</p>
            </div>

            <span className="admin-data-status">
              <span />
              Waiting for API integration
            </span>
          </div>

          <div className="admin-stat-grid">
            {statistics.map((stat) => {
              const Icon = stat.icon

              return (
                <article
                  className="admin-stat-card"
                  key={stat.title}
                >
                  <div className="admin-stat-top">
                    <span>{stat.title}</span>

                    <div className="admin-stat-icon">
                      <Icon size={20} />
                    </div>
                  </div>

                  <strong className="admin-stat-value">
                    {stat.value}
                  </strong>

                  <span className="admin-stat-note">
                    {stat.note}
                  </span>
                </article>
              )
            })}
          </div>
        </section>

        <section className="admin-content-grid">
          <article className="admin-panel admin-activity-panel">
            <div className="admin-panel-heading">
              <div>
                <h2>Recent Security Activity</h2>
                <p>Latest events recorded by the platform</p>
              </div>

              <button
                className="admin-text-button"
                type="button"
                disabled
              >
                View all
              </button>
            </div>

            <div className="admin-empty-state">
              <div className="admin-empty-icon">
                <Activity size={25} />
              </div>

              <h3>No activity loaded yet</h3>

              <p>
                Security events will appear here once
                the security monitoring API is integrated.
              </p>
            </div>
          </article>

          <article className="admin-panel admin-health-panel">
            <div className="admin-panel-heading">
              <div>
                <h2>Security Status</h2>
                <p>Platform monitoring overview</p>
              </div>
            </div>

            <div className="admin-health-item">
              <div className="admin-health-icon">
                <Shield size={19} />
              </div>

              <div>
                <strong>Authentication</strong>
                <span>Integration pending</span>
              </div>
            </div>

            <div className="admin-health-item">
              <div className="admin-health-icon">
                <Monitor size={19} />
              </div>

              <div>
                <strong>Device Monitoring</strong>
                <span>Integration pending</span>
              </div>
            </div>

            <div className="admin-health-item">
              <div className="admin-health-icon warning">
                <AlertTriangle size={19} />
              </div>

              <div>
                <strong>Security Events</strong>
                <span>Integration pending</span>
              </div>
            </div>

            <div className="admin-health-footer">
              <Clock size={15} />
              Live monitoring will be connected later
            </div>
          </article>
        </section>

        <footer className="admin-footer">
          <span>TRIPLE-LOCK Admin Console</span>
          <span>M5 Development · UI Preview</span>
        </footer>
      </main>
    </div>
  )
}

export default AdminDashboard
