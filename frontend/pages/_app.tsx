import '../styles/globals.css'
import type { AppProps } from 'next/app'
import { AuthProvider } from '../contexts/AuthContext'
import { StudiesProvider } from '../contexts/StudiesContext'

export default function MyApp({ Component, pageProps }: AppProps) {
  return (
    <AuthProvider>
      <StudiesProvider>
        <Component {...pageProps} />
      </StudiesProvider>
    </AuthProvider>
  )
}
