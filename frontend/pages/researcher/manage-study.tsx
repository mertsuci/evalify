import Link from 'next/link'
import React from 'react'

export default function ManageStudyPage() {
  return (
    <div className="min-h-screen bg-white p-6">
      <header className="mb-4">
        <h1 className="text-2xl font-semibold">Manage Studies</h1>
        <p className="text-sm text-gray-600">Edit study content like a simple document editor.</p>
      </header>

      <div className="relative">
        <div className="border rounded shadow-sm p-6 max-w-4xl mx-auto" style={{ minHeight: 400 }}>
          <div className="mb-4 flex gap-2">
            <button className="px-3 py-1 border rounded text-sm">B</button>
            <button className="px-3 py-1 border rounded text-sm">I</button>
            <button className="px-3 py-1 border rounded text-sm">U</button>
            <button className="px-3 py-1 border rounded text-sm">H1</button>
            <button className="px-3 py-1 border rounded text-sm">Bullet</button>
          </div>

          <div contentEditable className="prose max-w-none min-h-[260px]" suppressContentEditableWarning>
            <h2>Study Title</h2>
            <p>Start writing your study plan here. This area behaves like a simple document editor.</p>
          </div>
        </div>

        <Link href="/researcher/create-study">
          <a className="fixed right-8 bottom-8 bg-blue-600 text-white rounded-full w-14 h-14 flex items-center justify-center text-2xl shadow-lg">+
          </a>
        </Link>
      </div>
    </div>
  )
}
