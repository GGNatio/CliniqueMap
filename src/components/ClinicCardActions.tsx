import { useState, type MouseEvent } from 'react'
import {
  appleMapsUrl,
  copyClinicShare,
  googleMapsDirectionsUrl,
  mailtoHref,
  telHref,
  wazeUrl,
} from '../lib/clinicActions'
import type { ClientLocation, ClinicWithDistance } from '../types'

interface ClinicCardActionsProps {
  clinic: ClinicWithDistance
  client: ClientLocation | null
  compact?: boolean
}

export function ClinicCardActions({
  clinic,
  client,
  compact = false,
}: ClinicCardActionsProps) {
  const [copied, setCopied] = useState(false)

  async function handleCopy(e: MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    try {
      await copyClinicShare(clinic, client)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  function openExternal(url: string, e: MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <div
      className={`clinic-actions${compact ? ' clinic-actions--compact' : ''}`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {clinic.phone && (
        <a
          className="clinic-actions__btn"
          href={telHref(clinic.phone)}
          onClick={(e) => e.stopPropagation()}
        >
          Appeler
        </a>
      )}
      {clinic.email && (
        <a
          className="clinic-actions__btn"
          href={mailtoHref(clinic.email)}
          onClick={(e) => e.stopPropagation()}
        >
          Email
        </a>
      )}
      <button
        type="button"
        className="clinic-actions__btn"
        onClick={(e) => openExternal(googleMapsDirectionsUrl(clinic, client), e)}
      >
        Maps
      </button>
      <button
        type="button"
        className="clinic-actions__btn"
        onClick={(e) => openExternal(wazeUrl(clinic), e)}
      >
        Waze
      </button>
      <button
        type="button"
        className="clinic-actions__btn"
        onClick={(e) => openExternal(appleMapsUrl(clinic, client), e)}
      >
        Plans
      </button>
      <button type="button" className="clinic-actions__btn" onClick={handleCopy}>
        {copied ? 'Copié ✓' : 'Copier fiche'}
      </button>
    </div>
  )
}
