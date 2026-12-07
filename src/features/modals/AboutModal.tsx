import { useState, useEffect, useRef, useCallback } from 'react';
import { Sparkles, Check, ShieldCheck, Share2, ExternalLink, X, MessageSquarePlus } from 'lucide-react';
import { ATO_TAX_CONFIG } from '../../config/atoTaxConfig.ts';

export interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFeedback: () => void;
}

const APP_URL = 'https://project-tandem.pages.dev';
const GITHUB_REPO_URL = 'https://github.com/ibram-saleeb/project-tandem';

/**
 * Accessible Free & Local-First launch modal displaying included capabilities, privacy guarantee, and sharing actions.
 */
export function AboutModal({ isOpen, onClose, onOpenFeedback }: AboutModalProps) {
  const [isCopied, setIsCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const isOpenRef = useRef(isOpen);

  const clearCopyTimer = useCallback(() => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  const handleClose = useCallback(() => {
    clearCopyTimer();
    setIsCopied(false);
    onClose();
  }, [clearCopyTimer, onClose]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearCopyTimer();
    };
  }, [clearCopyTimer]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  const copyAppLink = () => {
    navigator.clipboard?.writeText(APP_URL)?.catch(() => {});
    setIsCopied(true);
    clearCopyTimer();
    copyTimerRef.current = setTimeout(() => {
      setIsCopied(false);
      copyTimerRef.current = null;
    }, 2500);
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Project Tandem',
          text: 'Free local-first Australian dual-income cashflow & what-if planner',
          url: APP_URL
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }
    if (!isMountedRef.current || !isOpenRef.current) return;
    copyAppLink();
  };

  const capFormatted = ATO_TAX_CONFIG.superConcessionalCapAnnual.toLocaleString('en-AU');

  const includedFeatures = [
    {
      title: 'FY 2026–27 ATO Engine',
      desc: 'Resident tax brackets, 2% Medicare levy & marginal HECS/HELP tiers.'
    },
    {
      title: 'Super Salary Sacrifice Optimizer',
      desc: `Model pre-tax super against the $${capFormatted}/yr concessional cap.`
    },
    {
      title: 'Live What-If, Mortgage & Property Planner',
      desc: 'Model FY 2026–27 stamp duty across all 8 states, rate hikes & parental leave.'
    },
    {
      title: 'Private Local Storage & Backups',
      desc: 'Export/restore CSV & JSON locally; installable offline PWA.'
    }
  ];

  return (
    <div className="modal-backdrop about-backdrop" onClick={handleClose}>
      <div
        className="modal-content glass-card about-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="btn-icon about-close-btn"
          onClick={handleClose}
          aria-label="Close modal"
        >
          <X size={20} aria-hidden="true" />
        </button>

        <div className="about-header">
          <div className="about-icon-badge">
            <Sparkles className="about-sparkle-icon" size={28} aria-hidden="true" />
          </div>
          <span className="about-tag">100% FREE · LOCAL-FIRST</span>
          <h2 id="about-modal-title" className="about-title">
            Project Tandem
          </h2>
          <p className="about-subtitle">
            Shared household financial clarity for Australian couples — free forever, with zero
            accounts, zero bank logins, and zero tracking.
          </p>
        </div>

        <div className="about-body">
          <div className="about-share-card">
            <div className="about-share-row">
              <div>
                <strong className="about-feature-title">Share with your partner</strong>
                <p className="about-feature-desc">
                  Runs directly on each device with zero server accounts.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm about-share-btn"
                onClick={() => void handleShare()}
              >
                {isCopied ? <Check size={15} aria-hidden="true" /> : <Share2 size={15} aria-hidden="true" />}
                <span>{isCopied ? 'Link Copied!' : 'Share Project Tandem'}</span>
              </button>
            </div>

            <div className="about-external-links">
              <a
                href="/privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="link-external about-link"
              >
                Privacy Policy <ExternalLink className="icon-xs inline-icon" aria-hidden="true" />
              </a>
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="link-external about-link"
              >
                Open Source on GitHub <ExternalLink className="icon-xs inline-icon" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="about-features-section">
            <h3 className="about-features-heading">Included in Project Tandem:</h3>
            <div className="about-features-grid">
              {includedFeatures.map((feat) => (
                <div key={feat.title} className="about-feature-item">
                  <div className="about-feature-check">
                    <Check size={14} aria-hidden="true" />
                  </div>
                  <div>
                    <strong className="about-feature-title">{feat.title}</strong>
                    <p className="about-feature-desc">{feat.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="about-safety-note">
            <ShieldCheck size={18} className="text-emerald" aria-hidden="true" />
            <span>
              All salaries, expenses, and scenarios stay 100% on your device — never uploaded to a
              server.
            </span>
          </div>

          <div className="about-footer-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                clearCopyTimer();
                setIsCopied(false);
                onOpenFeedback();
              }}
            >
              <MessageSquarePlus size={16} aria-hidden="true" />
              <span>Vote on Next Features</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={handleClose}>
              Back to App
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
