import { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';

export type CoinMetalTier = 'bronze' | 'silver' | 'gold' | 'crimson' | 'locked';

export type CoinEmblemKind =
  | 'arch'
  | 'trophy'
  | 'medical'
  | 'case'
  | 'ecg'
  | 'culture'
  | 'star'
  | 'compass'
  | 'moon'
  | 'award';

export interface SubwayCoinItem {
  id: string;
  title: string;
  subtitle: string;
  unlocked: boolean;
  metal: CoinMetalTier;
  emblem: CoinEmblemKind;
  imageUrl?: string | null;
  detailMeta?: string;
  detailDescription?: string;
}

interface SubwayCoinShelfProps {
  items: SubwayCoinItem[];
  emptyMessage?: string;
  testIdPrefix: string;
}

export function pickCoinEmblem(title: string, iconKey?: string, isStamp = false): CoinEmblemKind {
  const s = `${title} ${iconKey ?? ''}`.toLowerCase();
  if (s.includes('explorer') || s.includes('campus') || s.includes('arch') || s.includes('compass')) return 'arch';
  if (s.includes('quiz') || s.includes('champion')) return 'trophy';
  if (s.includes('trauma') || s.includes('sutur') || s.includes('emerg') || s.includes('med')) return 'medical';
  if (s.includes('case') || s.includes('paper')) return 'case';
  if (s.includes('ecg') || s.includes('cardio') || s.includes('pulse')) return 'ecg';
  if (s.includes('cultural') || s.includes('stage') || s.includes('music')) return 'culture';
  if (s.includes('treasure') || s.includes('clue') || s.includes('hunt')) return 'compass';
  if (s.includes('night') || s.includes('owl') || s.includes('moon')) return 'moon';
  if (s.includes('star')) return 'star';
  return isStamp ? 'award' : 'trophy';
}

function CoinEmblemGraphic({ kind, unlocked }: { kind: CoinEmblemKind; unlocked: boolean }) {
  const stroke = unlocked ? 'currentColor' : '#7f7d76';
  switch (kind) {
    case 'arch':
      return (
        <svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h26M6.5 9h23M8 12v16M13 12v16M23 12v16M28 12v16M13 16c2.5-2.5 7.5-2.5 10 0" />
          <path d="M4 28h28M7 15l-2.5 4M29 15l2.5 4" />
        </svg>
      );
    case 'trophy':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 8h14v7a7 7 0 0 1-14 0V8z" />
          <path d="M11 10H7a3 3 0 0 0 0 6h4M25 10h4a3 3 0 0 1 0 6h-4M18 22v5M13 27h10" />
        </svg>
      );
    case 'medical':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 7v22M13 11c2.5-2 7.5-2 10 0s-10 5-10 8 7.5 3 10 1" />
          <path d="M11 8c3 2 11 2 14 0" />
        </svg>
      );
    case 'case':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 12h7l2 3h15v13H6V12z" />
          <path d="M18 19v6M15 22h6" />
        </svg>
      );
    case 'ecg':
      return (
        <svg viewBox="0 0 36 36" width="27" height="27" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 29s-10-6.2-10-13.2A5.6 5.6 0 0 1 18 12a5.6 5.6 0 0 1 10 3.8C28 22.8 18 29 18 29z" />
          <path d="M10 18h4l2-4 3 8 2-4h5" />
        </svg>
      );
    case 'culture':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 9c4 2 8 2 12 0v9a6 6 0 0 1-12 0V9z" />
          <path d="M12 14h.5M16 14h.5M12 18c1.5 1 2.5 1 4 0M24 13v10a3 3 0 1 1-2-2.8V11l6-2v8" />
        </svg>
      );
    case 'compass':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="18" r="10" />
          <polygon points="22,14 19,20 14,22 17,16" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 36 36" width="25" height="25" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M23 24.5A8.5 8.5 0 0 1 13.5 9a8.5 8.5 0 1 0 12.5 12.5 8.3 8.3 0 0 1-3 3z" />
          <path d="M23 11v3M21.5 12.5h3" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="18,7 21.4,13.9 29,15 23.5,20.3 24.8,28 18,24.4 11.2,28 12.5,20.3 7,15 14.6,13.9" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="15" r="7" />
          <path d="M14 21l-2 8 6-3 6 3-2-8" />
        </svg>
      );
  }
}

export function SubwayCoinShelf({ items, emptyMessage, testIdPrefix }: SubwayCoinShelfProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [cols, setCols] = useState<number>(3);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inView, setInView] = useState<boolean>(true);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const updateCols = () => {
      const w = el.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 360);
      setCols(w >= 620 ? 4 : 3);
    };
    updateCols();
    let resizeObs: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(updateCols);
      resizeObs.observe(el);
    }
    let ioObs: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      ioObs = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) setInView(entry.isIntersecting);
        },
        { threshold: 0.02 }
      );
      ioObs.observe(el);
    }
    return () => {
      resizeObs?.disconnect();
      ioObs?.disconnect();
    };
  }, []);

  if (items.length === 0) {
    return (
      <div ref={hostRef} style={{ color: 'var(--text-muted)', fontSize: '0.82rem', padding: '0.4rem 0' }}>
        {emptyMessage || 'None available yet.'}
      </div>
    );
  }

  const rows: SubwayCoinItem[][] = [];
  for (let i = 0; i < items.length; i += cols) {
    rows.push(items.slice(i, i + cols));
  }
  const selectedItem = items.find((i) => i.id === selectedId) ?? null;

  return (
    <div
      ref={hostRef}
      className={`coin-shelf-rack ${inView ? '' : 'coin-shelf-offscreen'}`}
      data-testid={`${testIdPrefix}-shelf-rack`}
    >
      {rows.map((rowItems, rowIdx) => {
        const emptySlots = Math.max(0, cols - rowItems.length);
        return (
          <div key={`shelf-row-${rowIdx}`} className="coin-shelf-tier" data-testid={`${testIdPrefix}-shelf-row`}>
            <div
              className="coin-shelf-slots"
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
              {rowItems.map((item, colIdx) => {
                const slotIndex = rowIdx * cols + colIdx;
                const isSelected = selectedId === item.id;
                const tierClass = item.unlocked ? `coin-metal-${item.metal}` : 'coin-metal-locked';
                const phaseOffset = -((slotIndex * 1.15) % 5.2);

                return (
                  <div key={item.id} className="coin-slot-cell">
                    <button
                      type="button"
                      className={`coin-slot-btn ${isSelected ? 'selected' : ''}`}
                      onClick={() => setSelectedId((prev) => (prev === item.id ? null : item.id))}
                      aria-label={`${item.title} — ${item.subtitle}`}
                      data-testid={`${testIdPrefix}-coin-${item.id}`}
                    >
                      <div className="coin-stage">
                        <div
                          className={`coin-rotor ${tierClass} ${isSelected ? 'paused' : ''}`}
                          style={{ animationDelay: `${phaseOffset.toFixed(2)}s` }}
                        >
                          {/* Lightweight metallic rim slice */}
                          <span className="coin-slice coin-slice-mid" aria-hidden="true" />

                          {/* Front Collectible Emblem Face */}
                          <span className="coin-face coin-face-front">
                            <span className="coin-inner-ring">
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.title}
                                  className="coin-custom-img"
                                />
                              ) : (
                                <CoinEmblemGraphic kind={item.emblem} unlocked={item.unlocked} />
                              )}
                            </span>
                            <span className="coin-sheen" aria-hidden="true" />
                          </span>

                          {/* Back Minted KRITI Seal Face */}
                          <span className="coin-face coin-face-back" aria-hidden="true">
                            <span className="coin-back-ring">
                              <span className="coin-back-k">KRITI</span>
                              <span className="coin-back-yr">'27</span>
                              <span className="coin-back-state">
                                {item.unlocked ? '★ UNLOCKED' : 'LOCKED'}
                              </span>
                            </span>
                          </span>
                        </div>

                        {!item.unlocked && (
                          <span className="coin-lock-badge" aria-hidden="true">
                            <Lock size={10} />
                          </span>
                        )}
                        <span className="coin-floor-shadow" aria-hidden="true" />
                      </div>
                    </button>
                  </div>
                );
              })}

              {Array.from({ length: emptySlots }).map((_, idx) => (
                <div key={`empty-${rowIdx}-${idx}`} className="coin-slot-cell" aria-hidden="true">
                  <div className="coin-empty-ring">+</div>
                </div>
              ))}
            </div>

            {/* Physical Beveled Display Shelf Ledge + Stamped Nameplates */}
            <div className="coin-shelf-plank" aria-hidden="true" />
            <div
              className="coin-shelf-lip"
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
              {rowItems.map((item) => (
                <button
                  key={`plate-${item.id}`}
                  type="button"
                  className={`coin-nameplate ${item.unlocked ? 'unlocked' : ''}`}
                  onClick={() => setSelectedId((prev) => (prev === item.id ? null : item.id))}
                  title={`${item.title} — ${item.subtitle}`}
                >
                  <span className="coin-plate-title">{item.title}</span>
                  <span className="coin-plate-sub">{item.subtitle}</span>
                </button>
              ))}
              {Array.from({ length: emptySlots }).map((_, idx) => (
                <div key={`lip-empty-${rowIdx}-${idx}`} />
              ))}
            </div>
          </div>
        );
      })}

      {selectedItem && (
        <div className="coin-detail-strip" data-testid={`${testIdPrefix}-coin-detail`}>
          <div>
            <strong>{selectedItem.title}</strong>
            {selectedItem.detailMeta && (
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                {selectedItem.detailMeta}
              </div>
            )}
            {selectedItem.detailDescription && (
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                {selectedItem.detailDescription}
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: '0.15rem 0.45rem', fontSize: '0.7rem' }}
            onClick={() => setSelectedId(null)}
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}
