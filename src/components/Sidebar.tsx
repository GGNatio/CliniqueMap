import { useMemo, useState } from 'react'
import type { ClinicInput, ClinicsSyncStatus } from '../hooks/useClinics'
import type { UpdateStatus } from '../hooks/useUpdater'
import type { ClinicsDiff } from '../lib/clinicDiff'
import type { GeocodeResult } from '../lib/geocode'
import { formatDistance } from '../lib/geo'
import { formatDuration } from '../lib/routing'
import type {
  AnimalType,
  ClientLocation,
  Clinic,
  ClinicCategory,
  ClinicWithDistance,
} from '../types'
import {
  ANIMAL_LABELS,
  ANIMAL_TYPES,
  CATEGORY_LABELS,
  formatAnimals,
} from '../types'
import { AddressSearch } from './AddressSearch'
import { ApiSettingsModal } from './ApiSettingsModal'
import { ClinicForm } from './ClinicForm'
import { PublishModal } from './PublishModal'
import { SyncBanner } from './SyncBanner'
import { UpdateBanner } from './UpdateBanner'

type Filter = 'all' | ClinicCategory
type AnimalFilter = 'all' | AnimalType
type Mode = 'search' | 'manage' | 'form'

function ClinicTags({ clinic }: { clinic: Clinic }) {
  return (
    <div className="clinic-tags">
      {clinic.recommended && (
        <span className="badge badge--recommended">Recommandée</span>
      )}
      <span className="badge badge--animals">{formatAnimals(clinic.animals)}</span>
    </div>
  )
}

interface SidebarProps {
  client: ClientLocation | null
  ranked: ClinicWithDistance[]
  clinics: Clinic[]
  selectedId: string | null
  searching: boolean
  searchError: string | null
  syncStatus: ClinicsSyncStatus
  updateStatus: UpdateStatus
  appVersion: string
  showUpdater: boolean
  githubToken: string
  publishOpen: boolean
  publishDiff: ClinicsDiff | null
  publishRemoteCount: number
  publishBusy: boolean
  publishError: string | null
  onSearch: (query: string) => void
  onPickAddress: (result: GeocodeResult) => void
  onClearClient: () => void
  onSelect: (id: string) => void
  onAdd: (input: ClinicInput) => void
  onUpdate: (id: string, input: ClinicInput) => void
  onRemove: (id: string) => void
  onSyncClinics: () => void
  onForceSyncClinics: () => void
  onOpenPublish: () => void
  onClosePublish: () => void
  onRefreshPublish: () => void
  onPublish: () => void
  onGithubTokenChange: (token: string) => void
  onCheckUpdate: () => void
  onInstallUpdate: () => void
}

export function Sidebar({
  client,
  ranked,
  clinics,
  selectedId,
  searching,
  searchError,
  syncStatus,
  updateStatus,
  appVersion,
  showUpdater,
  githubToken,
  publishOpen,
  publishDiff,
  publishRemoteCount,
  publishBusy,
  publishError,
  onSearch,
  onPickAddress,
  onClearClient,
  onSelect,
  onAdd,
  onUpdate,
  onRemove,
  onSyncClinics,
  onForceSyncClinics,
  onOpenPublish,
  onClosePublish,
  onRefreshPublish,
  onPublish,
  onGithubTokenChange,
  onCheckUpdate,
  onInstallUpdate,
}: SidebarProps) {
  const [filter, setFilter] = useState<Filter>('all')
  const [animalFilter, setAnimalFilter] = useState<AnimalFilter>('all')
  const [recommendedOnly, setRecommendedOnly] = useState(false)
  const [mode, setMode] = useState<Mode>('search')
  const [editing, setEditing] = useState<Clinic | null>(null)
  const [apiOpen, setApiOpen] = useState(false)

  const visible = useMemo(() => {
    return ranked.filter((c) => {
      if (filter !== 'all' && c.category !== filter) return false
      if (
        animalFilter !== 'all' &&
        !(c.animals ?? []).includes(animalFilter)
      ) {
        return false
      }
      if (recommendedOnly && !c.recommended) return false
      return true
    })
  }, [ranked, filter, animalFilter, recommendedOnly])

  function openCreate() {
    setEditing(null)
    setMode('form')
  }

  function openEdit(clinic: Clinic) {
    setEditing(clinic)
    setMode('form')
  }

  function handleSubmit(input: ClinicInput) {
    if (editing) onUpdate(editing.id, input)
    else onAdd(input)
    setEditing(null)
    setMode('manage')
  }

  return (
    <aside className="sidebar">
      <header className="sidebar__brand">
        <div className="sidebar__mark" aria-hidden />
        <div>
          <p className="sidebar__title">CliniqueMap</p>
          <p className="sidebar__subtitle">Orientation d’urgence</p>
        </div>
        <button
          type="button"
          className="btn btn--ghost sidebar__api"
          onClick={() => setApiOpen(true)}
          title="Token API local"
        >
          API
          {githubToken.trim() ? <span className="sidebar__api-dot" /> : null}
        </button>
      </header>

      <SyncBanner
        status={syncStatus}
        onSync={onSyncClinics}
        onForceSync={onForceSyncClinics}
        onPublish={onOpenPublish}
      />

      <ApiSettingsModal
        open={apiOpen}
        token={githubToken}
        onClose={() => setApiOpen(false)}
        onSave={onGithubTokenChange}
      />

      <PublishModal
        open={publishOpen}
        diff={publishDiff}
        remoteCount={publishRemoteCount}
        hasToken={Boolean(githubToken.trim())}
        busy={publishBusy}
        error={publishError}
        onClose={onClosePublish}
        onOpenApi={() => {
          onClosePublish()
          setApiOpen(true)
        }}
        onRefresh={onRefreshPublish}
        onPublish={onPublish}
      />

      <nav className="sidebar__tabs" aria-label="Navigation">
        <button
          type="button"
          onClick={() => {
            setMode('search')
            setEditing(null)
          }}
          data-active={mode === 'search' || (mode === 'form' && !editing)}
        >
          Recherche
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('manage')
            setEditing(null)
          }}
          data-active={mode === 'manage' || (mode === 'form' && !!editing)}
        >
          Cliniques
        </button>
      </nav>

      {mode === 'form' ? (
        <ClinicForm
          initial={editing}
          onSubmit={handleSubmit}
          onCancel={() => setMode(editing ? 'manage' : 'search')}
        />
      ) : mode === 'manage' ? (
        <div className="panel">
          <div className="panel__header">
            <h2>Vos cliniques</h2>
            <button type="button" className="btn btn--primary" onClick={openCreate}>
              Ajouter
            </button>
          </div>
          <p className="panel__hint">
            Modifiez ici, puis <strong>Centraliser sur GitHub</strong> pour
            publier les ajouts/suppressions sur tous les PC.
          </p>
          <div className="panel__tools">
            <button type="button" className="btn btn--primary" onClick={onOpenPublish}>
              Centraliser sur GitHub
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                if (
                  syncStatus.type === 'local-changes' &&
                  !confirm(
                    'Des modifications locales non publiées seront écrasées. Continuer ?',
                  )
                ) {
                  return
                }
                onForceSyncClinics()
              }}
            >
              Télécharger depuis GitHub
            </button>
          </div>
          {clinics.length === 0 ? (
            <p className="empty">Aucune clinique enregistrée pour l’instant.</p>
          ) : (
            <ul className="clinic-list">
              {clinics.map((clinic) => (
                <li key={clinic.id} className="clinic-card">
                  <div className="clinic-card__top">
                    <span className={`badge badge--${clinic.category}`}>
                      {CATEGORY_LABELS[clinic.category]}
                    </span>
                    <div className="clinic-card__actions">
                      <button type="button" onClick={() => openEdit(clinic)}>
                        Modifier
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => {
                          if (confirm(`Supprimer « ${clinic.name} » ?`)) {
                            onRemove(clinic.id)
                          }
                        }}
                      >
                        Supprimer
                      </button>
                    </div>
                  </div>
                  <strong>{clinic.name}</strong>
                  <ClinicTags clinic={clinic} />
                  <p>{clinic.address}</p>
                  {clinic.phone && <p className="muted">{clinic.phone}</p>}
                  {clinic.email && <p className="muted">{clinic.email}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="panel">
          <AddressSearch
            searching={searching}
            onSearch={onSearch}
            onPick={onPickAddress}
          />

          {searchError && <p className="form-error">{searchError}</p>}

          {client && (
            <div className="client-chip">
              <div>
                <span className="client-chip__label">Client localisé</span>
                <p>{client.label}</p>
              </div>
              <button type="button" className="btn btn--ghost" onClick={onClearClient}>
                Effacer
              </button>
            </div>
          )}

          <div className="filters">
            {(
              [
                ['all', 'Toutes'],
                ['urgence', 'Urgences'],
                ['veterinaire', 'Vétérinaires'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                data-active={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="filters filters--animals">
            <button
              type="button"
              data-active={animalFilter === 'all'}
              onClick={() => setAnimalFilter('all')}
            >
              Tous animaux
            </button>
            {ANIMAL_TYPES.map((animal) => (
              <button
                key={animal}
                type="button"
                data-active={animalFilter === animal}
                onClick={() => setAnimalFilter(animal)}
              >
                {ANIMAL_LABELS[animal]}
              </button>
            ))}
            <button
              type="button"
              data-active={recommendedOnly}
              onClick={() => setRecommendedOnly((v) => !v)}
            >
              Recommandées
            </button>
          </div>

          <div className="panel__header">
            <h2>{client ? 'Les plus proches' : 'Toutes les cliniques'}</h2>
            <span className="count">{visible.length}</span>
          </div>

          {clinics.length === 0 ? (
            <div className="empty-box">
              <p>Aucune clinique. Synchronisez GitHub ou ajoutez-en.</p>
              <button type="button" className="btn btn--primary" onClick={openCreate}>
                Ajouter une clinique
              </button>
            </div>
          ) : visible.length === 0 ? (
            <p className="empty">Aucune clinique dans ce filtre.</p>
          ) : (
            <ul className="clinic-list">
              {visible.map((clinic) => (
                <li key={clinic.id}>
                  <button
                    type="button"
                    className={`clinic-card clinic-card--button ${
                      selectedId === clinic.id ? 'is-selected' : ''
                    }`}
                    onClick={() => onSelect(clinic.id)}
                  >
                    <div className="clinic-card__top">
                      <span className={`badge badge--${clinic.category}`}>
                        {CATEGORY_LABELS[clinic.category]}
                      </span>
                      {client && Number.isFinite(clinic.distanceKm) && (
                        <span className="distance">
                          {clinic.durationMin != null
                            ? `${formatDuration(clinic.durationMin)} · ${formatDistance(clinic.distanceKm)}`
                            : formatDistance(clinic.distanceKm)}
                        </span>
                      )}
                    </div>
                    <strong>{clinic.name}</strong>
                    <ClinicTags clinic={clinic} />
                    <p>{clinic.address}</p>
                    {clinic.phone && <p className="muted">{clinic.phone}</p>}
                    {clinic.email && <p className="muted">{clinic.email}</p>}
                    {clinic.notes && <p className="notes">{clinic.notes}</p>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {showUpdater && (
        <UpdateBanner
          status={updateStatus}
          version={appVersion}
          onCheck={onCheckUpdate}
          onInstall={onInstallUpdate}
        />
      )}
    </aside>
  )
}
