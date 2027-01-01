import {
  CalendarCheck,
  ClipboardCheck,
  Dumbbell,
  Ruler,
  Scale,
  TrendingUp,
  Utensils
} from 'lucide-react'
import type { HubModule } from '..'
import { DiaryPage } from './DiaryPage'
import { FoodPage } from './FoodPage'
import { HealthLayout } from './HealthLayout'
import { HealthNotifier } from './HealthNotifier'
import { MeasuresPage } from './MeasuresPage'
import { loadHealthNotices } from './notices'
import { ReviewPage } from './ReviewPage'
import { SummaryPage } from './SummaryPage'
import { TrainingPage } from './TrainingPage'
import { WeightPage } from './WeightPage'

export const healthModule: HubModule = {
  path: 'salud',
  name: 'Salud',
  Layout: HealthLayout,
  Background: HealthNotifier,
  notices: { load: loadHealthNotices },
  pages: [
    { path: 'diario', name: 'Diario', icon: CalendarCheck, element: <DiaryPage /> },
    { path: 'entrenos', name: 'Entrenos', icon: Dumbbell, element: <TrainingPage /> },
    { path: 'resumen', name: 'Resumen', icon: TrendingUp, element: <SummaryPage /> },
    { path: 'peso', name: 'Peso', icon: Scale, element: <WeightPage /> },
    { path: 'medidas', name: 'Medidas', icon: Ruler, element: <MeasuresPage /> },
    {
      path: 'revision',
      name: 'Revisión semanal',
      icon: ClipboardCheck,
      element: <ReviewPage />
    },
    { path: 'comida', name: 'Comida', icon: Utensils, element: <FoodPage /> }
  ]
}
