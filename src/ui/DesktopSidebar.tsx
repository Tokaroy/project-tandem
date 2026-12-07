import { APP_VERSION } from '../config/version.ts';
import type { ActiveTab, Partner } from '../domain/types.ts';

export interface DesktopSidebarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  partners: Partner[];
  onOpenOnboarding?: () => void;
  onOpenExport: () => void;
  onOpenAssumptions: () => void;
  onOpenFeedback: () => void;
  onOpenAbout: () => void;
}

export function DesktopSidebar({
  activeTab,
  onTabChange,
  partners,
  onOpenOnboarding,
  onOpenExport,
  onOpenAssumptions,
  onOpenFeedback,
  onOpenAbout
}: DesktopSidebarProps) {
  const p1Name = partners?.[0]?.name || 'Alex';
  const p2Name = partners?.[1]?.name || 'Sam';

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'income', label: 'Income' },
    { id: 'expenses', label: 'Expenses' },
    { id: 'scenario', label: 'What-if' }
  ];

  return (
    <aside className="desktop-sidebar" aria-label="Desktop Sidebar Rail">
      {/* Brand Header */}
      <div className="sidebar-brand">
        <div className="sidebar-logo">
          <div className="sidebar-dot" />
        </div>
        <div className="sidebar-brand-text">
          <div className="sidebar-brand-title">Tandem</div>
          <div className="sidebar-brand-sub">
            {p1Name} &amp; {p2Name}
          </div>
        </div>
      </div>

      {/* Navigation List */}
      <nav className="sidebar-nav">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onTabChange(item.id)}
            >
              <span className="sidebar-nav-dot" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Footer Meta & Local-First Status */}
      <div className="sidebar-footer">
        <button
          type="button"
          className="sidebar-status-btn"
          onClick={onOpenAbout}
          title="Free & 100% local-first — view privacy, share & roadmap"
        >
          <span className="sidebar-status-label">Free · 100% Local-First</span>
          <span className="sidebar-status-track">
            <span className="sidebar-status-bar" />
          </span>
        </button>
        <button type="button" className="sidebar-meta-btn" onClick={onOpenExport}>
          v{APP_VERSION} · Export &amp; backup
        </button>
        <div className="sidebar-meta-links">
          {onOpenOnboarding && (
            <button type="button" className="sidebar-meta-btn" onClick={onOpenOnboarding}>
              60s Setup
            </button>
          )}
          <button type="button" className="sidebar-meta-btn" onClick={onOpenAssumptions}>
            ATO Rates &amp; Math
          </button>
          <button type="button" className="sidebar-meta-btn" onClick={onOpenFeedback}>
            Feedback &amp; Ideas
          </button>
        </div>
      </div>
    </aside>
  );
}
