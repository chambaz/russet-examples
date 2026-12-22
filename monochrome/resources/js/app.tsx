import { createInertiaApp, Link, usePage, useRemember, type ResolvedComponent } from '@inertiajs/react'
import { published, staticOptions } from 'russet-inertia'
import { useEffect, useRef, useState } from 'react'

function usePath() {
  const { russet } = usePage<{ russet?: { base: string } }>().props
  return (path: string) => published(russet?.base ?? '/', path)
}

function Layout({ children }: { children: React.ReactNode }) {
  const path = usePath()
  const [large, setLarge] = useState(false)
  return (
    <>
      <header>
        <a href={path('/')}>Monochrome</a>
        <nav>
          <Link href={path('/issue/')}>Issue 01</Link>
          <Link href={path('/archive/')}>Archive</Link>
          <button aria-pressed={large} onClick={() => setLarge(!large)}>
            Large type
          </button>
        </nav>
      </header>
      <main className={large ? 'large' : ''}>{children}</main>
      <footer>
        Monochrome · Photography &amp; visual culture
        <nav>
          <a href={path('/issue.xml')}>Journal feed</a>
          <a href={path('/archive.xml')}>Archive feed</a>
        </nav>
      </footer>
      <p>
        Collection records and plates:{' '}
        <a href="https://www.metmuseum.org/about-the-met/policies-and-documents/open-access">
          The Metropolitan Museum of Art, Open Access
        </a>
        .
      </p>
    </>
  )
}

type Summary = { title: string; permalink: string; data: { kind: string; by: string } }
type Neighbor = { title: string; permalink: string }
type StoryProps = {
  page: { title: string; previous: Neighbor | null; next: Neighbor | null; data: Summary['data'] & { plates: number[]; captions: string[] } }
  content: string
  credits: Record<number, { maker: string; thumb: string }>
  contents: Summary[]
}
type RecordData = {
  number: string; plate: string; maker: string; year: string; place: string; subject: string; credit: string
}
type ArchiveProps = {
  posts: { title: string; permalink: string; data: { year: string; maker: string; plate?: string } }[]
  pagination: { page: number; pages: number; previous: string | null; next: string | null }
  plates: string[]
}
type Result = { url: string; title: string; description: string; content: string; collection: string }

function Contents({ posts }: { posts: Summary[] }) {
  const path = usePath()
  return posts.map((item) => (
    <Link key={item.permalink} className="row" href={path(item.permalink)}>
      <small>{item.data.kind}</small>
      <strong>{item.title}</strong>
      <span>{item.data.by}</span>
    </Link>
  ))
}

function Issue({ posts, section }: { posts: Summary[]; section: { title: string } }) {
  return (
    <>
      <small>Issue 01</small>
      <h1>{section.title}</h1>
      <Contents posts={posts} />
    </>
  )
}

function Story({ page, content, credits, contents }: StoryProps) {
  const path = usePath()
  const { kind, by, plates, captions } = page.data
  const dialog = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState<number | null>(null)
  function show(i: number) {
    setIndex((i + plates.length) % plates.length)
    dialog.current?.showModal()
  }
  return (
    <>
      <small>
        Second sight / {kind} · {by}
      </small>
      <h1>{page.title}</h1>
      <article dangerouslySetInnerHTML={{ __html: content }} />
      {plates.map((id, i) => (
        <figure key={id}>
          <button aria-label={`Enlarge plate ${id}`} onClick={() => show(i)}>
            <picture>
              <source
                media="(max-width: 380px) and (max-resolution: 1dppx)"
                srcSet={path(credits[id].thumb)}
              />
              <img src={path(`/plates/${id}.jpg`)} alt={captions[i]} />
            </picture>
          </button>
          <figcaption>
            {captions[i]} ·{' '}
            <Link href={path(`/archive/?q=${encodeURIComponent(credits[id].maker)}`)}>
              {credits[id].maker}
            </Link>
            {' · '}
            <Link href={path(`/archive/${id}/`)}>Plate {id} →</Link>
          </figcaption>
        </figure>
      ))}
      <dialog
        ref={dialog}
        onClick={() => dialog.current?.close()}
        onKeyDown={(e) => {
          if (index === null) return
          if (e.key === 'ArrowRight') show(index + 1)
          if (e.key === 'ArrowLeft') show(index - 1)
        }}
      >
        <button>Close</button>
        {index !== null && <img src={path(`/plates/${plates[index]}.jpg`)} alt={captions[index]} />}
      </dialog>
      <nav aria-label="Continue reading">
        {page.previous && (
          <Link rel="prev" href={path(page.previous.permalink)}>← {page.previous.title}</Link>
        )}
        {page.next && (
          <Link rel="next" href={path(page.next.permalink)}>{page.next.title} →</Link>
        )}
      </nav>
      <Contents posts={contents} />
    </>
  )
}

function Plate({ page }: { page: { title: string; description: string; data: RecordData } }) {
  const path = usePath()
  const { number, plate, maker, year, place, subject, credit } = page.data
  const search = (q: string) => path(`/archive/?q=${encodeURIComponent(q)}`)
  return (
    <>
      <small>The Met / {number}</small>
      <h1>{page.title}</h1>
      <img src={path(`/plates/${plate}.jpg`)} alt={page.title} />
      <article>
        <p>{page.description}</p>
        <Link href={search(maker)}>More by {maker}</Link>
        <p>
          <Link href={search(year)}>{year}</Link>
          {place && (
            <>
              {' '}
              · <Link href={search(place)}>{place}</Link>
            </>
          )}
          {subject && ` · ${subject}`}
        </p>
        <p>{credit}</p>
        <a href={`https://www.metmuseum.org/art/collection/search/${number}`}>Original record at The Met ↗</a>
      </article>
    </>
  )
}

let searchIndex: Promise<Result[]> | undefined
function Archive({ posts, pagination, plates }: ArchiveProps) {
  const path = usePath()
  const [query, setQuery] = useRemember<string | null>(null, 'archive.search')
  const [matches, setMatches] = useState<Result[]>([])
  const [status, setStatus] = useState('')
  const [limit, setLimit] = useState(48)
  useEffect(() => {
    if (query === null) setQuery(new URLSearchParams(location.search).get('q') ?? '')
  }, [query, setQuery])
  const term = (query ?? '').trim().toLowerCase()
  useEffect(() => {
    let active = true
    setLimit(48)
    setMatches([])
    if (!term) {
      setStatus('')
      return
    }
    setStatus('Searching…')
    searchIndex ??= fetch(path('/search.json')).then((response) => response.json())
    searchIndex
      .then((entries) => {
        if (!active) return
        const results = entries.filter((row) =>
          `${row.title} ${row.description} ${row.content}`.toLowerCase().includes(term),
        )
        setMatches(results)
        setStatus(`${results.length} results`)
      })
      .catch(() => {
        searchIndex = undefined
        if (active) setStatus('Search unavailable. Edit your search to retry.')
      })
    return () => {
      active = false
    }
  }, [term])
  return (
    <>
      <h1>Archive</h1>
      <nav aria-label="Explore">
        {['Yosemite', '1867', 'Portraits', 'Anna Atkins'].map((q) => (
          <Link key={q} href={path(`/archive/?q=${encodeURIComponent(q)}`)}>
            {q}
          </Link>
        ))}
      </nav>
      <label>
        Search by photographer, title, date, subject or place
        <input
          type="search"
          id="query"
          placeholder="Try Julia Margaret Cameron"
          value={query ?? ''}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <p role="status">{status}</p>
      <div id="results">
        {matches.slice(0, limit).map((row) => {
          const Tag = row.collection === 'issue' || plates.includes(row.url.split('/').at(-2) ?? '') ? Link : 'a'
          return (
            <Tag key={row.url} className="row" href={row.url}>
              <span />
              <strong>{row.title}</strong>
              {row.description}
            </Tag>
          )
        })}
        {limit < matches.length && <button onClick={() => setLimit(limit + 48)}>Show more</button>}
      </div>
      <div id="browse" hidden={!!term}>
        <nav>
          {pagination.previous && <Link href={path(pagination.previous)}>← Previous</Link>}
          {pagination.page} / {pagination.pages}
          {pagination.next && <Link href={path(pagination.next)}>Next →</Link>}
        </nav>
        {posts.map((post) => {
          const Tag = post.data.plate ? Link : 'a'
          return (
            <Tag key={post.permalink} className="row" href={path(post.permalink)}>
              <small>{post.data.year}</small>
              <strong>{post.title}</strong>
              {post.data.maker}
            </Tag>
          )
        })}
      </div>
    </>
  )
}

const pages: Record<string, ResolvedComponent> = { Issue, Story, Archive, Plate }
for (const page of Object.values(pages)) page.layout = (child: React.ReactNode) => <Layout>{child}</Layout>
void createInertiaApp({ serverHead: true, ...staticOptions(), resolve: (name) => pages[name] })
