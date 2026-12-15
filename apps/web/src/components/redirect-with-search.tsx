import { Navigate, useLocation } from 'react-router-dom'

/** Endereço antigo que mudou de nome: leva ao novo sem perder a query (`?month=`). */
export function RedirectWithSearch({ to }: { to: string }) {
  const { search } = useLocation()
  return <Navigate to={`${to}${search}`} replace />
}
