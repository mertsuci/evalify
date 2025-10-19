import Head from 'next/head'
import Image from 'next/image'
import logo from '../Images/Logo.png'
import React, { useState } from 'react'
import { useRouter } from 'next/router'
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const UPDATE_USER_PROFILE_ENDPOINT = '/api/auth/users/me/'; // adjust if different

const getToken = () => {
  try { return localStorage.getItem('authToken') || '' } catch { return '' }
};

// optional: pretty-print DRF/FastAPI field errors
const extractErrorMessage = async (res: Response) => {
  try {
    const data = await res.json();
    if (typeof data === 'string') return data;
    if (data?.detail) return data.detail;
    // e.g., {first_name: ["This field is required."] ...}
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
  const [firstName, setFirstName] = useState('John')
  const [lastName, setLastName] = useState('Doe')
  const [email, setEmail] = useState('user@example.com')
  const [title] = useState('participant') // readonly
  const [organization, setOrganization] = useState('')

  const handleSave = async () => {
  const token = getToken();
  if (!token) {
    alert('You must be logged in to update your profile.');
    return;
  }

  // ✅ Send all fields
  const payload = {
    first_name: firstName,
    last_name: lastName,
    email: email,
    organization: organization,
  };

  try {
    const res = await fetch(`${API}${UPDATE_USER_PROFILE_ENDPOINT}`, {
      method: 'PATCH', // use 'PUT' if backend requires full replacement
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      alert('Profile updated successfully.');
      router.push('/home');
      return;
    }

    const msg = await extractErrorMessage(res);
    alert(`Update failed: ${msg}`);
  } catch (e: any) {
    alert('Update failed: ' + (e?.message || 'unknown'));
  }
};
  const handleCancel = () => router.push('/home')
  const handleDelete = () => {
    if (confirm('Delete account?')) {
      ;(async () => {
        const token = localStorage.getItem('authToken')
        const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
        try {
          const res = await fetch(`${base}/api/auth/user/`, {
            method: 'DELETE',
            headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
          })
          if (res.ok || res.status === 204) {
            try { localStorage.removeItem('authToken'); localStorage.removeItem('userEmail') } catch (_) {}
            alert('Account deleted')
            router.push('/')
          } else {
            const d = await res.json().catch(() => null)
            alert('Delete failed: ' + (d?.detail || `(${res.status})`))
          }
        } catch (e: any) {
          alert('Delete failed: ' + (e?.message || 'unknown'))
        }
      })()
    }
  }

  return (
    <div style={{ fontFamily: 'Inter, system-ui, sans-serif', minHeight: '100vh', background: '#f6f8fa' }}>
      <Head>
        <title>Update Profile</title>
      </Head>

      <header style={{ display: 'flex', alignItems: 'center', padding: '10px 18px', background: '#4d9decff', color: 'white' }}>
        <div style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }} onClick={() => router.push('/home')}>
          <Image src={logo} alt="Evalify" width={90} height={45} />
        </div>
      </header>

      <main style={{ padding: 20 }}>
        <div style={{ maxWidth: 720, margin: '24px auto', background: 'white', padding: 20, borderRadius: 8 }}>
          <h2>Update profile</h2>

          <div style={{ marginTop: 12 }}>
            <label>First name</label>
            <input value={firstName} onChange={(e) => setFirstName(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} />
          </div>

          <div style={{ marginTop: 12 }}>
            <label>Last name</label>
            <input value={lastName} onChange={(e) => setLastName(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} />
          </div>

          <div style={{ marginTop: 12 }}>
            <label>Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} />
          </div>

          <div style={{ marginTop: 12 }}>
            <label>Title (readonly)</label>
            <input value={title} readOnly style={{ width: '100%', padding: 8, marginTop: 6, background: '#f1f5f9' }} />
          </div>

          <div style={{ marginTop: 12 }}>
            <label>Organization</label>
            <input value={organization} onChange={(e) => setOrganization(e.target.value)} style={{ width: '100%', padding: 8, marginTop: 6 }} />
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
            <button onClick={handleSave} style={{ padding: '10px 14px', background: '#2b6cb0', color: 'white', border: 'none', borderRadius: 6 }}>Save</button>
            <button onClick={handleCancel} style={{ padding: '10px 14px', borderRadius: 6 }}>Cancel</button>
            <button onClick={handleDelete} style={{ padding: '10px 14px', borderRadius: 6, color: '#c53030', border: '1px solid #fecaca' }}>Delete account</button>
          </div>
        </div>
      </main>
    </div>
  )
}
