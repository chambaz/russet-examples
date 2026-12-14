import { createInertiaApp, Link, usePage } from '@inertiajs/react'
import { published, staticClient } from '@russet/inertia'
import { createContext, useContext, useState } from 'react'

const Servings = createContext(null)
function usePath() {
  const { russet } = usePage().props
  return (path) => published(russet?.base ?? '/', path)
}

function Layout({ children }) {
  const path = usePath()
  const servings = useState('2')
  return (
    <Servings.Provider value={servings}>
      <header>
        <Link className="logo" href={path('/')}>
          Mise
        </Link>
        <nav>
          <Link href={path('/')}>Recipes</Link>{' '}
          <a className="button" href={path('/kitchen/')}>
            My kitchen
          </a>
        </nav>
      </header>
      <main>{children}</main>
      <footer>
        Recipes for two · <a href={path('/recipes.xml')}>Recipe feed</a>
      </footer>
    </Servings.Provider>
  )
}

function Recipes({ cards }) {
  const path = usePath()
  const [query, setQuery] = useState('')
  const results = cards.filter((card) =>
    [card.style, card.title, card.description, ...card.ingredients]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  return (
    <>
      <div className="heading">
        <h1>What’s for dinner?</h1>
        <input
          id="search"
          type="search"
          aria-label="Find recipes"
          placeholder="Try vegan, Italian or lemon"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="grid">
        {results.map((card) => (
          <Link key={card.href} className="card" href={path(card.href)}>
            <img src={path(`/${card.photo}.jpg`)} alt={card.title} />
            <small>
              {card.style} · {card.minutes} min
            </small>
            <h2>{card.title}</h2>
            <p>{card.description}</p>
          </Link>
        ))}
      </div>
      {!results.length && <p id="empty">No matches. Try another ingredient.</p>}
    </>
  )
}

function Recipe({ page, content, other }) {
  const path = usePath()
  const [size, setSize] = useContext(Servings)
  const valid = Number.isInteger(+size) && +size >= 1 && +size <= 100
  const { photo, style, minutes, ingredients } = page.data
  return (
    <article>
      <img src={path(`/${photo}.jpg`)} alt={page.title} />
      <small>
        {style} · {minutes} min
      </small>
      <h1>{page.title}</h1>
      <label>
        Servings{' '}
        <input
          id="size"
          type="number"
          min="1"
          max="100"
          value={size}
          onChange={(e) => setSize(e.target.value)}
        />
      </label>
      <ul>
        {ingredients.map((line) => (
          <li key={line} data-line={line}>
            {valid
              ? line.replace(/^\d+(?:\.\d+)?/, (n) =>
                  String(Number(((Number(n) * Number(size)) / 2).toFixed(2))),
                )
              : line}
          </li>
        ))}
      </ul>
      <div id="method" dangerouslySetInnerHTML={{ __html: content }} />
      <a
        className="button"
        id="copy"
        href={valid ? path(`/kitchen/?recipe=${page.slug}&servings=${size}`) : undefined}
      >
        Save a copy
      </a>
      <button id="print" onClick={() => window.print()}>
        Print
      </button>
      {other && (
        <p>
          <Link rel="next" href={path(other.href)}>
            Try {other.title} →
          </Link>
        </p>
      )}
    </article>
  )
}

Recipe.layout = Recipes.layout = (page) => <Layout>{page}</Layout>
void createInertiaApp({
  serverHead: true,
  http: staticClient(),
  resolve: (name) => ({ Recipe, Recipes })[name],
})
