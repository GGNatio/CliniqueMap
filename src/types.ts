export type ClinicCategory = 'urgence' | 'veterinaire'

export type AnimalType = 'petits_mammiferes' | 'oiseaux' | 'reptiles'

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
]

export const ANIMAL_LABELS: Record<AnimalType, string> = {
  petits_mammiferes: 'Petits mammifères',
  oiseaux: 'Oiseaux',
  reptiles: 'Reptiles',
}

export function formatAnimals(animals: AnimalType[] | undefined): string {
  if (!animals?.length) return 'Espèces non renseignées'
  return animals.map((a) => ANIMAL_LABELS[a]).join(' · ')
}
