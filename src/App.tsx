import { useCallback, useEffect, useMemo, useState } from 'react'
import { MapView } from './components/MapView'
import { Sidebar } from './components/Sidebar'
import { useClinics } from './hooks/useClinics'
import { useUpdater } from './hooks/useUpdater'
import { distanceKm } from './lib/geo'
import { geocodeAddress, type GeocodeResult } from './lib/geocode'
import { fetchDrivingDurationsMin } from './lib/routing'
import type { ClientLocation, ClinicWithDistance } from './types'
import 'leaflet/dist/leaflet.css'
import './App.css'

export default function App() {
  const {
    clinics,
    syncStatus,
    githubToken,
    publishOpen,
    publishDiff,
    publishRemoteCount,
    publishBusy,
    publishError,
    addClinic,
    updateClinic,
    removeClinic,
    syncFromGitHub,
    setGithubToken,
    openPublishModal,
    closePublishModal,
    refreshPublishDiff,
    publishToGithub,
  } = useClinics()
  const {
    status: updateStatus,
    version: appVersion,
    checkForUpdates,
    installUpdate,
    isDesktop,
  } = useUpdater()
  const [client, setClient] = useState<ClientLocation | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [durationsMin, setDurationsMin] = useState<Record<string, number>>({})
  const [visibleClinics, setVisibleClinics] = useState<ClinicWithDistance[]>(
    [],
  )
  const handleVisibleChange = useCallback((next: ClinicWithDistance[]) => {
    setVisibleClinics(next)
  }, [])

  useEffect(() => {
    if (!client || clinics.length === 0) {
      setDurationsMin({})
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const minutes = await fetchDrivingDurationsMin(
          client,
          clinics,
          controller.signal,
        )
        if (controller.signal.aborted) return
        const next: Record<string, number> = {}
        clinics.forEach((clinic, i) => {
          next[clinic.id] = minutes[i]
        })
        setDurationsMin(next)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setDurationsMin({})
      }
    }, 200)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [client, clinics])

  const ranked: ClinicWithDistance[] = useMemo(() => {
    const withDistance = clinics.map((clinic) => ({
      ...clinic,
      distanceKm: client
        ? distanceKm(client.lat, client.lng, clinic.lat, clinic.lng)
        : Number.NaN,
      durationMin: client ? durationsMin[clinic.id] : undefined,
    }))

    if (!client) {
      return [...withDistance].sort(
        (a, b) => Number(b.recommended) - Number(a.recommended),
      )
    }

    return [...withDistance].sort((a, b) => {
      if (a.recommended !== b.recommended) {
        return Number(b.recommended) - Number(a.recommended)
      }
      if (
        a.durationMin != null &&
        b.durationMin != null &&
        a.durationMin !== b.durationMin
      ) {
        return a.durationMin - b.durationMin
      }
      return a.distanceKm - b.distanceKm
    })
  }, [clinics, client, durationsMin])

  function handlePickAddress(result: GeocodeResult) {
    setSearchError(null)
    setClient(result)
    setSelectedId(null)
  }

  async function handleSearch(query: string) {
    setSearchError(null)
    setSearching(true)
    try {
      const result = await geocodeAddress(query)
      if (!result) {
        setSearchError('Adresse introuvable. Essayez une ville ou une adresse plus précise.')
        return
      }
      handlePickAddress(result)
    } catch (e) {
      setSearchError(
        e instanceof Error ? e.message : 'Erreur lors de la recherche.',
      )
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="app">
      <Sidebar
        client={client}
        ranked={ranked}
        clinics={clinics}
        selectedId={selectedId}
        searching={searching}
        searchError={searchError}
        syncStatus={syncStatus}
        updateStatus={updateStatus}
        appVersion={appVersion}
        showUpdater={isDesktop}
        githubToken={githubToken}
        publishOpen={publishOpen}
        publishDiff={publishDiff}
        publishRemoteCount={publishRemoteCount}
        publishBusy={publishBusy}
        publishError={publishError}
        onSearch={handleSearch}
        onPickAddress={handlePickAddress}
        onClearClient={() => {
          setClient(null)
          setSelectedId(null)
        }}
        onSelect={setSelectedId}
        onVisibleChange={handleVisibleChange}
        onAdd={addClinic}
        onUpdate={updateClinic}
        onRemove={removeClinic}
        onSyncClinics={() => {
          void syncFromGitHub()
        }}
        onForceSyncClinics={() => {
          void syncFromGitHub({ force: true })
        }}
        onOpenPublish={() => {
          void openPublishModal()
        }}
        onClosePublish={closePublishModal}
        onRefreshPublish={() => {
          void refreshPublishDiff()
        }}
        onPublish={() => {
          void publishToGithub()
        }}
        onGithubTokenChange={setGithubToken}
        onCheckUpdate={() => {
          void checkForUpdates()
        }}
        onInstallUpdate={() => {
          void installUpdate()
        }}
      />
      <main className="app__map">
        <MapView
          client={client}
          clinics={visibleClinics.length ? visibleClinics : ranked}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
        <div className="legend" aria-hidden>
          <span>
            <i className="legend__dot legend__dot--client" /> Client
          </span>
          <span>
            <i className="legend__dot legend__dot--urgence" /> Urgence
          </span>
          <span>
            <i className="legend__dot legend__dot--veterinaire" /> Vétérinaire
          </span>
        </div>
      </main>
    </div>
  )
}
