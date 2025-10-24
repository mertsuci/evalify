import '../styles/globals.css'
import type { AppProps } from 'next/app'
import { AuthProvider } from '../contexts/AuthContext'
import { StudiesProvider } from '../contexts/StudiesContext'
import { ArtifactsProvider } from '../contexts/ArtifactsContext'

export default function MyApp({ Component, pageProps }: AppProps) {
  return (
    <AuthProvider>
      <StudiesProvider>
        <ArtifactsProvider>
          <Component {...pageProps} />
        </ArtifactsProvider>
      </StudiesProvider>
    </AuthProvider>
  )
}
