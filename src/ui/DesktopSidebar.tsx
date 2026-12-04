import { APP_VERSION } from '../config/version.ts';
import { TRIAL_DURATION_DAYS } from '../state/useTrialState.ts';
import type { ActiveTab, Partner } from '../domain/types.ts';

export interface DesktopSidebarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  partners: Partner[];
  trialDaysLeft?: number;
  onOpenExport: () => void;
  onOpenAssumptions: () => void;
  onOpenFeedback: () => void;
  onOpenPaywall: () => void;
}

export function DesktopSidebar({
  activeTab,
  onTabChange,
  partners,
  trialDaysLeft = 14,
  onOpenExport,
  onOpenAssumptions,
  onOpenFeedback,
  onOpenPaywall
}: DesktopSidebarProps) {
  const p1Name = partners?.[0]?.name || 'Alex';
  const p2Name = partners?.[1]?.name || 'Sam';
  const trialProgressPct = Math.min(
    100,
    Math.max(0, Math.round((trialDaysLeft / TRIAL_DURATION_DAYS) * 100))
  );
  const trialStatusLabel =
    trialDaysLeft > 0
      ? `Trial · ${trialDaysLeft} ${trialDaysLeft === 1 ? 'day' : 'days'} left`
      : 'Trial Expired';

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

      {/* Footer Meta & Trial */}
      <div className="sidebar-footer">
        <button
          type="button"
          className="sidebar-trial-btn"
          onClick={onOpenPaywall}
          title="Click to view 14-day access pass details"
        >
          <span className="sidebar-trial-label">{trialStatusLabel}</span>
          <span className="sidebar-trial-track">
            <span className="sidebar-trial-progress" style={{ width: `${trialProgressPct}%` }} />
          </span>
        </button>
        <button type="button" className="sidebar-meta-btn" onClick={onOpenExport}>
          v{APP_VERSION} · Export &amp; backup
        </button>
        <div className="sidebar-meta-links">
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
