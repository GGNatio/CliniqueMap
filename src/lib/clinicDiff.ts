import type { Clinic } from '../types'
import {
  ANIMAL_LABELS,
  CATEGORY_LABELS,
  SERVICE_LABELS,
  type AnimalType,
  type ClinicService,
} from '../types'

export type ClinicFieldChange = {
  field: string
  label: string
  before: string
  after: string
}

export interface ClinicsDiff {
  added: Clinic[]
  removed: Clinic[]
  modified: Array<{
    before: Clinic
    after: Clinic
    changes: ClinicFieldChange[]
  }>
  hasChanges: boolean
}

function roundCoord(n: number): number {
  return Math.round(n * 1e6) / 1e6
}

export function clinicFingerprint(clinic: Clinic): string {
  return JSON.stringify({
    name: clinic.name,
    address: clinic.address,
    phone: clinic.phone ?? '',
    email: clinic.email ?? '',
    notes: clinic.notes ?? '',
    category: clinic.category,
    animals: [...(clinic.animals ?? [])].sort(),
    services: [...(clinic.services ?? [])].sort(),
    recommended: Boolean(clinic.recommended),
    lat: roundCoord(clinic.lat),
    lng: roundCoord(clinic.lng),
  })
}

function displayValue(field: string, value: unknown): string {
  if (field === 'category' && typeof value === 'string') {
    return CATEGORY_LABELS[value as Clinic['category']] ?? value
  }
  if (field === 'animals' && Array.isArray(value)) {
    if (!value.length) return '—'
    return value.map((a) => ANIMAL_LABELS[a as AnimalType] ?? a).join(', ')
  }
  if (field === 'services' && Array.isArray(value)) {
    if (!value.length) return '—'
    return value.map((s) => SERVICE_LABELS[s as ClinicService] ?? s).join(', ')
  }
  if (field === 'recommended') return value ? 'Oui' : 'Non'
  if (value == null || value === '') return '—'
  return String(value)
}

const FIELD_LABELS: Record<string, string> = {
  name: 'Nom',
  address: 'Adresse',
  phone: 'Téléphone',
  email: 'Email',
  notes: 'Notes',
  category: 'Catégorie',
  animals: 'Animaux',
  services: 'Services',
  recommended: 'Recommandée',
  lat: 'Latitude',
  lng: 'Longitude',
}

export function fieldChanges(before: Clinic, after: Clinic): ClinicFieldChange[] {
  const keys = [
    'name',
    'address',
    'phone',
    'email',
    'notes',
    'category',
    'animals',
    'services',
    'recommended',
    'lat',
    'lng',
  ] as const

  const changes: ClinicFieldChange[] = []
  for (const key of keys) {
    const b =
      key === 'animals' || key === 'services'
        ? [...((before[key] as string[]) ?? [])].sort().join('|')
        : key === 'lat' || key === 'lng'
          ? String(roundCoord(before[key]))
          : key === 'recommended'
            ? String(Boolean(before.recommended))
            : String(before[key] ?? '')
    const a =
      key === 'animals' || key === 'services'
        ? [...((after[key] as string[]) ?? [])].sort().join('|')
        : key === 'lat' || key === 'lng'
          ? String(roundCoord(after[key]))
          : key === 'recommended'
            ? String(Boolean(after.recommended))
            : String(after[key] ?? '')
    if (b === a) continue
    changes.push({
      field: key,
      label: FIELD_LABELS[key] ?? key,
      before: displayValue(key, before[key]),
      after: displayValue(key, after[key]),
    })
  }
  return changes
}

/** Compare la liste locale à la liste distante (comme un aperçu de commit). */
export function diffClinics(local: Clinic[], remote: Clinic[]): ClinicsDiff {
  const remoteById = new Map(remote.map((c) => [c.id, c]))
  const localById = new Map(local.map((c) => [c.id, c]))

  const added: Clinic[] = []
  const removed: Clinic[] = []
  const modified: Array<{
    before: Clinic
    after: Clinic
    changes: ClinicFieldChange[]
  }> = []

  for (const clinic of local) {
    const remoteClinic = remoteById.get(clinic.id)
    if (!remoteClinic) {
      added.push(clinic)
      continue
    }
    if (clinicFingerprint(clinic) !== clinicFingerprint(remoteClinic)) {
      modified.push({
        before: remoteClinic,
        after: clinic,
        changes: fieldChanges(remoteClinic, clinic),
      })
    }
  }

  for (const clinic of remote) {
    if (!localById.has(clinic.id)) removed.push(clinic)
  }

  return {
    added,
    removed,
    modified,
    hasChanges: added.length + removed.length + modified.length > 0,
  }
}

/**
 * Fusion 3 voies (snapshot = dernier état distant connu).
 * - Changements distants non touchés localement → on prend le distant
 * - Changements locaux → on les garde
 * - Conflit (même clinique modifiée des deux côtés) → on garde le local
 */
export function mergeClinics(
  local: Clinic[],
  remote: Clinic[],
  baseline: Clinic[],
): { clinics: Clinic[]; hadConflicts: boolean; pulledRemote: boolean } {
  const localById = new Map(local.map((c) => [c.id, c]))
  const remoteById = new Map(remote.map((c) => [c.id, c]))
  const baseById = new Map(baseline.map((c) => [c.id, c]))
  const ids = new Set([...localById.keys(), ...remoteById.keys()])

  const result: Clinic[] = []
  let hadConflicts = false
  let pulledRemote = false

  for (const id of ids) {
    const loc = localById.get(id)
    const rem = remoteById.get(id)
    const base = baseById.get(id)

    if (loc && !rem) {
      // Supprimée à distance
      if (!base || clinicFingerprint(loc) !== clinicFingerprint(base)) {
        // Éditée localement → on conserve
        result.push(loc)
        hadConflicts = true
      } else {
        pulledRemote = true
      }
      continue
    }

    if (!loc && rem) {
      // Ajoutée à distance
      result.push(rem)
      pulledRemote = true
      continue
    }

    if (loc && rem) {
      const localChanged =
        !base || clinicFingerprint(loc) !== clinicFingerprint(base)
      const remoteChanged =
        !base || clinicFingerprint(rem) !== clinicFingerprint(base)

      if (localChanged && remoteChanged) {
        if (clinicFingerprint(loc) !== clinicFingerprint(rem)) {
          result.push(loc)
          hadConflicts = true
        } else {
          result.push(loc)
        }
      } else if (remoteChanged && !localChanged) {
        result.push(rem)
        pulledRemote = true
      } else {
        result.push(loc)
      }
    }
  }

  // Ordre stable : d’abord l’ordre local, puis ajouts distants
  const byId = new Map(result.map((c) => [c.id, c]))
  const ordered: Clinic[] = []
  for (const c of local) {
    const next = byId.get(c.id)
    if (next) {
      ordered.push(next)
      byId.delete(c.id)
    }
  }
  for (const c of result) {
    if (byId.has(c.id)) {
      ordered.push(c)
      byId.delete(c.id)
    }
  }

  return { clinics: ordered, hadConflicts, pulledRemote }
}
