import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import heroConfigJson from '../../public/hero/hero.config.json'
import {
  getProductStartingPrice,
  formatPrice,
  products,
  type ProductRecord,
  type ProductVariantRecord,
} from './data'

type AppleHeroProps = {
  onAddToCart?: (product: ProductRecord, variant: ProductVariantRecord) => void
}

type WalletViewMode = 'open' | 'closed'

type HeroProductConfig = {
  index: number
  id: string
  slug: string
  tabLabel: string
  name: string
  categoryLabel: string
  price: string
  colorCount: number
  url: string
  closedImage: string
  openImage: string
  openOrientation: 'vertical' | 'horizontal'
  trayImage: string
  trayBox: { left: number; top: number; width: number; height: number }
  highlight: string
}

const HERO_PRODUCTS = heroConfigJson.products as HeroProductConfig[]

export function AppleHero({ onAddToCart: _onAddToCart }: AppleHeroProps) {
  const dockRef = useRef<HTMLDivElement>(null)
  const spotlightRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([null, null, null, null])

  const [activeWallet, setActiveWallet] = useState<number | null>(null)
  const [viewMode, setViewMode] = useState<WalletViewMode>('open')
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 })

  const warmAsset = useCallback((url: string) => {
    if (typeof window === 'undefined') return
    const img = new window.Image()
    img.src = url
  }, [])

  // Preload lightweight open cutouts (~330 KB total) gently in idle time so click opens in 0 ms
  useEffect(() => {
    if (typeof window === 'undefined') return
    const schedule =
      typeof window.requestIdleCallback === 'function'
        ? (cb: () => void) => window.requestIdleCallback(cb, { timeout: 1500 })
        : (cb: () => void) => window.setTimeout(cb, 250)
    const id = schedule(() => {
      HERO_PRODUCTS.forEach((p) => {
        warmAsset(p.openImage)
      })
    })
    return () => {
      if (typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(id)
      } else {
        window.clearTimeout(id)
      }
    }
  }, [warmAsset])

  const selectWallet = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= HERO_PRODUCTS.length) return
      warmAsset(HERO_PRODUCTS[idx].openImage)
      setTilt({ rx: 0, ry: 0 })
      const isClosing = activeWallet === idx
      setActiveWallet((prev) => {
        if (prev === idx) {
          return null
        }
        setViewMode('open')
        return idx
      })
      if (!isClosing && typeof window !== 'undefined') {
        const isStacked =
          window.innerWidth <= 960 || window.innerWidth / window.innerHeight <= 1.25
        if (isStacked) {
          window.requestAnimationFrame(() => {
            const el = spotlightRef.current
            if (!el) return
            const rect = el.getBoundingClientRect()
            if (rect.bottom > window.innerHeight || rect.top < 0) {
              const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
              el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' })
            }
          })
        }
      }
    },
    [activeWallet, warmAsset]
  )

  const closeActive = useCallback(() => {
    setActiveWallet(null)
    setTilt({ rx: 0, ry: 0 })
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeActive()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closeActive])

  // Expose window.__hero for deterministic verification & automation
  useEffect(() => {
    const api = {
      get state() {
        return {
          uiState: activeWallet !== null ? 'OPEN' : 'IDLE',
          activeWallet: activeWallet !== null ? activeWallet + 1 : null,
          viewMode,
        }
      },
      select(n: number) {
        if (n >= 1 && n <= HERO_PRODUCTS.length) {
          setActiveWallet(n - 1)
          setViewMode('open')
        }
      },
      setView(mode: WalletViewMode) {
        setViewMode(mode)
      },
      close() {
        closeActive()
      },
    }
    ;(window as unknown as { __hero?: typeof api }).__hero = api
    return () => {
      delete (window as unknown as { __hero?: typeof api }).__hero
    }
  }, [activeWallet, closeActive, viewMode])

  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeWallet === null || e.pointerType !== 'mouse') return
      const rect = spotlightRef.current?.getBoundingClientRect()
      if (!rect || rect.width === 0 || rect.height === 0) return
      const nx = Math.max(-1, Math.min(1, (e.clientX - (rect.left + rect.width / 2)) / (rect.width * 0.75)))
      const ny = Math.max(-1, Math.min(1, (e.clientY - (rect.top + rect.height / 2)) / (rect.height * 0.75)))
      setTilt({
        rx: Number((-ny * 4.2).toFixed(2)),
        ry: Number((nx * 5.2).toFixed(2)),
      })
    },
    [activeWallet]
  )

  const resetTilt = useCallback(() => {
    setTilt({ rx: 0, ry: 0 })
  }, [])

  const dockProducts = useMemo(() => {
    const boss = products.find((p) => p.slug === 'lodos-pro-miknatisli-deri-cuzdan')
    const rest = products.filter((p) => p.slug !== 'lodos-pro-miknatisli-deri-cuzdan')
    return boss ? [boss, ...rest] : products
  }, [])

  const scrollDock = (dir: -1 | 1) => {
    const el = dockRef.current
    if (!el) return
    el.scrollBy({ left: dir * 320, behavior: 'smooth' })
  }

  const activeProductMeta = activeWallet !== null ? HERO_PRODUCTS[activeWallet] : null
  const isOpen = activeWallet !== null

  return (
    <section
      className="interactive-hero"
      id="hero"
      aria-label="Elons Leather İnteraktif Cüzdan Sahnesi"
    >
      <div
        className="hero-viewport"
        onPointerMove={handleStagePointerMove}
        onPointerLeave={resetTilt}
      >
        <div
          className="hero-stage-shell"
          onClick={(e) => {
            if (e.target === e.currentTarget && isOpen) {
              closeActive()
            }
          }}
        >
          <div className="hero-stage-box">
            {/* Fixed 1920x1080 studio tray & luggage backdrop (LCP image) */}
            <img
              src={heroConfigJson.backdrop}
              alt="Elons Leather el yapımı hakiki deri cüzdan koleksiyonu tepsi sunumu"
              width={1920}
              height={1080}
              fetchPriority="high"
              loading="eager"
              decoding="sync"
              className="hero-stage-backdrop"
              onClick={() => {
                if (isOpen) closeActive()
              }}
            />

            {/* 4 Real Cutout Closed Wallets Seated in Tray Compartments */}
            <div className="hero-tray-wallets">
              {HERO_PRODUCTS.map((item, idx) => {
                const isSelected = activeWallet === idx
                const isRecessed = isOpen && !isSelected
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`hero-tray-wallet hero-tray-wallet--${item.id} ${
                      isSelected ? 'is-lifted' : ''
                    } ${isRecessed ? 'is-recessed' : ''}`}
                    style={{
                      left: `${item.trayBox.left}%`,
                      top: `${item.trayBox.top}%`,
                      width: `${item.trayBox.width}%`,
                      height: `${item.trayBox.height}%`,
                    }}
                    aria-label={`${item.name} cüzdanını incele (${item.price})`}
                    aria-pressed={isSelected}
                    onMouseEnter={() => warmAsset(item.openImage)}
                    onFocus={() => warmAsset(item.openImage)}
                    onClick={(e) => {
                      e.stopPropagation()
                      selectWallet(idx)
                    }}
                  >
                    <span className="hero-wallet-aura" aria-hidden="true" />
                    <span className="hero-wallet-tooltip" role="tooltip">
                      {item.name} · {item.price}
                    </span>
                    <img
                      src={item.trayImage}
                      alt={`${item.name} kapalı görünüm`}
                      className="hero-wallet-closed-img"
                      decoding="async"
                    />
                  </button>
                )
              })}
            </div>

            {/* Front stitched tray lip sits in front so wallets look seated inside compartments */}
            <img
              src={heroConfigJson.trayLipImage}
              alt=""
              aria-hidden="true"
              className="hero-tray-lip-overlay"
              style={{
                left: `${heroConfigJson.trayLipBox.left}%`,
                top: `${heroConfigJson.trayLipBox.top}%`,
                width: `${heroConfigJson.trayLipBox.width}%`,
                height: `${heroConfigJson.trayLipBox.height}%`,
              }}
              decoding="async"
            />

            <div className="hero-vignette-overlay" aria-hidden="true" />
          </div>
        </div>

        {/* Centered Editorial Headline */}
        <div className={`hero-headline-overlay ${isOpen ? 'is-dimmed' : ''}`}>
          <h1 className="hero-main-h1">
            Cebinizdeki dünyayı<br />
            <em>yeniden tanımlayın.</em>
          </h1>
          {!isOpen && (
            <p className="hero-idle-hint" aria-live="polite">
              <span className="hint-pulse-dot" aria-hidden="true" />
              İçini görmek için bir cüzdan seçin
            </p>
          )}
        </div>

        {/* Floating Studio Showcase (Exact PDP 1 & 2 Real Photos) */}
        <div
          ref={spotlightRef}
          className={`hero-spotlight-stage ${isOpen ? 'is-visible' : ''} ${
            activeProductMeta ? `is-${activeProductMeta.openOrientation}` : ''
          }`}
          style={
            {
              '--rx': `${tilt.rx}deg`,
              '--ry': `${tilt.ry}deg`,
            } as React.CSSProperties
          }
          hidden={!activeProductMeta}
        >
          {activeProductMeta && (
            <>
              <div className="hero-spotlight-glow" aria-hidden="true" />
              <div
                className="hero-spotlight-figure"
                onClick={() => setViewMode((v) => (v === 'open' ? 'closed' : 'open'))}
                title="Görünümü değiştirmek için tıklayın"
              >
                <img
                  key={`${activeProductMeta.id}-open`}
                  src={activeProductMeta.openImage}
                  alt={`${activeProductMeta.name} iç ve açık görünüm`}
                  fetchPriority="low"
                  decoding="async"
                  className={`hero-spotlight-img is-open-img ${
                    viewMode === 'open' ? 'is-active' : 'is-inactive'
                  }`}
                />
                <img
                  key={`${activeProductMeta.id}-closed`}
                  src={activeProductMeta.closedImage}
                  alt={`${activeProductMeta.name} dış ve kapalı görünüm`}
                  fetchPriority="low"
                  decoding="async"
                  className={`hero-spotlight-img is-closed-img ${
                    viewMode === 'closed' ? 'is-active' : 'is-inactive'
                  }`}
                />
              </div>
            </>
          )}
        </div>

        {/* Product Detail Glass Card */}
        <div
          className={`hero-product-card-wrap ${activeProductMeta ? 'is-visible' : ''}`}
          role="tabpanel"
          aria-live="polite"
          aria-hidden={!activeProductMeta}
          hidden={!activeProductMeta}
        >
          {activeProductMeta && (
            <div className="hero-product-card">
              <svg
                className="hero-card-stitch-svg"
                aria-hidden="true"
                viewBox="0 0 360 320"
                preserveAspectRatio="none"
              >
                <rect
                  x="3"
                  y="3"
                  width="354"
                  height="314"
                  rx="14"
                  ry="14"
                  fill="none"
                  stroke="#B08D57"
                  strokeWidth="1.5"
                  strokeDasharray="6 5"
                  className="hero-card-stitch-rect"
                />
              </svg>

              <span className="hero-card-cat">{activeProductMeta.categoryLabel}</span>
              <h2 className="hero-card-title">{activeProductMeta.name}</h2>
              <p className="hero-card-price">{activeProductMeta.price}</p>
              <p className="hero-card-meta">
                {activeProductMeta.highlight} · {activeProductMeta.colorCount} renk
              </p>

              {/* Open / Closed Real PDP View Switcher */}
              <div className="hero-view-toggle" role="group" aria-label="Cüzdan görünümü">
                <button
                  type="button"
                  className={`hero-view-btn ${viewMode === 'open' ? 'is-active' : ''}`}
                  aria-pressed={viewMode === 'open'}
                  onClick={() => setViewMode('open')}
                >
                  İç Görünüm
                </button>
                <button
                  type="button"
                  className={`hero-view-btn ${viewMode === 'closed' ? 'is-active' : ''}`}
                  aria-pressed={viewMode === 'closed'}
                  onClick={() => setViewMode('closed')}
                >
                  Dış Görünüm
                </button>
              </div>

              <div className="hero-card-actions">
                <Link to={activeProductMeta.url} className="hero-card-btn-primary">
                  Ürünü İncele →
                </Link>
                <button type="button" className="hero-card-btn-quiet" onClick={closeActive}>
                  Tüm modeller
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom 4-Wallet Selector Tablist */}
        <div className="hero-selector-bar">
          <div
            className="hero-selector-tablist"
            role="tablist"
            aria-label="Cüzdan seçici"
            onKeyDown={(e) => {
              const currentIdx = tabRefs.current.findIndex((el) => el === document.activeElement)
              if (e.key === 'ArrowRight') {
                e.preventDefault()
                const next = (currentIdx + 1) % HERO_PRODUCTS.length
                tabRefs.current[next]?.focus()
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault()
                const prev = (currentIdx - 1 + HERO_PRODUCTS.length) % HERO_PRODUCTS.length
                tabRefs.current[prev]?.focus()
              } else if (e.key === 'Enter' || e.key === ' ') {
                if (currentIdx >= 0) {
                  e.preventDefault()
                  selectWallet(currentIdx)
                }
              }
            }}
          >
            {HERO_PRODUCTS.map((item, idx) => {
              const isActive = activeWallet === idx
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`hero-selector-tab ${isActive ? 'is-active' : ''}`}
                  onMouseEnter={() => warmAsset(item.openImage)}
                  onFocus={() => warmAsset(item.openImage)}
                  onClick={() => selectWallet(idx)}
                >
                  <span>{item.tabLabel}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Crawlable SEO Product Links */}
        <nav className="sr-only" aria-label="Öne Çıkan Cüzdan Bağlantıları">
          {HERO_PRODUCTS.map((item) => (
            <Link key={item.id} to={item.url}>
              {item.name} - {item.price}
            </Link>
          ))}
        </nav>
      </div>

      {/* Horizontal Collection Dock (16 Models) */}
      <div className="apple-collection-dock">
        <div className="apple-dock-header">
          <div>
            <span className="apple-dock-eyebrow">Öne Çıkan Modeller</span>
            <h2 className="apple-dock-title">Atölye Koleksiyonu · {products.length} Model</h2>
          </div>
          <div className="apple-dock-actions">
            <Link to="/kategoriler/" className="apple-dock-all-link">
              Tüm Ürünleri Gör →
            </Link>
          </div>
        </div>

        <div className="apple-dock-carousel">
          <button
            type="button"
            className="dock-edge-arrow is-prev"
            onClick={() => scrollDock(-1)}
            aria-label="Önceki modeller"
          >
            ‹
          </button>

          <div className="apple-dock-track" ref={dockRef}>
            {dockProducts.map((prod) => {
              const firstVariant = prod.variants[0]
              const thumb = firstVariant?.images[0]?.thumb || firstVariant?.images[0]?.full || ''
              const price = getProductStartingPrice(prod)
              return (
                <Link key={prod.slug} to={`/urun/${prod.slug}/`} className="apple-dock-card">
                  <div className="apple-dock-thumb">
                    {thumb && (
                      <img
                        src={thumb}
                        alt={prod.name}
                        width={300}
                        height={300}
                        loading="lazy"
                        decoding="async"
                      />
                    )}
                  </div>
                  <div className="apple-dock-label">
                    <strong>{prod.modelName}</strong>
                    <span className="apple-dock-category">{prod.productType}</span>
                    {price !== null ? (
                      <span className="apple-dock-price">{formatPrice(price)}</span>
                    ) : (
                      <span className="apple-dock-price-pending">Fiyat Güncelleniyor</span>
                    )}
                  </div>
                </Link>
              )
            })}
          </div>

          <button
            type="button"
            className="dock-edge-arrow is-next"
            onClick={() => scrollDock(1)}
            aria-label="Sonraki modeller"
          >
            ›
          </button>
        </div>
      </div>
    </section>
  )
}
