import { type Dashboard, getDashboard } from './http/dashboard'

export function dashboardQuery() {
  return {
    queryKey: ['dashboard'] as const,
    queryFn: (): Promise<Dashboard> => getDashboard(),
  }
}
