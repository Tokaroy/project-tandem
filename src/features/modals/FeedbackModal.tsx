import { useState, useEffect, useRef, useCallback, type FormEvent } from 'react';
import { MessageSquarePlus, X, Check, Copy, Star, Send, ExternalLink } from 'lucide-react';
import { APP_VERSION } from '../../config/version.ts';
import {
  ROADMAP_FEATURE_OPTIONS,
  buildFeedbackSummary,
  buildGitHubFeedbackUrl
} from '../../utils/feedback.ts';

export interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function FeedbackModal({ isOpen, onClose }: FeedbackModalProps) {
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [usefulness, setUsefulness] = useState(5);
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCopyTimer = useCallback(() => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  const handleClose = useCallback(() => {
    clearCopyTimer();
    setCopied(false);
    setSubmitted(false);
    setSelectedFeatures([]);
    setUsefulness(5);
    setComment('');
    onClose();
  }, [clearCopyTimer, onClose]);

  useEffect(() => {
    return () => {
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

  const toggleFeature = (id: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]
    );
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const feedbackPayload = {
      timestamp: new Date().toISOString(),
      appVersion: APP_VERSION,
      usefulness,
      selectedFeatures,
      comment
    };

    try {
      const parsed: unknown = JSON.parse(localStorage.getItem('tandem_user_feedback') || '[]');
      const existing = Array.isArray(parsed) ? parsed : [];
      existing.push(feedbackPayload);
      localStorage.setItem('tandem_user_feedback', JSON.stringify(existing));
    } catch {
      // Ignore storage errors
    }

    setSubmitted(true);
  };

  const feedbackSummary = buildFeedbackSummary({
    usefulness,
    selectedFeatureIds: selectedFeatures,
    comment,
    appVersion: APP_VERSION
  });

  const githubIssueUrl = buildGitHubFeedbackUrl({
    usefulness,
    selectedFeatureIds: selectedFeatures,
    comment,
    appVersion: APP_VERSION
  });

  const handleCopyFeedback = () => {
    navigator.clipboard?.writeText(feedbackSummary)?.catch(() => {});
    setCopied(true);
    clearCopyTimer();
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2500);
  };

  return (
    <div className="modal-backdrop" onClick={handleClose}>
      <div
        className="modal-content glass-card feedback-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <MessageSquarePlus className="text-emerald" size={24} aria-hidden="true" />
            <div>
              <h2 id="feedback-modal-title" className="modal-title">
                Shape Project Tandem
              </h2>
              <p className="modal-subtitle">What features should we build next?</p>
            </div>
          </div>
          <button type="button" className="btn-icon" onClick={handleClose} aria-label="Close modal">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
          {submitted ? (
            <div className="feedback-success-banner" style={{ textAlign: 'center', padding: '2rem 1rem' }}>
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'var(--primary-light)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem auto'
                }}
              >
                <Check size={32} aria-hidden="true" />
              </div>
              <h3
                style={{
                  color: 'var(--text-main)',
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.4rem',
                  fontWeight: 500,
                  marginBottom: '0.5rem'
                }}
              >
                Feedback Ready to Send
              </h3>
              <p className="feedback-local-note">
                Project Tandem is 100% local-first and never sends data in the background. Open your
                pre-filled GitHub issue below or copy the summary to share.
              </p>
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                <a
                  href={githubIssueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary feedback-action-link"
                >
                  <ExternalLink size={16} aria-hidden="true" />
                  <span>Send via GitHub Issue</span>
                </a>
                <button type="button" className="btn btn-secondary" onClick={handleCopyFeedback}>
                  {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  {copied ? 'Copied to Clipboard' : 'Copy Feedback Summary'}
                </button>
                <button type="button" className="btn btn-ghost" onClick={handleClose}>
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="feedback-form">
              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="input-label" style={{ marginBottom: '0.5rem', display: 'block' }}>
                  Vote on Features You Want Most:
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {ROADMAP_FEATURE_OPTIONS.map((feat) => {
                    const isSelected = selectedFeatures.includes(feat.id);
                    return (
                      <button
                        type="button"
                        key={feat.id}
                        aria-pressed={isSelected}
                        onClick={() => toggleFeature(feat.id)}
                        className={`chip-button ${isSelected ? 'active' : ''}`}
                      >
                        <span style={{ marginRight: '0.5rem' }} aria-hidden="true">
                          {isSelected ? '✓' : '+'}
                        </span>
                        {feat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="input-label" style={{ marginBottom: '0.5rem', display: 'block' }}>
                  How useful is Tandem for your household? ({usefulness} / 5)
                </label>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      type="button"
                      key={star}
                      className="feedback-star-btn"
                      aria-label={`Rate ${star} out of 5 stars`}
                      aria-pressed={star === usefulness}
                      onClick={() => setUsefulness(star)}
                      style={{
                        color: star <= usefulness ? 'var(--amber)' : 'rgba(20, 25, 22, 0.25)'
                      }}
                    >
                      <Star
                        size={24}
                        fill={star <= usefulness ? 'var(--amber)' : 'transparent'}
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label
                  className="input-label"
                  htmlFor="feedback-comment"
                  style={{ marginBottom: '0.5rem', display: 'block' }}
                >
                  Any specific scenarios or feedback? (Optional)
                </label>
                <textarea
                  id="feedback-comment"
                  className="input-field"
                  rows={3}
                  placeholder="e.g. Would love to model mortgage offset accounts, childcare subsidies, or HECS indexation..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  style={{ width: '100%', resize: 'vertical' }}
                />
              </div>

              <div
                className="modal-footer"
                style={{
                  borderTop: '1px solid var(--border-color)',
                  paddingTop: '1rem',
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '0.75rem'
                }}
              >
                <button type="button" className="btn btn-secondary" onClick={handleClose}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  <Send size={16} aria-hidden="true" />
                  Prepare Feedback
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
