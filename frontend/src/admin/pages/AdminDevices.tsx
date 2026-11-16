
import { useState } from 'react'
import {
  Search,
  Monitor,
  Smartphone,
  Laptop,
  Tablet,
  Filter,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'

import '../styles/admin.css'
import './AdminDevices.css'

function AdminDevices() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ALL')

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

        <div className="admin-nav-heading">WORKSPACE</div>

        <nav className="admin-navigation">
          <a className="admin-nav-item" href="/admin-preview.html">
            <Monitor size={19} />
            <span>Dashboard</span>
          </a>

          <button className="admin-nav-item" type="button" disabled>
            <Smartphone size={19} />
            <span>User Management</span>
          </button>

          <button className="admin-nav-item active" type="button">
            <Laptop size={19} />
            <span>Device Management</span>
          </button>

          <button className="admin-nav-item" type="button" disabled>
            <Filter size={19} />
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
              Workspace / Device Management
            </span>
            <h1>Device Management</h1>
          </div>
        </header>

        <section className="admin-devices-intro">
          <div>
            <h2>Registered Devices</h2>
            <p>
              Review devices associated with user accounts
              and monitor their registration status.
            </p>
          </div>

          <div className="admin-device-total">
            <Monitor size={22} />
            <div>
              <strong>—</strong>
              <span>Total devices</span>
            </div>
          </div>
        </section>

        <section className="admin-devices-panel">
          <div className="admin-devices-heading">
            <div>
              <h2>Device Directory</h2>
              <p>Registered device records</p>
            </div>

            <span className="admin-data-status">
              <span />
              API integration pending
            </span>
          </div>

          <div className="admin-devices-filters">
            <div className="admin-devices-search">
              <Search size={18} />
              <input
                type="search"
                placeholder="Search devices or owners..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            <select
              aria-label="Filter devices by status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="REVOKED">Revoked</option>
            </select>
          </div>

          <div className="admin-devices-table-wrap">
            <table className="admin-devices-table">
              <thead>
                <tr>
                  <th>Device</th>
                  <th>Owner</th>
                  <th>Device Type</th>
                  <th>Platform</th>
                  <th>Last Seen</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td colSpan={6}>
                    <div className="admin-devices-empty">
                      <div>
                        <Tablet size={27} />
                      </div>
                      <h3>No device records loaded</h3>
                      <p>
                        Device information will appear here
                        when the device authentication API
                        is available.
                      </p>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="admin-devices-pagination">
            <span>Waiting for device records</span>

            <div>
              <button type="button" disabled aria-label="Previous page">
                <ChevronLeft size={17} />
              </button>
              <button type="button" disabled aria-label="Next page">
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </section>

        <footer className="admin-footer">
          <span>TRIPLE-LOCK Admin Console</span>
          <span>M5 Development · UI Preview</span>
        </footer>
      </main>
    </div>
  )
}

export default AdminDevices
