import { createBrowserRouter } from 'react-router-dom'

import { AppLayout } from '@/components/app-layout'
import { ProtectedRoute } from '@/components/protected-route'
import { RedirectWithSearch } from '@/components/redirect-with-search'
import { AdvisorPage } from '@/pages/advisor'
import { CardDetail } from '@/pages/card-detail'
import { Cards } from '@/pages/cards'
import { Connections } from '@/pages/connections'
import { GoalDetailPage } from '@/pages/goal-detail'
import { GoalNewPage } from '@/pages/goal-new'
import { GoalsPage } from '@/pages/goals'
import { HoldingsPage } from '@/pages/holdings'
import { Home } from '@/pages/home'
import { Login } from '@/pages/login'
import { NotificationsPage } from '@/pages/notifications'
import { OnboardingPage } from '@/pages/onboarding'
import { PayslipDetail } from '@/pages/payslip-detail'
import { Payslips } from '@/pages/payslips'
import { PlanningPage } from '@/pages/planning'
import { Profile } from '@/pages/profile'
import { Recurring } from '@/pages/recurring'
import { Register } from '@/pages/register'
import { ReportPage } from '@/pages/report'
import { Transactions } from '@/pages/transactions'
import { Welcome } from '@/pages/welcome'

export const router = createBrowserRouter([
  { path: '/comecar', element: <Welcome /> },
  { path: '/login', element: <Login /> },
  { path: '/register', element: <Register /> },
  {
    element: <ProtectedRoute />,
    children: [
      // Fora do layout: o onboarding ocupa a tela toda.
      { path: '/boas-vindas', element: <OnboardingPage /> },
      {
        element: <AppLayout />,
        children: [
          { path: '/', element: <Home /> },
          { path: '/transacoes', element: <Transactions /> },
          { path: '/consultor', element: <AdvisorPage /> },
          { path: '/metas', element: <GoalsPage /> },
          { path: '/metas/nova', element: <GoalNewPage /> },
          { path: '/metas/:id', element: <GoalDetailPage /> },
          { path: '/avisos', element: <NotificationsPage /> },
          { path: '/perfil', element: <Profile /> },
          { path: '/relatorio', element: <ReportPage /> },
          { path: '/analise', element: <RedirectWithSearch to="/relatorio" /> },
          { path: '/planejamento', element: <PlanningPage /> },
          {
            path: '/limites',
            element: <RedirectWithSearch to="/planejamento" />,
          },
          { path: '/cartoes', element: <Cards /> },
          { path: '/cartoes/:id', element: <CardDetail /> },
          { path: '/recorrentes', element: <Recurring /> },
          { path: '/holerites', element: <Payslips /> },
          { path: '/holerites/:id', element: <PayslipDetail /> },
          { path: '/conexoes', element: <Connections /> },
          { path: '/patrimonio', element: <HoldingsPage /> },
        ],
      },
    ],
  },
])
