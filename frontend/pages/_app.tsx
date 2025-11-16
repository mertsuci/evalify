import '../styles/globals.css'
import type { AppProps } from 'next/app'
import { AuthProvider } from '../contexts/AuthContext'
import { StudiesProvider } from '../contexts/StudiesContext'
import { ArtifactsProvider } from '../contexts/ArtifactsContext'
import { NotificationProvider } from '../contexts/NotificationContext'

export default function MyApp({ Component, pageProps }: AppProps) {
  return (
    <NotificationProvider>
      <AuthProvider>
        <StudiesProvider>
          <ArtifactsProvider>
            <Component {...pageProps} />
          </ArtifactsProvider>
        </StudiesProvider>
      </AuthProvider>
    </NotificationProvider>
  )
}
