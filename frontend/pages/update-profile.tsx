import Head from 'next/head'
import Image from 'next/image'
import logo from '../Images/Logo.png'
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '../contexts/AuthContext'


// ==== config
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const ME_ENDPOINT = '/api/auth/users/me/';        // GET current user, PATCH to update
const DELETE_USER_ENDPOINT = '/api/auth/users/me/delete/'; // DELETE current user (optional)

// ==== utils
const getToken = () => {
  try { return localStorage.getItem('authToken') || '' } catch { return '' }
};

const extractErrorMessage = async (res: Response) => {
  try {
    const data = await res.json();
    if (typeof data === 'string') return data;
    if (data?.detail) return data.detail;
    const parts: string[] = [];
    Object.entries(data || {}).forEach(([k, v]) => {
      if (Array.isArray(v)) parts.push(`${k}: ${v.join(', ')}`);
      else if (typeof v === 'string') parts.push(`${k}: ${v}`);
    });
    return parts.join(' | ') || `(${res.status})`;
  } catch {
    try { return await res.text() } catch { return `(${res.status})` }
  }
};

export default function UpdateProfile() {
  const router = useRouter()

  // form state
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [organization, setOrganization] = useState('')
  const { user, updateUser } = useAuth(); // varsa
  // ui state
  const [loading, setLoading] = useState(true)     // initial fetch
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // --- Prefill from backend on mount
  useEffect(() => {
    // 0) Context varsa hemen doldur (mock'u bastırır)
    if (user) {
      setFirstName(user.first_name ?? '');
      setLastName(user.last_name ?? '');
      setEmail(user.email ?? '');
      setOrganization(user.organization ?? '');
    }

    const token = getToken();
    if (!token) {
      router.replace('/');
      return;
    }

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${API}${ME_ENDPOINT}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          setError('Session expired. Please log in again.');
          router.replace('/');
          return;
        }
        if (!res.ok) {
          const msg = await extractErrorMessage(res);
          setError(`Failed to load profile: ${msg}`);
          return;
        }
        const me = await res.json();

        // 1) Backend geldi → formu backend ile overwrite et
        setFirstName(me.first_name ?? me.firstName ?? '');
        setLastName(me.last_name ?? me.lastName ?? '');
        setEmail(me.email ?? '');
        setOrganization(me.organization ?? me.org ?? '');

        // 2) (opsiyonel) Context'i de güncelle ki her yer aynı veriyi görsün
        if (updateUser) {
          updateUser({
            first_name: me.first_name ?? me.firstName ?? '',
            last_name: me.last_name ?? me.lastName ?? '',
            email: me.email ?? '',
            organization: me.organization ?? me.org ?? '',
          });
        }
      } catch (e: any) {
        setError(`Failed to load profile: ${e?.message || 'network error'}`);
      } finally {
        setLoading(false);
      }
    })();
    // user bağımlılığı dahil: Context değişirse tekrar prefill olur
  }, [router, user]);


  // --- Save (PATCH) to backend
  const handleSave = async () => {
    const token = getToken();
    if (!token) {
      alert('You must be logged in to update your profile.')
      return
    }
    setSaving(true)
    setError(null)

    // Send all fields
    const payload = {
      first_name: firstName,
      last_name: lastName,
      email,
      organization,
    }

    try {
      const res = await fetch(`${API}${ME_ENDPOINT}`, {
        method: 'PATCH', // use 'PUT' if your API requires full replacement
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        const updated = await res.json().catch(() => payload);
        // Context’i güncelle (mock’u tamamen kaldır)
        if (updateUser) {
          updateUser({
            first_name: updated.first_name ?? firstName,
            last_name:  updated.last_name  ?? lastName,
            email:      updated.email      ?? email,
            organization: updated.organization ?? organization,
          });
        }
        alert('Profile updated successfully.');
        router.push('/home');
        return;
      }
      const msg = await extractErrorMessage(res)
      setError(`Update failed: ${msg}`)
      alert(`Update failed: ${msg}`)
    } catch (e: any) {
      const msg = e?.message || 'unknown'
      setError(`Update failed: ${msg}`)
      alert(`Update failed: ${msg}`)
    } finally {
      setSaving(false)
    }
  }

  // --- Delete (optional: keeps your prior logic but aligns endpoint)
    const handleDelete = () => {
    if (!confirm('Are you sure you want to delete your account? This action cannot be undone.')) return;

    (async () => {
      const token = getToken();
      if (!token) {
        alert('Not authenticated.');
        router.push('/');
        return;
      }

      try {
        // Kullanıcı bilgilerini body'ye ekle
        const payload = {
          first_name: firstName,
          last_name: lastName,
          email: email,
          organization,
          // Role bilgisi varsa onu da gönderebiliriz:
          // role: user?.role || '',
        };

        const res = await fetch(`${API}${DELETE_USER_ENDPOINT}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload), // 🔹 kullanıcı bilgilerini gönderiyoruz
        });

        if (res.ok || res.status === 204) {
          try {
            localStorage.removeItem('authToken');
            localStorage.removeItem('refreshToken');
            localStorage.removeItem('userEmail');
          } catch {}
          alert('Your account has been deleted successfully.');
          router.push('/');
        } else {
          const msg = await extractErrorMessage(res);
          alert('Delete failed: ' + msg);
        }
      } catch (e: any) {
        alert('Delete failed: ' + (e?.message || 'unknown'));
      }
    })();
  };


  const handleCancel = () => router.push('/home')

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: '#f6f8fa' }}>
      <Head><title>Update Profile</title></Head>

      <header style={{ display: 'flex', alignItems: 'center', padding: '10px 18px', background: '#4d9decff', color: 'white' }}>
        <div style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }} onClick={() => router.push('/home')}>
          <Image src={logo} alt="Evalify" width={90} height={45} />
        </div>
      </header>

      <main style={{ padding: 20 }}>
        <div style={{ maxWidth: 720, margin: '24px auto', background: 'white', padding: 20, borderRadius: 8 }}>
          <h2>Update profile</h2>

          {loading && <div>Loading your profile...</div>}
          {error && <div style={{ color: '#c53030', background: '#fed7d7', padding: 10, borderRadius: 8, marginTop: 12 }}>{error}</div>}

          {!loading && (
            <>
              <div style={{ marginTop: 12 }}>
                <label>First name</label>
                <input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  style={{ width: '100%', padding: 8, marginTop: 6 }}
                />
              </div>

              <div style={{ marginTop: 12 }}>
                <label>Last name</label>
                <input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  style={{ width: '100%', padding: 8, marginTop: 6 }}
                />
              </div>

              <div style={{ marginTop: 12 }}>
                <label>Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ width: '100%', padding: 8, marginTop: 6 }}
                />
              </div>

              <div style={{ marginTop: 12 }}>
                <label>Organization</label>
                <input
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  style={{ width: '100%', padding: 8, marginTop: 6 }}
                />
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  style={{ padding: '10px 14px', background: '#2b6cb0', color: 'white', border: 'none', borderRadius: 6 }}
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
                <button onClick={handleCancel} style={{ padding: '10px 14px', borderRadius: 6 }}>Cancel</button>
                <button onClick={handleDelete} style={{ padding: '10px 14px', borderRadius: 6, color: '#c53030', border: '1px solid #fecaca' }}>
                  Delete account
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
