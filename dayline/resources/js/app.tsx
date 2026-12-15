import { createInertiaApp, Link, usePage, type ResolvedComponent } from '@inertiajs/react'
import { published, staticOptions } from 'russet-inertia'
import { createContext, useContext, useEffect, useState } from 'react'
import { calendar, seconds, trace, type Stop } from './schedule'

type StationInfo = { name: string; lat: number; lon: number; lines: string[] }
type StationProps = { station: StationInfo; id: number; destinations: [number, StationInfo][] }
type RideProps = {
  a: number; b: number; from: StationInfo; to: StationInfo; reverse: boolean
  rows: [number, string, string, string, string, number, number][]
}
type Filters = { time: string; day: string; order: 'depart' | 'arrive' | 'duration' }
const Options = createContext<[Filters, (filters: Filters) => void] | null>(null)
const defaults: Filters = { time: '08:00', day: '0', order: 'depart' }
function usePath() {
  const { russet } = usePage<{ russet?: { base: string } }>().props
  return (path: string) => published(russet?.base ?? '/', path)
}

function Layout({ children }: { children: React.ReactNode }) {
  const path = usePath()
  const options = useState(defaults)
  const [open, setOpen] = useState(false)
  return (
    <Options.Provider value={options}>
      <a href="#main" className="skip">
        Skip to content
      </a>
      <header>
        <div className="wrap row">
          <a className="wordmark" href={path('/')}>
            Dayline<span>↗</span>
          </a>
          <button id="menu" aria-controls="links" aria-expanded={open} onClick={() => setOpen(!open)}>
            Menu
          </button>
          <nav id="links" className={open ? 'open' : ''}>
            <a href={path('/stations/')}>Stations</a>
            <a href={path('/guides/')}>City guides</a>
            <a href={path('/handbook/')}>Rider help</a>
            <a href={path('/saved/')}>Saved</a>
          </nav>
          <a className="search" href={path('/search/')} aria-label="Search">
            <svg
              width="23"
              height="23"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="M15 15l7 7" />
            </svg>
          </a>
        </div>
      </header>
      <div className="strip">
        <div className="wrap row">
          <span>NYC subway · Wed, Dec 16, 2026</span>
          <a href={path('/about/')}>Schedule snapshot · Not live</a>
        </div>
      </div>
      <main className="wrap" id="main">
        {children}
      </main>
      <footer>
        <div className="wrap">
          <div className="row">
            <a className="wordmark" href={path('/')}>
              Dayline<span>↗</span>
            </a>
            <nav>
              <a href={path('/about/')}>About &amp; data</a>
              <a href={path('/stations/')}>All lines</a>
              <a href={path('/walks.xml')}>Atom</a>
              <a href={path('/rss.xml')}>RSS</a>
            </nav>
          </div>
          <p>
            Independent example using MTA New York City Transit schedule data. Check{' '}
            <a href="https://www.mta.info/">MTA service status</a> before traveling.
          </p>
        </div>
      </footer>
    </Options.Provider>
  )
}

function Station({ station, id, destinations }: StationProps) {
  const path = usePath()
  return (
    <>
      <a href={path('/stations/')}>← Stations</a>
      <h1>{station.name}</h1>
      <nav>
        {station.lines.map((l) => (
          <a key={l} href={path(`/lines/${l}/`)}>
            Line {l}
          </a>
        ))}
        <a
          href={`https://www.openstreetmap.org/?mlat=${station.lat}&mlon=${station.lon}#map=17/${station.lat}/${station.lon}`}
        >
          Street map ↗
        </a>
        <a href={path(`/departures/${id}.csv`)} download>
          Download departures ↓
        </a>
      </nav>
      <h2>{destinations.length} direct destinations</h2>
      <div className="grid">
        {destinations.map(([to, s]) => (
          <Link key={to} href={path(`/ride/${id}/${to}/`)}>
            {s.name} <small>{s.lines.join(' · ')} ↗</small>
          </Link>
        ))}
      </div>
    </>
  )
}

function Save({ route }: { route: string }) {
  const path = usePath()
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(false)
  function update(toggle: boolean) {
    try {
      const key = `dayline:20261216:${new URL(path('/'), location.origin).href}`
      const rides = new Map(JSON.parse(localStorage.getItem(key) || '[]'))
      if (toggle) {
        if (rides.has(route)) rides.delete(route)
        else rides.set(route, document.title.split(' / Dayline')[0])
        localStorage.setItem(key, JSON.stringify([...rides]))
      }
      setSaved(rides.has(route))
    } catch {
      setError(true)
    }
  }
  useEffect(() => {
    update(false)
  }, [route])
  if (error) return <span>Browser storage unavailable. Bookmark this page instead.</span>
  return (
    <button id="save" aria-pressed={saved} onClick={() => update(true)}>
      {saved ? 'Saved ✓' : 'Save ride'}
    </button>
  )
}

function Ride({ a, b, from, to, reverse, rows }: RideProps) {
  const path = usePath()
  const filters = useContext(Options)
  const [limit, setLimit] = useState<number | null>(null)
  useEffect(() => setLimit(12), [])
  if (!filters) throw new Error('Ride requires the timetable layout')
  const [options, setOptions] = filters
  function change(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    setOptions({ ...options, [e.target.name]: e.target.value })
    setLimit(12)
  }
  const after = seconds(options.time || '00:00') + Number(options.day) * 86400
  const departures = rows.map(([train, line, head, dep, arr, count, mins]) => ({
    train,
    line,
    head,
    dep,
    arr,
    count,
    mins,
    depart: seconds(dep),
    arrive: seconds(arr),
    duration: seconds(arr) - seconds(dep),
  }))
  const matches =
    limit === null
      ? departures
      : departures
          .filter((row) => row.depart >= after)
          .sort((a, b) => a[options.order] - b[options.order] || a.depart - b.depart)
  const shown = matches.slice(0, limit ?? matches.length)
  return (
    <>
      <div className="row">
        <Link href={path(`/stations/${a}/`)}>← From {from.name}</Link>
        {reverse && <Link href={path(`/ride/${b}/${a}/`)}>Reverse trip ⇄</Link>}
      </div>
      <h1 className="journey">
        {from.name} <em>→</em> {to.name}
      </h1>
      <p>
        Board at {from.name} ({from.lines.join(', ')}) · Exit at {to.name} ({to.lines.join(', ')})
      </p>
      <nav>
        <Link href={path(`/stations/${b}/`)}>Destination station ↗</Link>
        <Save route={`ride/${a}/${b}/`} />
      </nav>
      <p>
        {rows.length} direct trains. Select a departure for all stops. Times from 24:00 are on Dec 17.{' '}
        <a href={path('/handbook/times/overnight/')}>How to read times</a>
      </p>
      <form id="options" hidden={limit === null} onSubmit={(e) => e.preventDefault()}>
        <label>
          Leave after
          <input name="time" type="time" required value={options.time} onChange={change} />
        </label>
        <label>
          Day
          <select name="day" value={options.day} onChange={change}>
            <option value="0">Dec 16</option>
            <option value="1">Dec 17 · early</option>
          </select>
        </label>
        <label>
          Order by
          <select name="order" value={options.order} onChange={change}>
            <option value="depart">Departure</option>
            <option value="arrive">Arrival</option>
            <option value="duration">Ride time</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            setLimit(12)
            setOptions({ ...defaults, time: '00:00' })
          }}
        >
          Reset
        </button>
      </form>
      <p role="status">
        {matches.length
          ? `Showing ${shown.length} of ${matches.length} departures`
          : 'No more departures. Reset to see the whole service day.'}
      </p>
      <table id="rides">
        <thead>
          <tr>
            <th>Line</th>
            <th>Departs</th>
            <th>Arrives</th>
            <th className="wide">Toward</th>
            <th className="wide">Stops</th>
            <th>Ride</th>
            {limit && <th>Calendar</th>}
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.train}>
              <td>{row.line}</td>
              <td>
                <Link href={path(`/trains/${row.train}/?to=${b}#s${a}`)}>{row.dep}</Link>
              </td>
              <td>{row.arr}</td>
              <td className="wide">{row.head}</td>
              <td className="wide">{row.count}</td>
              <td>{row.mins}m</td>
              {limit && (
                <td>
                  <button aria-label={`Download calendar for ${row.dep}`} onClick={() => calendar(row)}>
                    + ICS
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {limit !== null && shown.length < matches.length && (
        <button id="more" onClick={() => setLimit(limit + 12)}>
          More trains ↓
        </button>
      )}
      <p>
        <small>Ride times round up to the next minute. Calendar events use New York time.</small>
      </p>
    </>
  )
}

function Train({ n, line, toward, calls }: { n: number; line: string; toward: string; calls: Stop[] }) {
  const path = usePath()
  const [visit, setVisit] = useState<URL | null>(null)
  useEffect(() => {
    // The boarding stop is a browser fragment, absent from the initial server page.
    const readStops = () => setVisit(new URL(location.href))
    readStops()
    window.addEventListener('hashchange', readStops)
    return () => window.removeEventListener('hashchange', readStops)
  }, [])
  const start = calls.findIndex(([id]) => `#s${id}` === visit?.hash)
  const end = calls.findIndex(([id]) => String(id) === visit?.searchParams.get('to'))
  const label = (i: number) => {
    if (start < 0 || end <= start) return ''
    return i === start ? 'Board: ' : i === end ? 'Exit: ' : ''
  }
  const points = trace(calls)
  return (
    <>
      <a href={path(`/lines/${line}/`)}>← Line {line}</a>
      <h1>
        {line} to {toward}
      </h1>
      <p>
        Run {n} · {calls.length} stops. Times after 23:59 continue on Dec 17.
      </p>
      <div className="trace">
        <table>
          <thead>
            <tr>
              <th>Station</th>
              <th>Arrives</th>
              <th>Departs</th>
            </tr>
          </thead>
          <tbody>
            {calls.map(([id, name, arr, dep], i) => (
              <tr key={id} id={`s${id}`} className={label(i) ? 'selected' : undefined}>
                <td>
                  {label(i)}
                  <Link href={path(`/stations/${id}/`)}>{name}</Link>
                </td>
                <td>{i ? arr : '—'}</td>
                <td>{i === calls.length - 1 ? '—' : dep}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <figure id="trace">
          <svg viewBox="0 0 340 420" role="img" aria-label="Station coordinates, north up">
            <polyline points={points.map(({ x, y }) => `${x},${y}`).join(' ')} />
            {points.map(({ x, y }, i) => (
              <circle key={calls[i][0]} cx={x} cy={y} r={4} className={i === start || label(i) ? 'boarding' : undefined}>
                <title>{label(i) + calls[i][1]}</title>
              </circle>
            ))}
          </svg>
          <figcaption>Stop positions · North up · Straight lines between stops</figcaption>
        </figure>
      </div>
    </>
  )
}

const pages: Record<string, ResolvedComponent> = { Station, Ride, Train }
Station.layout = Ride.layout = Train.layout = (page: React.ReactNode) => <Layout>{page}</Layout>
void createInertiaApp({
  serverHead: true,
  ...staticOptions(),
  resolve: (name) => pages[name],
})
