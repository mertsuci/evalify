/**
 * Collection API Client
 * Handles all API calls related to artifact collections
 */

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

const getAuthToken = (): string => {
  try {
    return localStorage.getItem('authToken') || ''
  } catch {
    return ''
  }
}

export type Collection = {
  id: number
  name: string
  description: string
  created_at: string
  updated_at: string
  artifact_count: number
}

export type CollectionArtifact = {
  id: number
  title: string
  description: string
  type: string
  file_size: number
  file_hash: string
  programming_language?: string
  generation_method?: string
  author?: string
  created_at: string
  tags: Array<{ id: number; tag_name: string }>
}

export type CollectionDetails = {
  id: number
  name: string
  description: string
  created_at: string
  updated_at: string
  artifact_count: number
  artifacts: CollectionArtifact[]
}

export type PaginatedArtifacts = {
  collection_id: number
  collection_name: string
  total_artifacts: number
  page: number
  page_size: number
  total_pages: number
  artifacts: CollectionArtifact[]
}

/**
 * Create a new collection
 */
export async function createCollection(data: {
  name: string
  description?: string
  artifact_ids?: number[]
}): Promise<Collection> {
  const token = getAuthToken()
  const res = await fetch(`${API}/api/collections/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  })

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: 'Failed to create collection' }))
    throw new Error(error.detail || `HTTP ${res.status}`)
  }

  return res.json()
}

/**
 * List all collections for the current user
 */
export async function listCollections(): Promise<{
  collections: Collection[]
  total: number
}> {
  const token = getAuthToken()
  const res = await fetch(`${API}/api/collections/`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: 'Failed to fetch collections' }))
    throw new Error(error.detail || `HTTP ${res.status}`)
  }

  return res.json()
}

/**
 * Get collection details with all artifacts
 */
export async function getCollection(collectionId: number): Promise<CollectionDetails> {
  const token = getAuthToken()
  const res = await fetch(`${API}/api/collections/${collectionId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: 'Failed to fetch collection' }))
    throw new Error(error.detail || `HTTP ${res.status}`)
  }

  return res.json()
}

/**
 * Get collection artifacts with pagination
 */
export async function getCollectionArtifacts(
  collectionId: number,
  options?: {
    page?: number
    page_size?: number
    sort_by?: 'created_at' | 'title' | 'type' | 'file_size'
    sort_order?: 'asc' | 'desc'
  }
): Promise<PaginatedArtifacts> {
  const token = getAuthToken()
  const params = new URLSearchParams()

  if (options?.page) params.append('page', options.page.toString())
  if (options?.page_size) params.append('page_size', options.page_size.toString())
  if (options?.sort_by) params.append('sort_by', options.sort_by)
  if (options?.sort_order) params.append('sort_order', options.sort_order)

  const url = `${API}/api/collections/${collectionId}/artifacts?${params.toString()}`
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: 'Failed to fetch collection artifacts' }))
    throw new Error(error.detail || `HTTP ${res.status}`)
  }

  return res.json()
}

/**
 * Update collection name and/or description
 */
export async function updateCollection(
  collectionId: number,
  data: {
    name?: string
    description?: string
  }
): Promise<{ message: string; collection: Collection }> {
  const token = getAuthToken()
  const res = await fetch(`${API}/api/collections/${collectionId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  })

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: 'Failed to update collection' }))
    throw new Error(error.detail || `HTTP ${res.status}`)
  }

  return res.json()
}

/**
 * Delete a collection (artifacts are preserved)
 */
export async function deleteCollection(
  collectionId: number
): Promise<{ message: string; deleted_id: number }> {
  const token = getAuthToken()
  const res = await fetch(`${API}/api/collections/${collectionId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: 'Failed to delete collection' }))
    throw new Error(error.detail || `HTTP ${res.status}`)
  }

  return res.json()
}

/**
 * Add multiple artifacts to a collection
 */
export async function addArtifactsToCollection(
  collectionId: number,
  artifactIds: number[]
): Promise<{
  message: string
  collection_id: number
  added_count: number
  total_artifacts: number
}> {
  const token = getAuthToken()
  const res = await fetch(`${API}/api/collections/${collectionId}/artifacts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ artifact_ids: artifactIds }),
  })

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: 'Failed to add artifacts to collection' }))
    throw new Error(error.detail || `HTTP ${res.status}`)
  }

  return res.json()
}

/**
 * Remove multiple artifacts from a collection (artifacts not deleted, just unlinked)
 */
export async function removeArtifactsFromCollection(
  collectionId: number,
  artifactIds: number[]
): Promise<{
  message: string
  collection_id: number
  removed_count: number
  total_artifacts: number
}> {
  const token = getAuthToken()
  const res = await fetch(`${API}/api/collections/${collectionId}/artifacts`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ artifact_ids: artifactIds }),
  })

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: 'Failed to remove artifacts from collection' }))
    throw new Error(error.detail || `HTTP ${res.status}`)
  }

  return res.json()
}
