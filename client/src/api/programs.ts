import { apiFetch } from './client'

// Sets when the block's Week 1 starts (#73). The server checks it falls on Week 1's first weekday.
export async function setProgramStart(programId: number, startsOn: string): Promise<void> {
  await apiFetch(`/programs/${programId}`, { method: 'PATCH', body: JSON.stringify({ startsOn }) })
}
