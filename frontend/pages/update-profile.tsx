import Head from 'next/head'
import Image from 'next/image'
import logo from '../Images/Logo.png'
import React, { useState } from 'react'
import { useRouter } from 'next/router'

export default function UpdateProfile() {
  const router = useRouter()
  const [firstName, setFirstName] = useState('John')
  const [lastName, setLastName] = useState('Doe')
  const [email, setEmail] = useState('user@example.com')
  const [title] = useState('participant') // readonly
  const [organization, setOrganization] = useState('')

  const handleSave = () => {
    alert('Profile updated (mock)')
    router.push('/home')
  }
  const handleCancel = () => router.push('/home')
  const handleDelete = () => {
    if (confirm('Delete account?')) {
      alert('Account deleted (mock)')
      router.push('/')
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
