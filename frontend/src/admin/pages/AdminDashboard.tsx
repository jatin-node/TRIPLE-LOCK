
import {
  Activity,
  AlertTriangle,
  Clock,
  LayoutDashboard,
  Monitor,
  Shield,
  ShieldAlert,
  Users,
} from 'lucide-react';

import '../styles/admin.css';

const statistics = [
  {
    title: 'Total Users',
    value: '8',
    note: 'Sample registered accounts',
    icon: Users,
  },
  {
    title: 'Active Sessions',
    value: '6',
    note: 'Illustrative active sessions',
    icon: Activity,
  },
  {
    title: 'Registered Devices',
    value: '8',
    note: 'Sample registered devices',
    icon: Monitor,
  },
  {
    title: 'Security Alerts',
    value: '3',
    note: '2 high · 1 critical',
    icon: ShieldAlert,
  },
];

const recentEvents = [
  {
    id: 1,
    title: 'Multiple failed login attempts',
    user: 'Rohan Mehta',
    severity: 'HIGH',
    time: '16 Nov 2026, 10:45',
  },
  {
    id: 2,
    title: 'New device registered',
    user: 'Aarav Sharma',
    severity: 'MEDIUM',
    time: '15 Nov 2026, 16:20',
  },
  {
    id: 3,
    title: 'WebAuthn authentication failed',
    user: 'Meera Joshi',
    severity: 'HIGH',
    time: '15 Nov 2026, 14:10',
  },
  {
    id: 4,
    title: 'Unusual session activity detected',
    user: 'Kabir Patel',
    severity: 'CRITICAL',
    time: '15 Nov 2026, 11:05',
  },
];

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
          <button
            className="admin-nav-item active"
            type="button"
          >
            <LayoutDashboard size={19} />
            <span>Dashboard</span>
          </button>

          <button
            className="admin-nav-item"
            type="button"
            disabled
          >
            <Users size={19} />
            <span>User Management</span>
          </button>

          <button
            className="admin-nav-item"
            type="button"
            disabled
          >
            <Monitor size={19} />
            <span>Device Management</span>
          </button>

          <button
            className="admin-nav-item"
            type="button"
            disabled
          >
            <ShieldAlert size={19} />
            <span>Security Events</span>
          </button>
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-avatar">A</div>

          <div className="admin-profile">
            <strong>Administrator</strong>
            <span>Admin account</span>
          </div>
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
              Sample data · Preview only
            </span>
          </div>

          <div className="admin-stat-grid">
            {statistics.map((stat) => {
              const Icon = stat.icon;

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
              );
            })}
          </div>
        </section>

        <section className="admin-content-grid">
          <article className="admin-panel admin-activity-panel">
            <div className="admin-panel-heading">
              <div>
                <h2>Recent Security Activity</h2>
                <p>Latest sample security events</p>
              </div>
            </div>

            {recentEvents.map((event) => (
              <div className="admin-health-item" key={event.id}>
                <div
                  className={`admin-health-icon ${
                    event.severity === 'CRITICAL'
                      ? 'warning'
                      : ''
                  }`}
                >
                  {event.severity === 'CRITICAL' ? (
                    <AlertTriangle size={19} />
                  ) : (
                    <Activity size={19} />
                  )}
                </div>

                <div>
                  <strong>{event.title}</strong>
                  <span>
                    {event.user} · {event.severity}
                  </span>
                  <span>{event.time}</span>
                </div>
              </div>
            ))}
          </article>

          <article className="admin-panel admin-health-panel">
            <div className="admin-panel-heading">
              <div>
                <h2>Security Status</h2>
                <p>Preview monitoring overview</p>
              </div>
            </div>

            <div className="admin-health-item">
              <div className="admin-health-icon">
                <Shield size={19} />
              </div>

              <div>
                <strong>Authentication</strong>
                <span>Preview data only</span>
              </div>
            </div>

            <div className="admin-health-item">
              <div className="admin-health-icon">
                <Monitor size={19} />
              </div>

              <div>
                <strong>Device Monitoring</strong>
                <span>8 sample devices</span>
              </div>
            </div>

            <div className="admin-health-item">
              <div className="admin-health-icon warning">
                <AlertTriangle size={19} />
              </div>

              <div>
                <strong>Security Alerts</strong>
                <span>3 sample alerts require review</span>
              </div>
            </div>

            <div className="admin-health-footer">
              <Clock size={15} />
              Live monitoring not connected
            </div>
          </article>
        </section>

        <footer className="admin-footer">
          <span>TRIPLE-LOCK Admin Console</span>
          <span>M5 Development · UI Preview</span>
        </footer>
      </main>
    </div>
  );
}

export default AdminDashboard;
