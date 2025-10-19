import Head from 'next/head';
import Image from 'next/image'
import React, { useEffect, useState } from 'react';
import logo from '../Images/Logo.png'
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
// We use 'next/router' for Pages Router structure. 
// If you are using App Router, change this to 'next/navigation'.
import { useRouter } from 'next/router'; 
// --- MOCK API Layer ---
// This simulates the successful response structure expected from the Django JWT endpoint.
const MOCK_API_RESPONSE = {
    access: 'mock_jwt_access_token_1234567890',
    refresh: 'mock_jwt_refresh_token_abcdefg',
};

const mockLogin = (user: string, pass: string) => {
    return new Promise((resolve, reject) => {
        // Simulate network delay
        setTimeout(() => {
            // Success condition: Username 'User name' and Password '********'
            if (user === 'User name' && pass === '********') {
                resolve({ data: MOCK_API_RESPONSE });
            } else {
                // Failure condition: Simulates Django 401 Unauthorized error
                reject({ 
                    response: { 
                        data: { detail: 'No active account found with the given credentials' } 
                    } 
                });
            }
        }, 1000); 
    });
};
// -----------------------------------

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const [showRegisteredInfo, setShowRegisteredInfo] = useState(false)
  const [showLoggedOutInfo, setShowLoggedOutInfo] = useState(false)

  useEffect(() => {
    if (router.query.registered === '1') {
      setShowRegisteredInfo(true)
      // remove the query param without adding a new history entry
      const { registered, ...rest } = router.query
      router.replace({ pathname: router.pathname, query: rest }, undefined, { shallow: true })
      // auto-hide after 5 seconds
      const t = setTimeout(() => setShowRegisteredInfo(false), 5000)
      return () => clearTimeout(t)
    }
    if (router.query.logged_out === '1') {
      setShowLoggedOutInfo(true)
      const { logged_out, ...rest } = router.query
      router.replace({ pathname: router.pathname, query: rest }, undefined, { shallow: true })
      const t2 = setTimeout(() => setShowLoggedOutInfo(false), 5000)
      return () => clearTimeout(t2)
    }
  }, [router.query])

  // Role -> path eşleme (ihtiyaca göre düzenleyin)

const roleToPath = (role?: string) => {
  switch ((role || '').toLowerCase()) {
    case 'Participant': return '/participant/home';
    case 'Researcher': return '/researcher/home';
    case 'Reviewer': return '/reviewer/home';
    case 'Project Manager': return '/project-manager/home';
    default: return '/home';
  }
};

// JWT içinden claim okumak isterseniz (ör. "role" claim'i varsa)
const decodeJwt = (token: string): any | null => {
  try {
    const [, payload] = token.split('.');
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return null;
  }
};

// Backend’den profil çek (Authorization: Bearer ...)
const fetchMe = async (apiBase: string, accessToken: string) => {
  const meRes = await fetch(`${apiBase}/api/auth/users/me/`, {
    headers: { 'Authorization': `Bearer ${accessToken}` },
    credentials: 'include',
  });
  if (!meRes.ok) return null;
  try { return await meRes.json(); } catch { return null; }
};

const handleLogin = async (e: React.FormEvent) => {
  e.preventDefault();
  setError('');
  setLoading(true);
  try {
    const res = await fetch(`${API}/api/auth/jwt/create/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: username, password }),
      credentials: 'include',
    });

    if (!res.ok) {
      let msg = `Login failed (${res.status})`;
      try { const d = await res.json(); msg = d.detail || JSON.stringify(d); } catch {}
      setError(msg);
      return;
    }

    // Guard JSON parsing and log body on failure
    let data: any;
    try {
      data = await res.json();
    } catch (err) {
      const text = await res.text().catch(()=>'<no body>');
      console.error('Invalid JSON from /api/auth/jwt/create/:', { status: res.status, headers: [...res.headers], body: text, err });
      setError('Server returned invalid JSON');
      return;
    }

    // Token’ı sakla
    const access = data.access || data.token || '';
    const refresh = data.refresh || '';
    try { localStorage.setItem('authToken', access); } catch {}
    try { localStorage.setItem('refreshToken', refresh); } catch {}
    try { localStorage.setItem('userEmail', username); } catch {}

    // 1) Önce response içinden role var mı?
    let role: string | undefined =
      data.role ||
      data.user?.role ||
      data.user_role;

    // 2) JWT claim’inde role var mı?
    if (!role && access) {
      const decoded = decodeJwt(access);
      role = decoded?.role || decoded?.user_role;
    }

    // 3) Hâlâ yoksa /me çağır
    if (!role && access) {
      const me = await fetchMe(API, access);
      role = me?.role || me?.user?.role || me?.user_role;
    }

    // Role’a göre yönlendir
    const target = roleToPath(role);
    router.replace(target);

  } catch (err: any) {
    setError('Network error while logging in.');
  } finally {
    setLoading(false);
  }
};


  const handleCreateAccount = () => {
    // Implement navigation to the registration page here
    router.push('/register'); 
  };

  return (
    <div style={styles.fullPageContainer}>
      <Head>
        <title>Evalify - Sign In</title>
        <meta name="description" content="Sign In Page for the Evalify Project" />
      </Head>

      {/* Registered info box (top-right) */}
      {showRegisteredInfo && (
        <div style={infoBoxStyles.container} role="status" aria-live="polite">
          <div style={infoBoxStyles.box}>
            Your account was created successfully. Please sign in.
            <button onClick={() => setShowRegisteredInfo(false)} style={infoBoxStyles.closeButton} aria-label="Dismiss">×</button>
          </div>
        </div>
      )}
      {showLoggedOutInfo && (
        <div style={infoBoxStyles.container} role="status" aria-live="polite">
          <div style={infoBoxStyles.box}>
            You have been logged out.
            <button onClick={() => setShowLoggedOutInfo(false)} style={infoBoxStyles.closeButton} aria-label="Dismiss">×</button>
          </div>
        </div>
      )}

      <main style={styles.mainContainer}>
        <div style={styles.card}>
          <div className="intro-hero">
            <Image src={logo} alt="Evalify" width={190} height={100} />
          </div>
          <h1 style={styles.header}>Welcome to Evalify 👋</h1>
          <p style={styles.subHeader}>Please sign in to continue to your dashboard.</p>

          <form onSubmit={handleLogin} style={styles.form}>
            {/* Username/Email Field */}
            <div style={styles.inputGroup}>
              <label htmlFor="username" style={styles.label}>Email</label>
              <input
                id="username"
                type="email"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                disabled={loading}
                placeholder="you@example.com"
                style={styles.input}
              />
            </div>
            
            {/* Password Field */}
            <div style={styles.inputGroup}>
              <label htmlFor="password" style={styles.label}>Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
                placeholder="********"
                style={styles.input}
              />
            </div>
            
            {/* Error Message */}
            {error && <p style={styles.error}>{error}</p>}
            
            {/* Login Button */}
            <button type="submit" disabled={loading} style={buttonStyles.primary}>
              {loading ? 'Signing In...' : 'Sign In'}
            </button>

            {/* Create New Account Button */}
            <button 
                type="button" 
                onClick={handleCreateAccount} 
                disabled={loading} 
                style={buttonStyles.secondary}
            >
              Create New Account
            </button>

            {/* Forgot password (English, bigger and centered) */}
            <button
              type="button"
              onClick={() => router.push('/forgot-password')}
              disabled={loading}
              style={buttonStyles.forgot}
            >
              Forgot password
            </button>
          </form>

          <small style={styles.footerText}>
            Demo credentials for MOCK mode: U: **User name**, P: ************.
          </small>
        </div>
      </main>
    </div>
  );
}

// --- CSS-in-JS Styles ---
const styles: { [key: string]: React.CSSProperties } = {
    fullPageContainer: {
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#eef1f6', // Light background for contrast
        fontFamily: 'Inter, system-ui, sans-serif',
    },
    mainContainer: {
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
    },
    card: {
        backgroundColor: 'white',
        padding: '40px 30px',
        borderRadius: '16px', // Slightly more rounded
        boxShadow: '0 10px 40px rgba(0, 0, 0, 0.1)', // Deeper shadow
        width: '100%',
        maxWidth: '420px',
        textAlign: 'center',
    },
    header: {
        color: '#1a202c',
        marginBottom: '5px',
        fontSize: '28px',
        fontWeight: '800',
    },
    subHeader: {
        color: '#718096',
        marginBottom: '30px',
        fontSize: '15px',
    },
    form: {
        textAlign: 'left',
    },
    inputGroup: {
        marginBottom: '15px',
    },
    label: {
        display: 'block',
        marginBottom: '6px',
        fontWeight: '600',
        color: '#4a5568',
        fontSize: '13px',
    },
    input: {
        width: '100%',
        padding: '12px',
        border: '1px solid #e2e8f0',
        borderRadius: '8px',
        boxSizing: 'border-box',
        fontSize: '15px',
        transition: 'border-color 0.2s',
    },
    error: {
        color: '#c53030',
        backgroundColor: '#fed7d7',
        padding: '10px',
        borderRadius: '8px',
        marginBottom: '15px',
        textAlign: 'center',
        fontSize: '14px',
        fontWeight: '500',
    },
    footerText: {
        display: 'block',
        marginTop: '25px',
        color: '#a0aec0',
        fontSize: '12px',
    },
    forgotLink: {
        display: 'block',
        marginTop: '15px',
        color: '#3182ce',
        fontSize: '14px',
        textAlign: 'center',
        textDecoration: 'none',
        cursor: 'pointer',
        transition: 'color 0.3s',
    } as React.CSSProperties,
};

const buttonStyles = {
    primary: {
        width: '100%',
        padding: '12px',
        backgroundColor: '#3182ce', // Blue
        color: 'white',
        border: 'none',
        borderRadius: '8px',
        cursor: 'pointer',
        fontSize: '16px',
        fontWeight: '600',
        marginTop: '20px',
        transition: 'background-color 0.3s',
    } as React.CSSProperties,
    secondary: {
        width: '100%',
        padding: '12px',
        backgroundColor: 'transparent',
        color: '#3182ce',
        border: '1px solid #3182ce',
        borderRadius: '8px',
        cursor: 'pointer',
        fontSize: '14px',
        fontWeight: '600',
        marginTop: '10px',
        transition: 'background-color 0.3s',
    } as React.CSSProperties,
    forgot: {
      width: '100%',
      padding: '14px',
      backgroundColor: 'transparent',
      color: '#3182ce',
      border: 'none',
      borderRadius: '8px',
      cursor: 'pointer',
      fontSize: '16px',
      fontWeight: '600',
      marginTop: '14px',
      textAlign: 'center',
    } as React.CSSProperties,
};

const infoBoxStyles = {
  container: {
    position: 'fixed',
    top: 16,
    right: 16,
    zIndex: 9999,
  } as React.CSSProperties,
  box: {
    background: '#eef2ff',
    color: '#1e293b',
    padding: '10px 14px',
    borderRadius: 8,
    boxShadow: '0 6px 20px rgba(2,6,23,0.08)',
    fontSize: 13,
    position: 'relative',
  } as React.CSSProperties,
  closeButton: {
    position: 'absolute',
    right: 8,
    top: 6,
    border: 'none',
    background: 'transparent',
    cursor: 'pointer',
    fontSize: 14,
    lineHeight: '14px',
  } as React.CSSProperties,
}
