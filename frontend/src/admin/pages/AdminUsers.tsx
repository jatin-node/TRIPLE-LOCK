
import { useMemo, useState } from 'react'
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

type UserStatus = 'ACTIVE' | 'SUSPENDED'
type UserRole = 'USER' | 'ADMIN'

type AdminUser = {
  id: string
  name: string
  email: string
  role: UserRole
  status: UserStatus
  createdAt: string
}

// Development-only sample records.
// These are NOT real database users.
const sampleUsers: AdminUser[] = [
  {
    id: 'DEV-001',
    name: 'Aarav Sharma',
    email: 'aarav@example.test',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2026-01-12',
  },
  {
    id: 'DEV-002',
    name: 'Priya Verma',
    email: 'priya@example.test',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2026-02-05',
  },
  {
    id: 'DEV-003',
    name: 'Rohan Mehta',
    email: 'rohan@example.test',
    role: 'USER',
    status: 'SUSPENDED',
    createdAt: '2026-02-18',
  },
  {
    id: 'DEV-004',
    name: 'Ananya Singh',
    email: 'ananya@example.test',
    role: 'ADMIN',
    status: 'ACTIVE',
    createdAt: '2026-03-01',
  },
  {
    id: 'DEV-005',
    name: 'Kabir Patel',
    email: 'kabir@example.test',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2026-03-14',
  },
  {
    id: 'DEV-006',
    name: 'Meera Joshi',
    email: 'meera@example.test',
    role: 'USER',
    status: 'SUSPENDED',
    createdAt: '2026-04-02',
  },
  {
    id: 'DEV-007',
    name: 'Arjun Rao',
    email: 'arjun@example.test',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2026-04-19',
  },
  {
    id: 'DEV-008',
    name: 'Ishita Gupta',
    email: 'ishita@example.test',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2026-05-08',
  },
]

const PAGE_SIZE = 5

function AdminUsers() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ALL')
  const [sort, setSort] = useState('NAME_ASC')
  const [currentPage, setCurrentPage] = useState(1)

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase()

    const result = sampleUsers.filter((user) => {
      const matchesSearch =
        user.name.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query)

      const matchesStatus =
        status === 'ALL' || user.status === status

      return matchesSearch && matchesStatus
    })

    result.sort((a, b) => {
      if (sort === 'NAME_ASC') {
        return a.name.localeCompare(b.name)
      }

      if (sort === 'NAME_DESC') {
        return b.name.localeCompare(a.name)
      }

      if (sort === 'NEWEST') {
        return b.createdAt.localeCompare(a.createdAt)
      }

      return a.createdAt.localeCompare(b.createdAt)
    })

    return result
  }, [search, status, sort])

  const totalPages = Math.max(
    1,
    Math.ceil(filteredUsers.length / PAGE_SIZE)
  )

  const startIndex = (currentPage - 1) * PAGE_SIZE

  const visibleUsers = filteredUsers.slice(
    startIndex,
    startIndex + PAGE_SIZE
  )

  const activeCount = sampleUsers.filter(
    (user) => user.status === 'ACTIVE'
  ).length

  const suspendedCount = sampleUsers.filter(
    (user) => user.status === 'SUSPENDED'
  ).length

  const formatDate = (date: string) =>
    new Date(`${date}T00:00:00`).toLocaleDateString()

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
              Search, filter and review registered account records.
            </p>
          </div>

          <div className="admin-users-total">
            <Users size={22} />
            <div>
              <strong>{sampleUsers.length}</strong>
              <span>Development records</span>
            </div>
          </div>
        </section>

        <div className="admin-users-demo-notice">
          Development preview: these are sample records, not real
          database users. Backend integration is pending.
        </div>

        <section className="admin-users-panel">
          <div className="admin-users-heading">
            <div>
              <h2>Registered Accounts</h2>
              <p>
                {filteredUsers.length} matching records · {activeCount}{' '}
                active · {suspendedCount} suspended
              </p>
            </div>

            <span className="admin-data-status">
              <span />
              Sample data
            </span>
          </div>

          <div className="admin-users-filters">
            <div className="admin-users-search">
              <Search size={18} />
              <input
                type="search"
                placeholder="Search by name or email..."
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setCurrentPage(1)
                }}
              />
            </div>

            <select
              aria-label="Filter users by status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setCurrentPage(1)
              }}
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
            </select>

            <select
              aria-label="Sort users"
              value={sort}
              onChange={(event) => {
                setSort(event.target.value)
                setCurrentPage(1)
              }}
            >
              <option value="NAME_ASC">Name: A to Z</option>
              <option value="NAME_DESC">Name: Z to A</option>
              <option value="NEWEST">Newest first</option>
              <option value="OLDEST">Oldest first</option>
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
                </tr>
              </thead>

              <tbody>
                {visibleUsers.length > 0 ? (
                  visibleUsers.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <strong>{user.name}</strong>
                      </td>
                      <td>{user.email}</td>
                      <td>{user.role}</td>
                      <td>
                        <span
                          className={`admin-user-status ${user.status.toLowerCase()}`}
                        >
                          {user.status}
                        </span>
                      </td>
                      <td>{formatDate(user.createdAt)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5}>
                      <div className="admin-users-empty">
                        <div>
                          <Users size={26} />
                        </div>
                        <h3>No matching users found</h3>
                        <p>
                          Try changing your search or status filter.
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="admin-users-pagination">
            <span>
              {filteredUsers.length === 0
                ? 'No records to display'
                : `Showing ${startIndex + 1}–${Math.min(
                    startIndex + PAGE_SIZE,
                    filteredUsers.length
                  )} of ${filteredUsers.length} records`}
            </span>

            <div>
              <button
                type="button"
                disabled={currentPage === 1}
                aria-label="Previous page"
                onClick={() =>
                  setCurrentPage((page) => Math.max(1, page - 1))
                }
              >
                <ChevronLeft size={17} />
              </button>

              <span>
                Page {currentPage} of {totalPages}
              </span>

              <button
                type="button"
                disabled={currentPage >= totalPages}
                aria-label="Next page"
                onClick={() =>
                  setCurrentPage((page) =>
                    Math.min(totalPages, page + 1)
                  )
                }
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </section>

        <footer className="admin-footer">
          <span>TRIPLE-LOCK Admin Console</span>
          <span>M5 Development · Sample Data</span>
        </footer>
      </main>
    </div>
  )
}

export default AdminUsers
