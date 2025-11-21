import Head from 'next/head';
import Image from 'next/image'
import React, { useEffect, useState } from 'react';
import logo from '../Images/Logo_black.png'
import { useAuth } from '../contexts/AuthContext'
import { useStudies } from '../contexts/StudiesContext'
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
import { useRouter } from 'next/router'; 
// --- MOCK API Layer ---
// This simulates the successful response structure expected from the Django JWT endpoint.
const MOCK_API_RESPONSE = {
    access: 'mock_jwt_access_token_1234567890',
    refresh: 'mock_jwt_refresh_token_abcdefg',
};

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { setUser } = useAuth();
  const { setStudies, clear: clearStudies } = useStudies();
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
    case 'participant': return '/participant/home';
    case 'researcher': return '/researcher/home';
    case 'reviewer': return '/reviewer/home';
    case 'project_manager': return '/project-manager/home';
    case 'admin': return '/admin/home';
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

const fetchMe = async (apiBase: string, accessToken: string) => {
  try {
    const res = await fetch(`${apiBase}/api/auth/users/me/`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      // credentials: 'include', // sadece cookie/sessiyon kullanıyorsanız açın
    });
    if (!res.ok) return null;            // 401 ise null döner
    return await res.json();             // profil JSON
  } catch {
    return null;
  }
};


const handleLogin = async (e: React.FormEvent) => {
  e.preventDefault();
  setError('');
  setLoading(true);

  // Set default password if empty
  const submittedPassword = password || '12345678';

  try {
    // 1) Token al
    const res = await fetch(`${API}/api/auth/jwt/create/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: username, password: submittedPassword }),
      credentials: 'include',
    });

    if (!res.ok) {
      let msg = `Login failed (${res.status})`;
      try { const d = await res.json(); msg = d.detail || JSON.stringify(d); } catch {}
      setError(msg);
      return;
    }

    // 2) Yanıtı güvenli parse et
    let data: any;
    try {
      data = await res.json();
    } catch (err) {
      const text = await res.text().catch(()=>'<no body>');
      console.error('Invalid JSON from /api/auth/jwt/create/:', { status: res.status, headers: [...res.headers], body: text, err });
      setError('Server returned invalid JSON');
      return;
    }

    // 3) Tokenları sakla
    const access = data.access || data.token || '';
    const refresh = data.refresh || '';
    try { localStorage.setItem('authToken', access); } catch {}
    try { localStorage.setItem('refreshToken', refresh); } catch {}
    try { localStorage.setItem('userEmail', username); } catch {}

    // 4) Rolü tespit et: response → jwt
    let role: string | undefined =
      data.role ||
      data.user?.role ||
      data.user_role;

    if (!role && access) {
      const decoded = decodeJwt(access);
      role = decoded?.role || decoded?.user_role;
    }

    // 5) /me çağır (profil)
    let me: any = null;
    if (access) me = await fetchMe(API, access);

    // 6) Rol yoksa /me'den al
    if (!role && me) role = me.role || me.user?.role || me.user_role;

  // 7) Profil alanlarını farklı isimlere göre eşle
    const raw = me || {};
    const first =
      raw.first_name ??
      raw.first_name ??
      raw.given_name ??
      (typeof raw.full_name === 'string' ? raw.full_name.split(' ')[0] : '') ??
      '';
    const last =
      raw.last_name ??
      raw.last_name ??
      raw.family_name ??
      (typeof raw.full_name === 'string' ? raw.full_name.split(' ').slice(1).join(' ') : '') ??
      '';
    const org =
      raw.organization ??
      raw.org ??
      raw.company ??
      raw.affiliation ??
      '';

    const emailVal = raw.email || username;

  // 8) AuthContext’e yaz
    setUser({
      first_name: first || '',
      last_name:  last  || '',
      role:       role  || '',
      email:      emailVal,
      organization: org || '',
      password:   password, // sadece RAM’de; storage’a yazma
    });

    // 9) Oturum içeriğini doldur (studies/artifacts)
    try {
      if (access) {
        const resProjects = await fetch(`${API}/api/projects/`, {
          headers: { Authorization: `Bearer ${access}` },
        })
        if (resProjects.ok) {
          const projects = await resProjects.json()
          // Minimal shape normalization
          const normalized = Array.isArray(projects) ? projects.map((p: any) => ({
            id: p.id,
            title: p.title || p.name || 'Untitled',
            description: p.description || '',
            artifacts_count: p.artifacts_count || 0,
            participants_count: p.participants_count || 0,
          })) : []
          setStudies(normalized)
        } else {
          clearStudies()
        }
      }
    } catch {
      clearStudies()
    }

    // 10) Yönlendir
    const target = roleToPath(role)
    router.replace(target)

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
    <div style={styles.fullPageContainer} className="auth-page">
      <Head>
        <title >Evalify - Sign In</title>
        <meta name="description" content="Sign In Page for the Evalify Project"/>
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
                //required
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
                //required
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
            Official Evalify Project &copy; {new Date().getFullYear()}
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
        color: '#000000 !important',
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
        color: '#000000 !important',
        fontSize: '13px',
    },
    input: {
        background: 'white !important',
        color: '#000000 !important',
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
        fontSize: '14px',
    },
    forgotLink: {
        display: 'block',
        marginTop: '15px',
        color: '#B0003A',
        fontSize: '14px',
        textAlign: 'center',
        textDecoration: 'none',
        cursor: 'pointer',
        transition: 'color 0.3s',
    } as React.CSSProperties,
};
//Sign in, forgot password, create account button styles
const buttonStyles = {
    primary: {
        width: '100%',
        padding: '12px',
    backgroundColor: '#6366f1', // Login button white per spec
        color: 'white',
        border: '1px solid #B0003A',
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
        color: '#B0003A',
        border: '1px solid #B0003A',
        borderRadius: '8px',
        cursor: 'pointer',
        fontSize: '16px',
        fontWeight: '600',
        marginTop: '10px',
        transition: 'background-color 0.3s',
    } as React.CSSProperties,
    forgot: {
      width: '100%',
      padding: '12px',
      backgroundColor: 'transparent',
      color: '#B0003A',
      border: '1px solid #B0003A',
      borderRadius: '8px',
      cursor: 'pointer',
      fontSize: '16px',
      fontWeight: '600',
      marginTop: '10px',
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
