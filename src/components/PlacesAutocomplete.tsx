import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';

interface PlacesAutocompleteProps {
  onSelect: (place: { lat: number; lng: number; address: string }) => void;
  // Called when the text is changed after a place was picked.
  onEdit?: () => void;
  placeholder?: string;
  defaultValue?: string;
}

interface Suggestion {
  lat: number;
  lng: number;
  label: string;
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined>;
}

// Address search with Photon, komoot's free geocoder for OpenStreetMap data.
// Searches start after 3 characters and a short pause, to keep requests few.
const PHOTON_URL = 'https://photon.komoot.io/api/';

function labelOf(p: Record<string, string | undefined>): string {
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const parts = [p.name, street, p.district || p.locality, p.city, p.country];
  return [...new Set(parts.filter(Boolean))].join(', ');
}

export default function PlacesAutocomplete({ onSelect, onEdit, placeholder = 'Search for a location...', defaultValue = '' }: PlacesAutocompleteProps) {
  const [value, setValue] = useState(defaultValue);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);
  const skipNext = useRef(false);
  const lastQuery = useRef('');

  useEffect(() => {
    if (skipNext.current) {
      skipNext.current = false;
      return;
    }
    const q = value.trim();
    if (q.length < 3 || q === lastQuery.current) {
      if (q.length < 3) setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      lastQuery.current = q;
      setSearching(true);
      setFailed(false);
      try {
        const lang = navigator.language?.slice(0, 2);
        const params = new URLSearchParams({ q, limit: '6' });
        if (lang && ['en', 'de', 'fr', 'it'].includes(lang)) params.set('lang', lang);
        const res = await fetch(`${PHOTON_URL}?${params}`, { signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { features?: PhotonFeature[] };
        setSuggestions(
          (data.features ?? []).map((f) => ({
            lng: f.geometry.coordinates[0],
            lat: f.geometry.coordinates[1],
            label: labelOf(f.properties),
          })),
        );
        setOpen(true);
      } catch {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          // Show the problem, and let the same text be searched again.
          setFailed(true);
          setOpen(true);
          lastQuery.current = '';
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

  const choose = (s: Suggestion) => {
    skipNext.current = true;
    setValue(s.label);
    setOpen(false);
    setSuggestions([]);
    onSelect({ lat: s.lat, lng: s.lng, address: s.label });
  };

  return (
    <div className="relative w-full">
      <Input
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          onEdit?.();
        }}
        onFocus={() => suggestions.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className="w-full"
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
      />
      {open && (suggestions.length > 0 || searching || failed) && (
        <ul role="listbox" className="absolute z-50 mt-1 w-full max-h-72 overflow-auto rounded-extra-small bg-surface-container py-2 text-on-surface shadow-elevation-2">
          {searching && suggestions.length === 0 && <li className="px-3 py-3 text-body-large text-on-surface-variant">Searching…</li>}
          {failed && !searching && (
            <li className="px-3 py-3 text-body-medium text-error" role="alert">
              Address search isn't responding. Type another letter or try again in a moment.
            </li>
          )}
          {suggestions.map((s, i) => (
            <li key={`${s.lat},${s.lng},${i}`} role="option" aria-selected={false}>
              <button
                type="button"
                className="state-layer flex min-h-12 w-full items-center px-3 py-2 text-left text-body-large focus-visible:outline-none"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(s)}
              >
                {s.label}
              </button>
            </li>
          ))}
          <li className="mt-2 border-t border-outline-variant px-3 pt-2 text-label-small text-on-surface-variant">Search by Photon · © OpenStreetMap contributors</li>
        </ul>
      )}
    </div>
  );
}
