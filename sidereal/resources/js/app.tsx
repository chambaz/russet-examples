import { createInertiaApp, Link, usePage, type ResolvedComponent } from '@inertiajs/react'
import { published, staticOptions } from 'russet-inertia'
import { useState } from 'react'

function usePath() {
  const { russet } = usePage<{ russet?: { base: string } }>().props
  return (path: string) => published(russet?.base ?? '/', path)
}

type CatalogStar = {
  hip: number
  name: string
  con: string
  mag: number
  ly: number | null
  spectrum: string
  ra: number
  dec: number
}

function Stars({ stars }: { stars: CatalogStar[] }) {
  const path = usePath()
  return (
    <div className="list">
      {stars.map((s) => (
        <Link key={s.hip} href={path(`/stars/${s.hip}/`)}>
          <strong>{s.name}</strong>
          <span>{s.con}</span>
          <span>Mag {s.mag}</span>
          <span>↗</span>
        </Link>
      ))}
    </div>
  )
}

function Group({ code, name, stars }: { code: string; name: string; stars: CatalogStar[] }) {
  const path = usePath()
  return (
    <>
      <a href={path('/atlas/')}>← Star atlas</a>
      <h1>{name}</h1>
      <p>
        {stars.length} stars · Brightest first ·{' '}
        <a download href={path(`/download/${code}.csv`)}>
          Download CSV ↓
        </a>
      </p>
      <Stars stars={stars} />
    </>
  )
}

function Star({ star, name, neighbors }: { star: CatalogStar; name: string; neighbors: CatalogStar[] }) {
  const path = usePath()
  const [latitude, setLatitude] = useState('40')
  const altitude = 90 - Math.abs(Number(latitude) - star.dec)
  return (
    <>
      <Link href={path(`/atlas/${star.con}/`)}>← {name}</Link>
      <h1>{star.name}</h1>
      <div className="kicker">Hipparcos {star.hip} · J2000</div>
      <dl>
        <div>
          <dt>Apparent magnitude</dt>
          <dd>{star.mag}</dd>
        </div>
        <div>
          <dt>Distance</dt>
          <dd>{star.ly ? `${star.ly} ly` : 'Unknown'}</dd>
        </div>
        <div>
          <dt>Spectral type</dt>
          <dd>{star.spectrum || 'Unknown'}</dd>
        </div>
        <div>
          <dt>Right ascension</dt>
          <dd>{star.ra} h</dd>
        </div>
        <div>
          <dt>Declination</dt>
          <dd>{star.dec}°</dd>
        </div>
        <div>
          <dt>Overhead at latitude</dt>
          <dd>
            {Math.abs(star.dec).toFixed(2)}° {star.dec >= 0 ? 'N' : 'S'}
          </dd>
        </div>
      </dl>
      <div id="planner">
        <label>
          Observing latitude (° north, negative for south)
          <input
            id="latitude"
            type="number"
            min="-90"
            max="90"
            step="any"
            required
            value={latitude}
            onChange={(e) => setLatitude(e.target.value)}
          />
        </label>
        <output htmlFor="latitude">
          {!latitude || Math.abs(Number(latitude)) > 90
            ? 'Enter a latitude from −90° to 90°.'
            : altitude < 0
              ? 'Below the horizon at this latitude.'
              : `Highest point: ${altitude.toFixed(1)}° above the horizon.`}
        </output>
      </div>
      <p>
        <a href={path('/guides/charts/coordinates/')}>Read the coordinates</a> ·{' '}
        <a href={path('/resources/')}>Catalog source</a>
      </p>
      {neighbors.length > 0 && (
        <>
          <h2>More in {name}</h2>
          <Stars stars={neighbors} />
        </>
      )}
    </>
  )
}

function Atlas({ children }: { children: React.ReactNode }) {
  const path = usePath()
  const [menu, setMenu] = useState(false)
  const [tray, setTray] = useState<CatalogStar[]>([])
  const { star } = usePage<{ star?: CatalogStar }>().props
  const selected = star && tray.some((s) => s.hip === star.hip)
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header>
        <div className="wrap row">
          <a className="brand" href={path('/')}>
            ✦ Sidereal
          </a>
          <button id="toggle" aria-expanded={menu} aria-controls="menu" onClick={() => setMenu(!menu)}>
            Menu
          </button>
          <nav id="menu" className={menu ? 'open' : ''}>
            <a href={path('/atlas/')}>Star atlas</a>
            <a href={path('/sky/')}>Sky charts</a>
            <a href={path('/guides/')}>Guides</a>
            <a href={path('/journal/')}>Journal</a>
            <a href={path('/about/')}>About</a>
          </nav>
          <a className="search" href={path('/search/')} aria-label="Search">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="M15 15l6 6" />
            </svg>
          </a>
        </div>
      </header>
      <main id="main">
        <div className="wrap body">
          {star && (
            <button
              aria-pressed={selected}
              onClick={() => setTray(selected ? tray.filter((s) => s.hip !== star.hip) : [...tray, star])}
            >
              {selected ? 'Remove from comparison' : 'Compare star'}
            </button>
          )}
          {tray.length > 0 && (
            <aside aria-label="Comparison">
              <Stars stars={tray} />
              <button onClick={() => setTray([])}>Clear comparison</button>
            </aside>
          )}
          {children}
        </div>
      </main>
      <footer>
        <div className="wrap row">
          <a className="brand" href={path('/')}>
            Sidereal
          </a>
          <nav>
            <a href={path('/resources/')}>Data &amp; credits</a>
            <a href={path('/tags/')}>Topics</a>
            <a href={path('/atom.xml')}>Atom</a>
            <a href={path('/rss.xml')}>RSS</a>
          </nav>
        </div>
      </footer>
    </>
  )
}

const pages: Record<string, ResolvedComponent> = { Group, Star }
Group.layout = Star.layout = (page: React.ReactNode) => <Atlas>{page}</Atlas>
void createInertiaApp({ serverHead: true, ...staticOptions(), resolve: (name) => pages[name] })
