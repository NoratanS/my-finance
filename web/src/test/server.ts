import { setupServer } from 'msw/node'
import { savedInsightsListed } from '@/test/savedInsightHandlers'

// Nothing saved, unless a test says otherwise: the Insights page always asks for its saved insights.
export const server = setupServer(savedInsightsListed())
