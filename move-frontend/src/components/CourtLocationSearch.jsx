import { useEffect, useRef, useState } from 'react';
import { Field, inputCls } from './ui';

const SEARCH_URL = 'https://photon.komoot.io/api/';
const searchCache = new Map();
const CACHE_LIMIT = 40;

function formatAddress(properties) {
  const street = [properties.housenumber, properties.street].filter(Boolean).join(' ');
  const parts = [
    street,
    properties.postcode,
    properties.city,
    properties.district,
    properties.county,
    properties.state,
    properties.country,
  ];
  const seen = new Set();
  return parts
    .filter(Boolean)
    .filter((part) => {
      const key = String(part).toLocaleLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
}

function parseSuggestions(features) {
  return features.flatMap((feature) => {
    const properties = feature.properties ?? {};
    const coordinates = feature.geometry?.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length < 2) return [];

    const longitude = Number(coordinates[0]);
    const latitude = Number(coordinates[1]);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return [];

    const name = properties.name || properties.street || properties.locality || properties.city;
    if (!name) return [];

    return [{
      id: `${properties.osm_type ?? 'place'}:${properties.osm_id ?? `${latitude},${longitude}`}`,
      name,
      address: formatAddress(properties),
      latitude,
      longitude,
    }];
  });
}

function cacheResults(key, results) {
  if (searchCache.size >= CACHE_LIMIT) searchCache.delete(searchCache.keys().next().value);
  searchCache.set(key, results);
}

export default function CourtLocationSearch({ query, onQueryChange, onSelect }) {
  const normalizedQuery = query.trim();
  const inputRef = useRef(null);
  const suggestionsRef = useRef(null);
  const [resultState, setResultState] = useState({
    query: '',
    suggestions: [],
    searched: false,
    error: '',
  });
  const [dismissedQuery, setDismissedQuery] = useState('');
  const isCurrentQuery = resultState.query === normalizedQuery;
  const suggestions = isCurrentQuery ? resultState.suggestions : [];
  const searchError = isCurrentQuery ? resultState.error : '';
  const searched = isCurrentQuery && resultState.searched;
  const isSearching = normalizedQuery.length >= 3 && (!isCurrentQuery || !searched);
  const showResults = dismissedQuery !== normalizedQuery && normalizedQuery.length >= 3 &&
    (isSearching || searchError || (searched && suggestions.length === 0) || suggestions.length > 0);

  useEffect(() => {
    const closeOnOutside = (event) => {
      if (inputRef.current?.contains(event.target) || suggestionsRef.current?.contains(event.target)) return;
      if (normalizedQuery.length >= 3) setDismissedQuery(normalizedQuery);
    };
    document.addEventListener('pointerdown', closeOnOutside);
    return () => document.removeEventListener('pointerdown', closeOnOutside);
  }, [normalizedQuery]);

  useEffect(() => {
    if (normalizedQuery.length < 3) return undefined;

    const cacheKey = normalizedQuery.toLocaleLowerCase();
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      const cached = searchCache.get(cacheKey);
      if (cached) {
        setResultState({ query: normalizedQuery, suggestions: cached, searched: true, error: '' });
        return;
      }

      try {
        const url = new URL(SEARCH_URL);
        url.searchParams.set('q', normalizedQuery);
        url.searchParams.set('limit', '5');
        url.searchParams.set('lang', 'en');
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error('Location search is temporarily unavailable.');
        const data = await response.json();
        const results = parseSuggestions(data.features ?? []);
        cacheResults(cacheKey, results);
        if (!controller.signal.aborted) {
          setResultState({ query: normalizedQuery, suggestions: results, searched: true, error: '' });
        }
      } catch {
        if (!controller.signal.aborted) {
          setResultState({
            query: normalizedQuery,
            suggestions: [],
            searched: true,
            error: 'Location search is temporarily unavailable. You can place the pin on the map instead.',
          });
        }
      }
    }, 450);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [normalizedQuery]);

  const selectSuggestion = (suggestion) => {
    setDismissedQuery(normalizedQuery);
    onSelect(suggestion);
  };

  return (
    <div className="md:col-span-2">
      <div className="relative">
        <Field label="Court / club name">
          <input
            ref={inputRef}
            required
            className={inputCls}
            value={query}
            onChange={(event) => {
              setDismissedQuery('');
              onQueryChange(event.target.value);
            }}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showResults}
            aria-controls="court-location-suggestions"
            autoComplete="off"
          />
        </Field>
        {showResults && (
          <div
            ref={suggestionsRef}
            id="court-location-suggestions"
            role="listbox"
            className="absolute z-[1000] mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-[#bccac0] bg-white p-1 shadow-lg"
          >
            {isSearching && <p className="px-3 py-2 text-sm text-[#565e74]">Searching locations…</p>}
            {searchError && <p role="status" className="px-3 py-2 text-sm text-[#565e74]">{searchError}</p>}
            {searched && suggestions.length === 0 && !searchError && (
              <p role="status" className="px-3 py-2 text-sm text-[#565e74]">
                No locations found. Place the pin on the map to set the court location.
              </p>
            )}
            {suggestions.map((suggestion) => (
              <button
                type="button"
                role="option"
                aria-selected="false"
                aria-label={`Choose ${suggestion.name}${suggestion.address ? `, ${suggestion.address}` : ''}`}
                key={suggestion.id}
                onClick={() => selectSuggestion(suggestion)}
                className="block w-full rounded-lg px-3 py-2 text-left hover:bg-[#e5eeff] focus:bg-[#e5eeff] focus:outline-none"
              >
                <span className="block text-sm font-semibold text-[#0b1c30]">{suggestion.name}</span>
                {suggestion.address && <span className="block text-xs text-[#565e74]">{suggestion.address}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="mt-1 text-xs text-[#565e74]">
        Suggestions by Photon · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap contributors</a>
      </p>
    </div>
  );
}
