
import { useMemo, useState } from 'react';
import {
  Search,
  ShieldAlert,
  Monitor,
  Users,
  Laptop,
  Filter,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

import './AdminSecurityEvents.css';
import '../styles/admin.css';

type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

type EventType =
  | 'LOGIN'
  | 'MFA'
  | 'WEBAUTHN'
  | 'DEVICE'
  | 'SESSION';

type SecurityEvent = {
  id: number;
  description: string;
  user: string;
  email: string;
  eventType: EventType;
  severity: Severity;
  ipAddress: string;
  timestamp: string;
};

const sampleEvents: SecurityEvent[] = [
  {
    id: 1,
    description: 'Multiple failed login attempts',
    user: 'Rohan Mehta',
    email: 'rohan@example.test',
    eventType: 'LOGIN',
    severity: 'HIGH',
    ipAddress: '192.0.2.14',
    timestamp: '2026-11-16T10:45:00',
  },
  {
    id: 2,
    description: 'Successful multi-factor authentication',
    user: 'Priya Verma',
    email: 'priya@example.test',
    eventType: 'MFA',
    severity: 'LOW',
    ipAddress: '192.0.2.25',
    timestamp: '2026-11-16T09:30:00',
  },
  {
    id: 3,
    description: 'New device registered',
    user: 'Aarav Sharma',
    email: 'aarav@example.test',
    eventType: 'DEVICE',
    severity: 'MEDIUM',
    ipAddress: '192.0.2.36',
    timestamp: '2026-11-15T16:20:00',
  },
  {
    id: 4,
    description: 'WebAuthn authentication failed',
    user: 'Meera Joshi',
    email: 'meera@example.test',
    eventType: 'WEBAUTHN',
    severity: 'HIGH',
    ipAddress: '192.0.2.47',
    timestamp: '2026-11-15T14:10:00',
  },
  {
    id: 5,
    description: 'Unusual session activity detected',
    user: 'Kabir Patel',
    email: 'kabir@example.test',
    eventType: 'SESSION',
    severity: 'CRITICAL',
    ipAddress: '192.0.2.58',
    timestamp: '2026-11-15T11:05:00',
  },
  {
    id: 6,
    description: 'Successful user login',
    user: 'Ananya Singh',
    email: 'ananya@example.test',
    eventType: 'LOGIN',
    severity: 'LOW',
    ipAddress: '192.0.2.69',
    timestamp: '2026-11-14T18:40:00',
  },
  {
    id: 7,
    description: 'MFA verification failed',
    user: 'Ishita Gupta',
    email: 'ishita@example.test',
    eventType: 'MFA',
    severity: 'MEDIUM',
    ipAddress: '192.0.2.71',
    timestamp: '2026-11-14T13:25:00',
  },
  {
    id: 8,
    description: 'Device access revoked',
    user: 'Arjun Rao',
    email: 'arjun@example.test',
    eventType: 'DEVICE',
    severity: 'MEDIUM',
    ipAddress: '192.0.2.82',
    timestamp: '2026-11-13T08:15:00',
  },
];

const PAGE_SIZE = 5;

function formatDate(timestamp: string) {
  return new Date(timestamp).toLocaleString();
}

export default function AdminSecurityEvents() {
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('ALL');
  const [eventType, setEventType] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  const filteredEvents = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    return sampleEvents
      .filter((event) => {
        const matchesSearch =
          !searchTerm ||
          event.description.toLowerCase().includes(searchTerm) ||
          event.user.toLowerCase().includes(searchTerm) ||
          event.email.toLowerCase().includes(searchTerm) ||
          event.ipAddress.toLowerCase().includes(searchTerm);

        const matchesSeverity =
          severity === 'ALL' || event.severity === severity;

        const matchesType =
          eventType === 'ALL' || event.eventType === eventType;

        return matchesSearch && matchesSeverity && matchesType;
      })
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() -
          new Date(a.timestamp).getTime()
      );
  }, [search, severity, eventType]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredEvents.length / PAGE_SIZE)
  );

  const safePage = Math.min(currentPage, totalPages);

  const visibleEvents = filteredEvents.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const criticalCount = sampleEvents.filter(
    (event) => event.severity === 'CRITICAL'
  ).length;

  const highCount = sampleEvents.filter(
    (event) => event.severity === 'HIGH'
  ).length;

  const resetPage = () => setCurrentPage(1);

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
              <strong>{sampleEvents.length}</strong>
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
              Sample data
            </span>
          </div>

          <p>
            Development preview: these are fictional sample events,
            not live security records.
          </p>

          <div className="security-event-filters">
            <div className="security-search">
              <Search size={19} />
              <input
                type="text"
                placeholder="Search descriptions, users or IP addresses..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  resetPage();
                }}
              />
            </div>

            <select
              value={severity}
              onChange={(e) => {
                setSeverity(e.target.value);
                resetPage();
              }}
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
              onChange={(e) => {
                setEventType(e.target.value);
                resetPage();
              }}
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
                {visibleEvents.length > 0 ? (
                  visibleEvents.map((event) => (
                    <tr key={event.id}>
                      <td>{event.description}</td>
                      <td>
                        <div>{event.user}</div>
                        <small>{event.email}</small>
                      </td>
                      <td>{event.eventType}</td>
                      <td>
                        <span
                          className={`security-severity security-severity-${event.severity.toLowerCase()}`}
                        >
                          {event.severity}
                        </span>
                      </td>
                      <td>{event.ipAddress}</td>
                      <td>{formatDate(event.timestamp)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6}>
                      <div className="security-events-empty">
                        <div className="security-empty-icon">
                          <ShieldAlert size={29} />
                        </div>
                        <h3>No matching security events</h3>
                        <p>
                          Try changing your search or filter selections.
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="security-events-footer">
            <span>
              Showing {visibleEvents.length} of {filteredEvents.length} events
              {' '}| {highCount} high and {criticalCount} critical in sample data
            </span>

            <div>
              <button
                type="button"
                className="security-pagination-button"
                disabled={safePage === 1}
                onClick={() => setCurrentPage(safePage - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft size={18} />
              </button>

              <span>
                Page {safePage} of {totalPages}
              </span>

              <button
                type="button"
                className="security-pagination-button"
                disabled={safePage === totalPages}
                onClick={() => setCurrentPage(safePage + 1)}
                aria-label="Next page"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
