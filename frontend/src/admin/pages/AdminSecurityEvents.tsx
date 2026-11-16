
import { useState } from 'react';
import {
  Search,
  ShieldAlert,
  Monitor,
  Users,
  Laptop,
  Filter,
} from 'lucide-react';

import './AdminSecurityEvents.css';
import '../styles/admin.css';

export default function AdminSecurityEvents() {
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('ALL');
  const [eventType, setEventType] = useState('ALL');

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <div className="admin-brand-icon">
            <Monitor size={23} />
          </div>
          <div>
            <h2>TRIPLE-LOCK</h2>
            <span>ADMIN CONSOLE</span>
          </div>
        </div>

        <p className="admin-nav-label">WORKSPACE</p>

        <nav className="admin-nav">
          <a href="/admin-preview.html">
            <Monitor size={19} />
            <span>Dashboard</span>
          </a>

          <a href="/admin-preview.html">
            <Users size={19} />
            <span>User Management</span>
          </a>

          <a href="/admin-preview.html">
            <Laptop size={19} />
            <span>Device Management</span>
          </a>

          <a className="active" href="/admin-preview.html">
            <Filter size={19} />
            <span>Security Events</span>
          </a>
        </nav>
      </aside>

      <main className="admin-main">
        <div className="admin-breadcrumb">
          Workspace / Security Events
        </div>

        <h1 className="admin-page-title">Security Events</h1>

        <section className="security-events-summary">
          <div>
            <h2>Security Event Monitor</h2>
            <p>
              Review authentication activity and investigate
              potentially suspicious events.
            </p>
          </div>

          <div className="security-events-total">
            <ShieldAlert size={27} />
            <div>
              <strong>—</strong>
              <span>Total events</span>
            </div>
          </div>
        </section>

        <section className="security-events-panel">
          <div className="security-events-heading">
            <div>
              <h2>Event Directory</h2>
              <p>Security events recorded by TRIPLE-LOCK</p>
            </div>

            <span className="security-api-status">
              <span className="security-status-dot" />
              API integration pending
            </span>
          </div>

          <div className="security-event-filters">
            <div className="security-search">
              <Search size={19} />
              <input
                type="text"
                placeholder="Search event descriptions or users..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              aria-label="Filter by severity"
            >
              <option value="ALL">All severities</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </select>

            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              aria-label="Filter by event type"
            >
              <option value="ALL">All event types</option>
              <option value="LOGIN">Login</option>
              <option value="MFA">MFA</option>
              <option value="WEBAUTHN">WebAuthn</option>
              <option value="DEVICE">Device</option>
              <option value="SESSION">Session</option>
            </select>
          </div>

          <div className="security-events-table-wrap">
            <table className="security-events-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>User</th>
                  <th>Event Type</th>
                  <th>Severity</th>
                  <th>IP Address</th>
                  <th>Timestamp</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td colSpan={6}>
                    <div className="security-events-empty">
                      <div className="security-empty-icon">
                        <ShieldAlert size={29} />
                      </div>
                      <h3>No security events loaded</h3>
                      <p>
                        Security activity will appear here when
                        the security monitoring API is available.
                      </p>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="security-events-footer">
            <span>Waiting for security event records</span>
            <span className="security-filter-note">
              Filters are ready for API integration
            </span>
          </div>
        </section>
      </main>
    </div>
  );
}
