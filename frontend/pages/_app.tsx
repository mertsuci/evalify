import '../styles/globals.css'
import type { AppProps } from 'next/app'
import { AuthProvider } from '../contexts/AuthContext'
import { StudiesProvider } from '../contexts/StudiesContext'
import { ArtifactsProvider } from '../contexts/ArtifactsContext'
import { NotificationProvider } from '../contexts/NotificationContext'
import { ThemeProvider } from '../contexts/ThemeContext'

export default function MyApp({ Component, pageProps }: AppProps) {
  return (
    <ThemeProvider>
      <NotificationProvider>
        <AuthProvider>
          <StudiesProvider>
            <ArtifactsProvider>
              <Component {...pageProps} />
            </ArtifactsProvider>
          </StudiesProvider>
        </AuthProvider>
      </NotificationProvider>
    </ThemeProvider>
  )
}
