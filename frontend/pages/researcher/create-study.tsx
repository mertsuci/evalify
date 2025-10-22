import Link from 'next/link'
import { useRouter } from 'next/router'
import React from 'react'

export default function CreateStudyPage() {
  const router = useRouter()

  return (
    <div className="min-h-screen p-8 bg-white">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">Create Study</h1>
        <p className="text-sm text-gray-600">Fill the form to create a new study.</p>
      </header>

      <main>
        <form className="space-y-4 max-w-2xl">
          <div>
            <label className="block text-sm font-medium">Title</label>
            <input className="mt-1 block w-full border rounded p-2" placeholder="Study title" />
          </div>

          <div>
            <label className="block text-sm font-medium">Description</label>
            <textarea className="mt-1 block w-full border rounded p-2" rows={6} placeholder="Short description" />
          </div>

          <div className="flex items-center gap-3">
            <button type="button" className="px-4 py-2 bg-blue-600 text-white rounded">Create</button>
            <Link href="/researcher/manage-study"><a className="text-sm text-gray-600">Go to Manage Studies</a></Link>
          </div>
        </form>
      </main>
    </div>
  )
}
