import { useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  Map,
  QrCode,
  Shield,
  Users,
  Utensils,
} from 'lucide-react';
import { StaffShell } from '../../components/StaffShell';
import { DelegatesTab } from './DelegatesTab';
import { QrAdminTab } from './QrAdminTab';
import { EventsStampsAdminTab } from './EventsStampsAdminTab';
import { FoodAdminTab } from './FoodAdminTab';
import { AttendanceAdminTab } from './AttendanceAdminTab';
import { MapAdminTab } from './MapAdminTab';
import { GamificationAdminTab } from './GamificationAdminTab';
import { StaffAuditAdminTab } from './StaffAuditAdminTab';

type AdminTab =
  | 'delegates'
  | 'qr'
  | 'events_stamps'
  | 'food'
  | 'attendance'
  | 'map'
  | 'gamification'
  | 'staff';

const TABS: Array<{ key: AdminTab; label: string; description: string; icon: React.ReactNode }> = [
  { key: 'delegates', label: 'Delegates & Sync', description: 'Registration DB sync, search & card history', icon: <Users size={16} /> },
  { key: 'qr', label: 'QR & Hash Config', description: 'Domain prefix, hash length, batch inventory & print', icon: <QrCode size={16} /> },
  { key: 'events_stamps', label: 'Events & Stamps', description: 'Configure festival events, stamps & artwork', icon: <Calendar size={16} /> },
  { key: 'food', label: 'Food & Counters', description: 'Meal windows, IST coupon counters & void audits', icon: <Utensils size={16} /> },
  { key: 'attendance', label: 'Attendance', description: 'Day-wise check-in rules & scan records', icon: <ClipboardCheck size={16} /> },
  { key: 'map', label: 'KMC Campus Map', description: 'Clean-slate venues, GPS recorder & campus paths', icon: <Map size={16} /> },
  { key: 'gamification', label: 'Gamification', description: 'Leaderboards, timed stalls & clue hotspots', icon: <Award size={16} /> },
  { key: 'staff', label: 'Staff & Audit', description: 'OAuth whitelist, portal roles & audit trail', icon: <Shield size={16} /> },
];

export function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>('delegates');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(true);
  const currentTabMeta = TABS.find((t) => t.key === activeTab) ?? TABS[0];

  const handleSelectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <StaffShell title="Administration Control Centre">
      <div
        className="plasma-admin-layout"
        data-testid="admin-dashboard-page"
        data-mobile-menu-open={mobileMenuOpen ? 'true' : 'false'}
      >
        {/* Desktop Sidebar (Unchanged on >= 821px) */}
        <aside className="plasma-sidebar no-print" aria-label="Administration Navigation">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`plasma-sidebar-item ${activeTab === t.key ? 'active' : ''}`}
              onClick={() => handleSelectTab(t.key)}
              data-testid={`admin-tab-${t.key}`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </aside>

        {/* Mobile-Only Vertical Stack Dashboard Launcher (KDE Plasma Styling) */}
        <nav className="plasma-mobile-menu no-print" aria-label="Mobile Admin Modules" data-testid="mobile-admin-launcher">
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '0.15rem 0.25rem' }}>
            Select Admin Module
          </div>
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className="plasma-mobile-menu-btn"
              onClick={() => handleSelectTab(t.key)}
              data-testid={`mobile-admin-menu-${t.key}`}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: 1, overflow: 'hidden' }}>
                <div className="plasma-mobile-icon-box">{t.icon}</div>
                <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.label}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {t.description}
                  </div>
                </div>
              </div>
              <ChevronRight size={17} color="var(--text-muted)" style={{ flexShrink: 0 }} />
            </button>
          ))}
        </nav>

        <section className="plasma-admin-workspace" style={{ minWidth: 0 }}>
          {/* Mobile-Only Back Navigation */}
          <div className="plasma-mobile-backbar no-print">
            <button
              type="button"
              className="btn"
              style={{ padding: '0.32rem 0.65rem', fontSize: '0.78rem' }}
              onClick={() => setMobileMenuOpen(true)}
              data-testid="mobile-admin-back-btn"
            >
              <ArrowLeft size={14} /> All Dashboards
            </button>
            <strong style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>{currentTabMeta.label}</strong>
          </div>

          {activeTab === 'delegates' && <DelegatesTab />}
          {activeTab === 'qr' && <QrAdminTab />}
          {activeTab === 'events_stamps' && <EventsStampsAdminTab />}
          {activeTab === 'food' && <FoodAdminTab />}
          {activeTab === 'attendance' && <AttendanceAdminTab />}
          {activeTab === 'map' && <MapAdminTab onBackToMenu={() => setMobileMenuOpen(true)} />}
          {activeTab === 'gamification' && <GamificationAdminTab />}
          {activeTab === 'staff' && <StaffAuditAdminTab />}
        </section>
      </div>
    </StaffShell>
  );
}
