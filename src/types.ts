export type ClinicCategory = 'urgence' | 'veterinaire'

export type AnimalType =
  | 'petits_mammiferes'
  | 'oiseaux'
  | 'reptiles'
  | 'furets'
  | 'nac_exotiques'

export type ClinicService = 'chirurgie' | 'hospitalisation'

export interface Clinic {
  id: string
  name: string
  address: string
  phone?: string
  email?: string
  notes?: string
  category: ClinicCategory
  /** Espèces prises en charge */
  animals: AnimalType[]
  /** Services / capacités particulières */
  services: ClinicService[]
  /** Clinique que vous recommandez particulièrement */
  recommended: boolean
  lat: number
  lng: number
}

export interface ClientLocation {
  label: string
  lat: number
  lng: number
}

export interface ClinicWithDistance extends Clinic {
  distanceKm: number
  durationMin?: number
}

export const CATEGORY_LABELS: Record<ClinicCategory, string> = {
  urgence: "Centre d'urgence",
  veterinaire: 'Clinique vétérinaire',
}

export const ANIMAL_TYPES: AnimalType[] = [
  'petits_mammiferes',
  'oiseaux',
  'reptiles',
  'furets',
  'nac_exotiques',
]

export const ANIMAL_LABELS: Record<AnimalType, string> = {
  petits_mammiferes: 'Petits mammifères',
  oiseaux: 'Oiseaux',
  reptiles: 'Reptiles',
  furets: 'Furets',
  nac_exotiques: 'NAC exotiques',
}

export const CLINIC_SERVICES: ClinicService[] = [
  'chirurgie',
  'hospitalisation',
]

export const SERVICE_LABELS: Record<ClinicService, string> = {
  chirurgie: 'Chirurgie',
  hospitalisation: 'Hospitalisation',
}

export function formatAnimals(animals: AnimalType[] | undefined): string {
  if (!animals?.length) return 'Espèces non renseignées'
  return animals.map((a) => ANIMAL_LABELS[a]).join(' · ')
}

export function formatServices(services: ClinicService[] | undefined): string {
  if (!services?.length) return ''
  return services.map((s) => SERVICE_LABELS[s]).join(' · ')
}
