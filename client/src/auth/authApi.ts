import { ApiError, apiFetch } from '../api/client'

export type User = { id: number; email: string }

// The current user, or null if not logged in (401). Other failures are thrown.
export async function getMe(): Promise<User | null> {
  try {
    return await apiFetch<User>('/auth/me')
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null
    throw err
  }
}

export async function login(email: string, password: string): Promise<User> {
  return (await apiFetch<User>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }))!
}

export async function register(email: string, password: string): Promise<User> {
  return (await apiFetch<User>('/auth/register', { method: 'POST', body: JSON.stringify({ email, password }) }))!
}

export async function logout(): Promise<void> {
  await apiFetch('/auth/logout', { method: 'POST' })
}
