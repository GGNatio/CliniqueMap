import { formatDistance } from './geo'
import { formatDuration } from './routing'
import type { ClientLocation, Clinic, ClinicWithDistance } from '../types'
import { CATEGORY_LABELS, formatAnimals, formatServices } from '../types'

/** Lien Google Maps itinéraire (depuis le client si connu, sinon fiche seule). */
export function googleMapsDirectionsUrl(
  clinic: Clinic,
  client?: ClientLocation | null,
): string {
  const dest = `${clinic.lat},${clinic.lng}`
  if (client) {
    const origin = `${client.lat},${client.lng}`
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}&travelmode=driving`
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dest)}`
}

export function wazeUrl(clinic: Clinic): string {
  return `https://waze.com/ul?ll=${clinic.lat}%2C${clinic.lng}&navigate=yes`
}

export function appleMapsUrl(
  clinic: Clinic,
  client?: ClientLocation | null,
): string {
  const dest = `${clinic.lat},${clinic.lng}`
  if (client) {
    return `https://maps.apple.com/?saddr=${client.lat},${client.lng}&daddr=${dest}&dirflg=d`
  }
  return `https://maps.apple.com/?ll=${dest}&q=${encodeURIComponent(clinic.name)}`
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}

export function mailtoHref(email: string): string {
  return `mailto:${email.trim()}`
}

/** Texte prêt à coller pour le client (SMS / mail). */
export function formatClinicShareText(
  clinic: ClinicWithDistance | Clinic,
  client?: ClientLocation | null,
): string {
  const lines: string[] = [
    clinic.name,
    CATEGORY_LABELS[clinic.category],
    clinic.address,
  ]

  if (clinic.phone) lines.push(`Tél. ${clinic.phone}`)
  if (clinic.email) lines.push(clinic.email)

  const animals = formatAnimals(clinic.animals)
  if (animals !== 'Espèces non renseignées') lines.push(animals)

  const services = formatServices(
    'services' in clinic ? clinic.services : undefined,
  )
  if (services) lines.push(services)

  if (clinic.recommended) lines.push('Clinique recommandée')

  const withDist = clinic as ClinicWithDistance
  if (client && Number.isFinite(withDist.distanceKm)) {
    const travel =
      withDist.durationMin != null
        ? `${formatDuration(withDist.durationMin)} · ${formatDistance(withDist.distanceKm)}`
        : formatDistance(withDist.distanceKm)
    lines.push(`Trajet estimé : ${travel}`)
  }

  if (clinic.notes) lines.push(`Note : ${clinic.notes}`)

  lines.push(googleMapsDirectionsUrl(clinic, client))

  return lines.join('\n')
}

export async function copyClinicShare(
  clinic: ClinicWithDistance | Clinic,
  client?: ClientLocation | null,
): Promise<void> {
  const text = formatClinicShareText(clinic, client)
  await navigator.clipboard.writeText(text)
}
