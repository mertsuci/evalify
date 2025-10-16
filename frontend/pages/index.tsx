import Head from 'next/head'

export default function Home() {
  return (
    <div className="container">
      <Head>
        <title>Evalify - Example Page</title>
        <meta name="description" content="Sample Next.js page for Evalify project" />
      </Head>

      <main>
        <h1>Welcome to Evalify 👋</h1>
        <p>This is a minimal example Next.js page created for the project.</p>

        <section className="card">
          <h2>Features</h2>
          <ul>
            <li>Server-side rendering (Next.js)</li>
            <li>TypeScript-ready setup</li>
            <li>Simple global styles</li>
          </ul>
        </section>
      </main>

      <footer>
        <small>Frontend scaffold added by assistant</small>
      </footer>
    </div>
  )
}
