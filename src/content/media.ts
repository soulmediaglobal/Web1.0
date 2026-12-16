import minerbaOneVisual from '../assets/projects/minerba-one.webp'
import briCommandCenterVisual from '../assets/projects/bri-command-center.webp'
import networkMonitoringVisual from '../assets/projects/network-monitoring.webp'
import apartmentTenantVisual from '../assets/projects/apartment-tenant-management.webp'
import carsworldDashboardVisual from '../assets/projects/carsworld-ai-dashboard.webp'
import nationalCommandCenterVisual from '../assets/projects/national-command-center.webp'
import preciousContractorVisual from '../assets/projects/precious-contractor-profile.webp'
import strategyVisual from '../assets/services/strategy.webp'
import productVisual from '../assets/services/product.webp'
import aiIntegrationVisual from '../assets/services/ai-integration.webp'
import cloudPlatformVisual from '../assets/services/cloud-platform.webp'
import rayhanImg from '../assets/ray.webp'
import tomyImg from '../assets/tomy.webp'
import nadiaSample from '../assets/team-samples/nadia-aulia.webp'
import dimasSample from '../assets/team-samples/dimas-prakoso.webp'
import keishaSample from '../assets/team-samples/keisha-mahendra.webp'
import rakaSample from '../assets/team-samples/raka-adinata.webp'
import { supabase } from '../lib/supabase'

const peoplePhotoPrefix = 'storage://people/'
const workImagePrefix = 'storage://work/'

const existingMedia: Record<string, string> = {
  'projects/minerba-one.png': minerbaOneVisual, 'projects/bri-command-center.png': briCommandCenterVisual,
  'projects/network-monitoring.png': networkMonitoringVisual, 'projects/apartment-tenant-management.png': apartmentTenantVisual,
  'projects/carsworld-ai-dashboard.png': carsworldDashboardVisual, 'projects/national-command-center.png': nationalCommandCenterVisual,
  'projects/precious-contractor-profile.png': preciousContractorVisual, 'services/strategy.png': strategyVisual,
  'services/product.png': productVisual, 'services/ai-integration.png': aiIntegrationVisual,
  'services/cloud-platform.png': cloudPlatformVisual, 'leadership/ray.png': rayhanImg, 'leadership/tomy.png': tomyImg,
  'team-samples/nadia-aulia.png': nadiaSample, 'team-samples/dimas-prakoso.png': dimasSample,
  'team-samples/keisha-mahendra.png': keishaSample, 'team-samples/raka-adinata.png': rakaSample,
}
export function resolveMedia(path: string | null): string {
  if (!path) return ''
  if (path.startsWith(peoplePhotoPrefix) && supabase) {
    return supabase.storage.from('people').getPublicUrl(path.slice(peoplePhotoPrefix.length)).data.publicUrl
  }
  if (path.startsWith(workImagePrefix) && supabase) {
    return supabase.storage.from('work').getPublicUrl(path.slice(workImagePrefix.length)).data.publicUrl
  }
  return existingMedia[path] ?? path
}
