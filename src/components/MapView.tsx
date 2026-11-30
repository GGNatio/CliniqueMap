import { useEffect, useRef } from 'react'
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet'
import L from 'leaflet'
import type { ClientLocation, Clinic, ClinicWithDistance } from '../types'
import {
  CATEGORY_LABELS,
  formatAnimals,
  formatServices,
} from '../types'
import { formatDistance } from '../lib/geo'
import { formatDuration } from '../lib/routing'
import {
  googleMapsDirectionsUrl,
  telHref,
} from '../lib/clinicActions'

import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

const FRANCE_CENTER: [number, number] = [46.6, 2.4]
const FRANCE_ZOOM = 6

function clientIcon() {
  return L.divIcon({
    className: 'map-pin map-pin--client',
    html: '<span></span>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  })
}

function clinicIcon(category: Clinic['category']) {
  return L.divIcon({
    className: `map-pin map-pin--${category}`,
    html: '<span></span>',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  })
}

function fitOverview(
  map: L.Map,
  client: ClientLocation | null,
  clinics: ClinicWithDistance[],
) {
  if (client && clinics.length > 0) {
    const bounds = L.latLngBounds([
      [client.lat, client.lng],
      ...clinics.slice(0, 8).map((c) => [c.lat, c.lng] as [number, number]),
    ])
    map.flyToBounds(bounds, { padding: [48, 48], maxZoom: 12, duration: 0.5 })
    return
  }

  if (client) {
    map.flyTo([client.lat, client.lng], 11, { duration: 0.5 })
    return
  }

  if (clinics.length > 0) {
    const bounds = L.latLngBounds(
      clinics.map((c) => [c.lat, c.lng] as [number, number]),
    )
    map.flyToBounds(bounds, { padding: [48, 48], maxZoom: 10, duration: 0.5 })
    return
  }

  map.flyTo(FRANCE_CENTER, FRANCE_ZOOM, { duration: 0.5 })
}

function FitBounds({
  client,
  clinics,
  selectedId,
}: {
  client: ClientLocation | null
  clinics: ClinicWithDistance[]
  selectedId: string | null
}) {
  const map = useMap()
  const prevSelected = useRef<string | null>(null)
  const zoomedInRef = useRef(false)

  useEffect(() => {
    // Zoom sur la clinique sélectionnée
    if (selectedId && selectedId !== prevSelected.current) {
      const clinic = clinics.find((c) => c.id === selectedId)
      if (clinic) {
        zoomedInRef.current = true
        map.flyTo([clinic.lat, clinic.lng], Math.max(map.getZoom(), 12), {
          duration: 0.45,
        })
      }
      prevSelected.current = selectedId
      return
    }

    // Fermeture (croix popup / désélection) après un zoom → vue d'ensemble
    if (!selectedId && prevSelected.current && zoomedInRef.current) {
      zoomedInRef.current = false
      prevSelected.current = null
      fitOverview(map, client, clinics)
      return
    }

    prevSelected.current = selectedId

    if (selectedId) return

    // Changement client / liste (pas une désélection après zoom)
    if (client && clinics.length > 0) {
      const bounds = L.latLngBounds([
        [client.lat, client.lng],
        ...clinics.slice(0, 8).map((c) => [c.lat, c.lng] as [number, number]),
      ])
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 12 })
      return
    }

    if (client) {
      map.setView([client.lat, client.lng], 11)
      return
    }

    if (clinics.length > 0) {
      const bounds = L.latLngBounds(
        clinics.map((c) => [c.lat, c.lng] as [number, number]),
      )
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 10 })
    }
  }, [client, clinics, map, selectedId])

  return null
}

function OverviewButton({
  client,
  clinics,
  selectedId,
  onSelect,
}: {
  client: ClientLocation | null
  clinics: ClinicWithDistance[]
  selectedId: string | null
  onSelect: (id: string | null) => void
}) {
  const map = useMap()
  const propsRef = useRef({ client, clinics, selectedId, onSelect })
  propsRef.current = { client, clinics, selectedId, onSelect }

  useEffect(() => {
    const control = new (L.Control.extend({
      onAdd() {
        const wrap = L.DomUtil.create('div', 'map-overview-btn')
        const btn = L.DomUtil.create('button', '', wrap) as HTMLButtonElement
        btn.type = 'button'
        btn.textContent = 'Vue d’ensemble'
        L.DomEvent.disableClickPropagation(wrap)
        L.DomEvent.on(btn, 'click', () => {
          const p = propsRef.current
          if (p.selectedId) p.onSelect(null)
          else fitOverview(map, p.client, p.clinics)
        })
        return wrap
      },
    }))({ position: 'topright' })

    control.addTo(map)
    return () => {
      control.remove()
    }
  }, [map])

  return null
}

function ClinicMarker({
  clinic,
  client,
  selectedId,
  onSelect,
}: {
  clinic: ClinicWithDistance
  client: ClientLocation | null
  selectedId: string | null
  onSelect: (id: string | null) => void
}) {
  const markerRef = useRef<L.Marker | null>(null)
  const closingFromUi = useRef(false)

  useEffect(() => {
    if (selectedId === clinic.id && !closingFromUi.current) {
      markerRef.current?.openPopup()
    }
  }, [selectedId, clinic.id])

  const services = formatServices(clinic.services)

  return (
    <Marker
      ref={markerRef}
      position={[clinic.lat, clinic.lng]}
      icon={clinicIcon(clinic.category)}
      eventHandlers={{
        click: () => onSelect(clinic.id),
        popupclose: () => {
          // Croix du popup Leaflet → désélection → dézoom
          if (selectedId === clinic.id) {
            closingFromUi.current = true
            onSelect(null)
            window.setTimeout(() => {
              closingFromUi.current = false
            }, 0)
          }
        },
      }}
      opacity={selectedId && selectedId !== clinic.id ? 0.55 : 1}
    >
      <Popup>
        <strong>{clinic.name}</strong>
        {clinic.recommended ? ' ★' : ''}
        <br />
        {CATEGORY_LABELS[clinic.category]}
        <br />
        {formatAnimals(clinic.animals)}
        {services ? (
          <>
            <br />
            {services}
          </>
        ) : null}
        <br />
        {clinic.address}
        {clinic.phone && (
          <>
            <br />
            <a href={telHref(clinic.phone)}>{clinic.phone}</a>
          </>
        )}
        {clinic.distanceKm != null && Number.isFinite(clinic.distanceKm) && (
          <>
            <br />
            {clinic.durationMin != null
              ? `${formatDuration(clinic.durationMin)} · ${formatDistance(clinic.distanceKm)}`
              : formatDistance(clinic.distanceKm)}
          </>
        )}
        <br />
        <a
          href={googleMapsDirectionsUrl(clinic, client)}
          target="_blank"
          rel="noreferrer"
        >
          Itinéraire
        </a>
      </Popup>
    </Marker>
  )
}

interface MapViewProps {
  client: ClientLocation | null
  clinics: ClinicWithDistance[]
  selectedId: string | null
  onSelect: (id: string | null) => void
}

export function MapView({
  client,
  clinics,
  selectedId,
  onSelect,
}: MapViewProps) {
  return (
    <MapContainer
      center={FRANCE_CENTER}
      zoom={FRANCE_ZOOM}
      className="map-view"
      scrollWheelZoom
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds client={client} clinics={clinics} selectedId={selectedId} />
      <OverviewButton
        client={client}
        clinics={clinics}
        selectedId={selectedId}
        onSelect={onSelect}
      />

      {client && (
        <Marker position={[client.lat, client.lng]} icon={clientIcon()}>
          <Popup>
            <strong>Client</strong>
            <br />
            {client.label}
          </Popup>
        </Marker>
      )}

      {clinics.map((clinic) => (
        <ClinicMarker
          key={clinic.id}
          clinic={clinic}
          client={client}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </MapContainer>
  )
}
