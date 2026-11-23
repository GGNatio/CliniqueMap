export interface GeocodeResult {
  label: string
  lat: number
  lng: number
}

export interface PlaceLookup {
  name: string
  address: string
  lat: number
  lng: number
  phone?: string
  email?: string
}

type NominatimItem = {
  name?: string
  display_name: string
  lat: string
  lon: string
  class?: string
  type?: string
  osm_type?: string
  osm_id?: number
  extratags?: Record<string, string> | null
  namedetails?: Record<string, string> | null
  address?: Record<string, string> | null
}

type PhotonFeature = {
  geometry: { coordinates: [number, number] }
  properties: {
    osm_type?: string
    osm_id?: number
    osm_key?: string
    osm_value?: string
    name?: string
    housenumber?: string
    street?: string
    city?: string
    town?: string
    village?: string
    district?: string
    postcode?: string
    countrycode?: string
  }
}

type OsmElement = {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  tags?: Record<string, string>
}

type Candidate = {
  osmId: string
  osmType: 'node' | 'way' | 'relation'
  numericId: number
  name: string
  lat: number
  lng: number
  score: number
  photonAddress?: string
  countryCode?: string
}

const STOP_WORDS = new Set([
  'clinique',
  'veterinaire',
  'vétérinaire',
  'cabinet',
  'urgence',
  'urgences',
  'centre',
  'des',
  'de',
  'du',
  'la',
  'le',
  'les',
  'l',
  'd',
  'et',
  'a',
  'au',
  'aux',
])

const NOMINATIM_HEADERS = {
  Accept: 'application/json',
  'Accept-Language': 'fr',
  'User-Agent': 'CliniqueMap/1.0 (https://github.com/GGNatio/CliniqueMap)',
} as const

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['’']/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function significantTokens(query: string): string[] {
  return normalizeText(query)
    .split(' ')
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token))
}

function simplifyQuery(query: string): string {
  return significantTokens(query).join(' ')
}

function pickExtra(
  tags: Record<string, string> | null | undefined,
  keys: string[],
): string | undefined {
  if (!tags) return undefined
  for (const key of keys) {
    const value = tags[key]?.trim()
    if (value) return value
  }
  return undefined
}

function formatStreet(housenumber?: string, street?: string): string {
  const rawStreet = (street || '').trim()
  const number = (housenumber || '').trim()
  if (!rawStreet && !number) return ''
  if (!number) return rawStreet
  if (!rawStreet) return number
  if (rawStreet.startsWith(number)) return rawStreet
  return `${number} ${rawStreet}`
}

function formatTagsAddress(tags: Record<string, string>): string {
  const street = formatStreet(tags['addr:housenumber'], tags['addr:street'])
  const city =
    tags['addr:city'] ||
    tags['addr:town'] ||
    tags['addr:village'] ||
    tags['addr:municipality']
  return [street, tags['addr:postcode'], city].filter(Boolean).join(', ')
}

function formatPhotonAddress(props: PhotonFeature['properties']): string {
  const street = formatStreet(props.housenumber, props.street)
  const city = props.city || props.town || props.village || props.district
  return [street, props.postcode, city].filter(Boolean).join(', ')
}

function nameHasToken(normalizedName: string, token: string): boolean {
  if (token.length <= 3) {
    return new RegExp(`(?:^|\\s)${token}(?:s)?(?:\\s|$)`).test(normalizedName)
  }
  return (
    normalizedName.includes(token) ||
    normalizedName.split(' ').some((word) => word.startsWith(token))
  )
}

function scorePlace(name: string, queryTokens: string[]): number {
  const normalizedName = normalizeText(name)
  if (!queryTokens.length) return 0
  let score = 0
  for (const token of queryTokens) {
    if (nameHasToken(normalizedName, token)) score += token.length >= 4 ? 3 : 2
  }
  if (score > 0 && queryTokens.every((t) => nameHasToken(normalizedName, t))) {
    score += 10
  }
  return score
}

function parseOsmType(osmType: string): 'node' | 'way' | 'relation' | null {
  if (osmType === 'N' || osmType === 'node') return 'node'
  if (osmType === 'W' || osmType === 'way') return 'way'
  if (osmType === 'R' || osmType === 'relation') return 'relation'
  return null
}

function osmLookupId(osmType: string, osmId: number): string | null {
  const type = parseOsmType(osmType)
  if (!type) return null
  const prefix = type === 'node' ? 'N' : type === 'way' ? 'W' : 'R'
  return `${prefix}${osmId}`
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  external?: AbortSignal,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  const onAbort = () => controller.abort()
  external?.addEventListener('abort', onAbort)

  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
    external?.removeEventListener('abort', onAbort)
  }
}

async function photonSearch(
  query: string,
  veterinaryOnly: boolean,
  signal?: AbortSignal,
): Promise<PhotonFeature[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) return []

  const params = new URLSearchParams({
    q: trimmed,
    lang: 'fr',
    limit: '8',
  })
  if (veterinaryOnly) params.append('osm_tag', 'amenity:veterinary')

  try {
    const response = await fetchWithTimeout(
      `https://photon.komoot.io/api/?${params}`,
      { headers: { Accept: 'application/json' } },
      4000,
      signal,
    )
    if (!response.ok) return []
    const data = (await response.json()) as { features?: PhotonFeature[] }
    return data.features ?? []
  } catch (e) {
    if ((e as Error).name === 'AbortError' && signal?.aborted) throw e
    return []
  }
}

async function fetchOsmElement(
  type: 'node' | 'way' | 'relation',
  id: number,
  signal?: AbortSignal,
): Promise<OsmElement | null> {
  try {
    const response = await fetchWithTimeout(
      `https://api.openstreetmap.org/api/0.6/${type}/${id}.json`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': NOMINATIM_HEADERS['User-Agent'],
        },
      },
      4000,
      signal,
    )
    if (!response.ok) return null
    const data = (await response.json()) as { elements?: OsmElement[] }
    return data.elements?.[0] ?? null
  } catch (e) {
    if ((e as Error).name === 'AbortError' && signal?.aborted) throw e
    return null
  }
}

async function nominatimSearch(
  query: string,
  limit: string,
  signal?: AbortSignal,
): Promise<NominatimItem[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'json',
    limit,
    countrycodes: 'fr,be,ch,lu',
    addressdetails: '1',
    extratags: '1',
    namedetails: '1',
  })

  const response = await fetchWithTimeout(
    `https://nominatim.openstreetmap.org/search?${params}`,
    { headers: NOMINATIM_HEADERS },
    5000,
    signal,
  )

  if (!response.ok) {
    throw new Error('Recherche OpenStreetMap indisponible pour le moment.')
  }

  return (await response.json()) as NominatimItem[]
}

function mapNominatim(
  data: Array<{ display_name: string; lat: string; lon: string }>,
): GeocodeResult[] {
  return data.map((item) => ({
    label: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon),
  }))
}

function addCandidate(
  map: Map<string, Candidate>,
  candidate: Candidate,
): void {
  const existing = map.get(candidate.osmId)
  if (!existing || candidate.score > existing.score) {
    map.set(candidate.osmId, candidate)
  }
}

/** Suggestions d’adresse pendant la saisie (Nominatim) */
export async function suggestAddresses(
  query: string,
  signal?: AbortSignal,
): Promise<GeocodeResult[]> {
  const trimmed = query.trim()
  if (trimmed.length < 3) return []
  const data = await nominatimSearch(trimmed, '6', signal)
  return mapNominatim(data)
}

/** Recherche d’établissement : Photon + Nominatim, enrichi via OSM */
export async function suggestPlaces(
  query: string,
  signal?: AbortSignal,
): Promise<PlaceLookup[]> {
  const trimmed = query.trim()
  if (trimmed.length < 3) return []

  const tokens = significantTokens(trimmed)
  const simplified = simplifyQuery(trimmed) || trimmed
  const byOsm = new Map<string, Candidate>()

  // 2 requêtes Photon max + 1 Nominatim, en parallèle, avec timeout court
  const [photonVet, photonAll, nominatimItems] = await Promise.all([
    photonSearch(simplified, true, signal),
    photonSearch(simplified, false, signal),
    nominatimSearch(simplified, '6', signal).catch((e) => {
      if ((e as Error).name === 'AbortError') throw e
      return [] as NominatimItem[]
    }),
  ])

  for (const feature of [...photonVet, ...photonAll]) {
    const props = feature.properties
    if (!props.osm_id || !props.osm_type || !props.name) continue
    const osmType = parseOsmType(props.osm_type)
    const osmId = osmLookupId(props.osm_type, props.osm_id)
    if (!osmType || !osmId) continue

    const isVet = props.osm_value === 'veterinary'
    let score = scorePlace(props.name, tokens)
    if (isVet) score += 5
    if (!isVet && score < 10) continue
    if (score <= 0 && tokens.length > 0) continue

    const [lng, lat] = feature.geometry.coordinates
    addCandidate(byOsm, {
      osmId,
      osmType,
      numericId: props.osm_id,
      name: props.name,
      lat,
      lng,
      score,
      photonAddress: formatPhotonAddress(props),
      countryCode: props.countrycode?.toUpperCase(),
    })
  }

  for (const item of nominatimItems) {
    if (!item.osm_id || !item.osm_type) continue
    const name =
      item.namedetails?.name || item.name || item.display_name.split(',')[0]
    if (!name) continue
    const osmType = parseOsmType(item.osm_type)
    const osmId = osmLookupId(item.osm_type, item.osm_id)
    if (!osmType || !osmId) continue

    let score = scorePlace(name, tokens)
    if (item.type === 'veterinary') score += 5
    if (score <= 0 && tokens.length > 0) continue

    addCandidate(byOsm, {
      osmId,
      osmType,
      numericId: item.osm_id,
      name,
      lat: Number(item.lat),
      lng: Number(item.lon),
      score,
      countryCode: item.address?.country_code?.toUpperCase(),
    })
  }

  if (!byOsm.size) return []

  let ranked = [...byOsm.values()].sort((a, b) => b.score - a.score)

  if (tokens.length >= 2) {
    const allTokens = ranked.filter((r) => {
      const name = normalizeText(r.name)
      return tokens.every((token) => nameHasToken(name, token))
    })
    if (allTokens.length) ranked = allTokens
  }

  const nearby = ranked.filter((r) =>
    !r.countryCode || ['FR', 'BE', 'CH', 'LU'].includes(r.countryCode),
  )
  if (nearby.length) ranked = nearby

  ranked = ranked.slice(0, 5)

  const elements = await Promise.all(
    ranked.map((c) => fetchOsmElement(c.osmType, c.numericId, signal)),
  )

  return ranked.map((candidate, index) => {
    const element = elements[index]
    const tags = element?.tags ?? {}
    return {
      name: tags.name || candidate.name,
      address:
        formatTagsAddress(tags) ||
        candidate.photonAddress ||
        `${candidate.lat}, ${candidate.lng}`,
      lat: element?.lat ?? candidate.lat,
      lng: element?.lon ?? candidate.lng,
      phone: pickExtra(tags, [
        'phone',
        'contact:phone',
        'contact:mobile',
        'telephone',
      ]),
      email: pickExtra(tags, ['email', 'contact:email']),
    }
  })
}

/** Géocodage exact (1 résultat) via Nominatim */
export async function geocodeAddress(
  query: string,
): Promise<GeocodeResult | null> {
  const results = await suggestAddresses(query)
  return results[0] ?? null
}
