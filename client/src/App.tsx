import { useEffect, useState } from 'react'

// Placeholder page: proves the client can reach the server through the Vite proxy.
function App() {
  const [status, setStatus] = useState('checking…')

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: { status: string }) => setStatus(data.status))
      .catch(() => setStatus('unreachable'))
  }, [])

  return (
    <main>
      <h1>LiftLog</h1>
      <p>Server: {status}</p>
    </main>
  )
}

export default App
