import { createInertiaApp, Link, usePage, useRemember, type ResolvedComponent } from '@inertiajs/react'
import { published, staticOptions } from 'russet-inertia'
import { createContext, useContext, useState } from 'react'

type Details = { photo: string; style: string; minutes: number; ingredients: string[] }
type RecipeLink = { title: string; href: string }
type Neighbor = { title: string; permalink: string }
type Card = RecipeLink & Details & { description: string }
type RecipeProps = {
  page: { title: string; slug: string; data: Details; next: Neighbor | null }
  content: string
}

const Servings = createContext<[string, (size: string) => void] | null>(null)
function usePath() {
  const { russet } = usePage<{ russet?: { base: string } }>().props
  return (path: string) => published(russet?.base ?? '/', path)
}

function Layout({ children }: { children: React.ReactNode }) {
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

function Recipes({ cards }: { cards: Card[] }) {
  const path = usePath()
  const [query, setQuery] = useRemember('', 'recipes.search')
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

function Recipe({ page, content }: RecipeProps) {
  const path = usePath()
  const servings = useContext(Servings)
  if (!servings) throw new Error('Recipe requires the cookbook layout')
  const [size, setSize] = servings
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
      {page.next && (
        <p>
          <Link rel="next" href={path(page.next.permalink)}>
            Try {page.next.title} →
          </Link>
        </p>
      )}
    </article>
  )
}

const pages: Record<string, ResolvedComponent> = { Recipe, Recipes }
Recipe.layout = Recipes.layout = (page: React.ReactNode) => <Layout>{page}</Layout>
void createInertiaApp({
  serverHead: true,
  ...staticOptions(),
  resolve: (name) => pages[name],
})
