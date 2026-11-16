
import { useState } from 'react'
import {
  Search,
  Users,
  UserRound,
  Filter,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'

import '../styles/admin.css'
import './AdminUsers.css'


function AdminUsers() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ALL')

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <div className="admin-brand-icon">
            <Users size={23} />
          </div>
          <div>
            <h2>TRIPLE-LOCK</h2>
            <span>ADMIN CONSOLE</span>
          </div>
        </div>

        <div className="admin-nav-heading">WORKSPACE</div>

        <nav className="admin-navigation">
          <a className="admin-nav-item" href="/admin-preview.html">
            <Users size={19} />
            <span>Dashboard</span>
          </a>

          <button className="admin-nav-item active" type="button">
            <UserRound size={19} />
            <span>User Management</span>
          </button>

          <button className="admin-nav-item" type="button" disabled>
            <Users size={19} />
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
              Workspace / User Management
            </span>
            <h1>User Management</h1>
          </div>
        </header>

        <section className="admin-users-intro">
          <div>
            <h2>Manage Users</h2>
            <p>
              Search and review registered accounts and their
              account status.
            </p>
          </div>

          <div className="admin-users-total">
            <Users size={22} />
            <div>
              <strong>—</strong>
              <span>Total users</span>
            </div>
          </div>
        </section>

        <section className="admin-users-panel">
          <div className="admin-users-heading">
            <div>
              <h2>Registered Accounts</h2>
              <p>User records will load from the admin API.</p>
            </div>

            <span className="admin-data-status">
              <span />
              API integration pending
            </span>
          </div>

          <div className="admin-users-filters">
            <div className="admin-users-search">
              <Search size={18} />
              <input
                type="search"
                placeholder="Search by name or email..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            <select
              aria-label="Filter users by status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>

          <div className="admin-users-table-wrap">
            <table className="admin-users-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td colSpan={6}>
                    <div className="admin-users-empty">
                      <div>
                        <Users size={26} />
                      </div>
                      <h3>No user records loaded</h3>
                      <p>
                        {search || status !== 'ALL'
                          ? 'Filters will be applied when user data is connected.'
                          : 'Registered accounts will appear here after the admin API is integrated.'}
                      </p>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="admin-users-pagination">
            <span>Waiting for user records</span>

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

export default AdminUsers
