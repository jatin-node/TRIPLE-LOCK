
import { useMemo, useState } from 'react'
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

type DeviceStatus = 'ACTIVE' | 'REVOKED'

type DeviceRecord = {
  id: number
  deviceName: string
  owner: string
  email: string
  deviceType: 'Laptop' | 'Smartphone' | 'Tablet' | 'Desktop'
  platform: string
  lastSeen: string
  status: DeviceStatus
}

type SortOption =
  | 'NAME_ASC'
  | 'NAME_DESC'
  | 'NEWEST'
  | 'OLDEST'

const sampleDevices: DeviceRecord[] = [
  {
    id: 1,
    deviceName: 'MacBook Air',
    owner: 'Aarav Sharma',
    email: 'aarav@example.test',
    deviceType: 'Laptop',
    platform: 'macOS',
    lastSeen: '2026-11-15T10:30:00',
    status: 'ACTIVE',
  },
  {
    id: 2,
    deviceName: 'iPhone 15',
    owner: 'Priya Verma',
    email: 'priya@example.test',
    deviceType: 'Smartphone',
    platform: 'iOS',
    lastSeen: '2026-11-14T16:45:00',
    status: 'ACTIVE',
  },
  {
    id: 3,
    deviceName: 'Windows Desktop',
    owner: 'Rohan Mehta',
    email: 'rohan@example.test',
    deviceType: 'Desktop',
    platform: 'Windows 11',
    lastSeen: '2026-11-10T09:15:00',
    status: 'REVOKED',
  },
  {
    id: 4,
    deviceName: 'iPad Air',
    owner: 'Ananya Singh',
    email: 'ananya@example.test',
    deviceType: 'Tablet',
    platform: 'iPadOS',
    lastSeen: '2026-11-13T12:20:00',
    status: 'ACTIVE',
  },
  {
    id: 5,
    deviceName: 'Samsung Galaxy S24',
    owner: 'Kabir Patel',
    email: 'kabir@example.test',
    deviceType: 'Smartphone',
    platform: 'Android',
    lastSeen: '2026-11-12T18:10:00',
    status: 'ACTIVE',
  },
  {
    id: 6,
    deviceName: 'Dell XPS 15',
    owner: 'Meera Joshi',
    email: 'meera@example.test',
    deviceType: 'Laptop',
    platform: 'Windows 11',
    lastSeen: '2026-11-08T14:00:00',
    status: 'REVOKED',
  },
  {
    id: 7,
    deviceName: 'MacBook Pro',
    owner: 'Arjun Rao',
    email: 'arjun@example.test',
    deviceType: 'Laptop',
    platform: 'macOS',
    lastSeen: '2026-11-16T08:40:00',
    status: 'ACTIVE',
  },
  {
    id: 8,
    deviceName: 'Google Pixel 9',
    owner: 'Ishita Gupta',
    email: 'ishita@example.test',
    deviceType: 'Smartphone',
    platform: 'Android',
    lastSeen: '2026-11-11T11:25:00',
    status: 'ACTIVE',
  },
]

const PAGE_SIZE = 5

function getDeviceIcon(deviceType: DeviceRecord['deviceType']) {
  switch (deviceType) {
    case 'Smartphone':
      return <Smartphone size={20} />
    case 'Tablet':
      return <Tablet size={20} />
    case 'Laptop':
      return <Laptop size={20} />
    default:
      return <Monitor size={20} />
  }
}

function formatDate(date: string) {
  return new Date(date).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function AdminDevices() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ALL')
  const [sort, setSort] = useState<SortOption>('NAME_ASC')
  const [currentPage, setCurrentPage] = useState(1)

  const filteredDevices = useMemo(() => {
    const query = search.trim().toLowerCase()

    const result = sampleDevices.filter((device) => {
      const matchesSearch =
        device.deviceName.toLowerCase().includes(query) ||
        device.owner.toLowerCase().includes(query) ||
        device.email.toLowerCase().includes(query)

      const matchesStatus =
        status === 'ALL' || device.status === status

      return matchesSearch && matchesStatus
    })

    result.sort((a, b) => {
      switch (sort) {
        case 'NAME_DESC':
          return b.deviceName.localeCompare(a.deviceName)
        case 'NEWEST':
          return (
            new Date(b.lastSeen).getTime() -
            new Date(a.lastSeen).getTime()
          )
        case 'OLDEST':
          return (
            new Date(a.lastSeen).getTime() -
            new Date(b.lastSeen).getTime()
          )
        default:
          return a.deviceName.localeCompare(b.deviceName)
      }
    })

    return result
  }, [search, status, sort])

  const totalPages = Math.max(
    1,
    Math.ceil(filteredDevices.length / PAGE_SIZE)
  )

  const safePage = Math.min(currentPage, totalPages)

  const visibleDevices = filteredDevices.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  )

  const activeCount = sampleDevices.filter(
    (device) => device.status === 'ACTIVE'
  ).length

  const revokedCount = sampleDevices.filter(
    (device) => device.status === 'REVOKED'
  ).length

  function updateSearch(value: string) {
    setSearch(value)
    setCurrentPage(1)
  }

  function updateStatus(value: string) {
    setStatus(value)
    setCurrentPage(1)
  }

  function updateSort(value: SortOption) {
    setSort(value)
    setCurrentPage(1)
  }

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
              <strong>{sampleDevices.length}</strong>
              <span>Total devices</span>
            </div>
          </div>
        </section>

        <section className="admin-devices-panel">
          <div className="admin-devices-heading">
            <div>
              <h2>Device Directory</h2>
              <p>
                {filteredDevices.length} matching records ·{' '}
                {activeCount} active · {revokedCount} revoked
              </p>
            </div>

            <span className="admin-data-status">
              <span />
              Sample data
            </span>
          </div>

          <p className="admin-devices-note">
            Development preview: these are fictional sample
            records, not real registered devices. Backend
            integration is pending.
          </p>

          <div className="admin-devices-filters">
            <div className="admin-devices-search">
              <Search size={18} />
              <input
                type="search"
                placeholder="Search devices or owners..."
                value={search}
                onChange={(event) => updateSearch(event.target.value)}
              />
            </div>

            <select
              aria-label="Filter devices by status"
              value={status}
              onChange={(event) => updateStatus(event.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="REVOKED">Revoked</option>
            </select>

            <select
              aria-label="Sort devices"
              value={sort}
              onChange={(event) =>
                updateSort(event.target.value as SortOption)
              }
            >
              <option value="NAME_ASC">Device: A to Z</option>
              <option value="NAME_DESC">Device: Z to A</option>
              <option value="NEWEST">Recently active</option>
              <option value="OLDEST">Least recently active</option>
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
                {visibleDevices.length > 0 ? (
                  visibleDevices.map((device) => (
                    <tr key={device.id}>
                      <td>
                        <span className="admin-device-name">
                          {getDeviceIcon(device.deviceType)}
                          {device.deviceName}
                        </span>
                      </td>
                      <td>
                        <div className="admin-device-owner">
                          <strong>{device.owner}</strong>
                          <span>{device.email}</span>
                        </div>
                      </td>
                      <td>{device.deviceType}</td>
                      <td>{device.platform}</td>
                      <td>{formatDate(device.lastSeen)}</td>
                      <td>
                        <span
                          className={`admin-device-status ${device.status.toLowerCase()}`}
                        >
                          {device.status}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6}>
                      <div className="admin-devices-empty">
                        <div>
                          <Tablet size={27} />
                        </div>
                        <h3>No matching devices found</h3>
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

          <div className="admin-devices-pagination">
            <span>
              {filteredDevices.length === 0
                ? 'Showing 0 records'
                : `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                    safePage * PAGE_SIZE,
                    filteredDevices.length
                  )} of ${filteredDevices.length} records`}
            </span>

            <div>
              <button
                type="button"
                disabled={safePage === 1}
                aria-label="Previous page"
                onClick={() =>
                  setCurrentPage((page) => Math.max(1, page - 1))
                }
              >
                <ChevronLeft size={17} />
              </button>

              <span>
                Page {safePage} of {totalPages}
              </span>

              <button
                type="button"
                disabled={safePage === totalPages}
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

export default AdminDevices
