"use client";

import { FormEvent, useState } from "react";
import { Check, Compass, LocateFixed, MapPin, Minus, Navigation, Plus, RotateCcw, Search, SearchX, Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FacetBar, FacetChoices } from "@/components/patterns/facet-bar";
import {
  ALL_RESTAURANTS,
  menuItemTotals,
  restaurantBrand,
  restaurantStats,
  bestFitWithin,
  mealSlotBudget,
  searchRestaurantMenus,
  type MapCenter,
  type NearbyPlace,
  type RestaurantMenuSearchResult,
} from "@/lib/restaurant-menu";
import type { MacroTotals } from "@/lib/fuelwell-data";
import type { Restaurant } from "@/lib/restaurant-database";
import type { TrayItem } from "@/lib/log/meal-tray";
import { toneStyles } from "@/lib/design/tones";
import { cn } from "@/lib/utils/cn";
import { useUnits } from "@/components/settings/use-units";
import { distanceUnitFor, formatDistance } from "@/lib/workout-estimates";

type NearbyResponse = {
  places: NearbyPlace[];
  center: MapCenter | null;
  fallbackRestaurantIds: string[];
  sourceNote: string;
};

const GOALS = [
  { value: "high protein", label: "High protein" },
  { value: "under 600", label: "Under 600 kcal" },
  { value: "under 800", label: "Under 800 kcal" },
  { value: "low carb", label: "Low carb" },
  { value: "low fat", label: "Low fat" },
];

type Sort = "best" | "protein" | "kcal";
const SORTS: { value: Sort; label: string }[] = [
  { value: "best", label: "Best fit" },
  { value: "protein", label: "Most protein" },
  { value: "kcal", label: "Fewest kcal" },
];

const FEATURED_LOCAL_PINS = [
  { id: "chipotle", left: 18, top: 34 },
  { id: "chick-fil-a", left: 62, top: 27 },
  { id: "cava", left: 43, top: 58 },
  { id: "sweetgreen", left: 76, top: 66 },
  { id: "starbucks", left: 31, top: 74 },
  { id: "panera-bread", left: 68, top: 48 },
];
const POPULAR = ["chipotle", "chick-fil-a", "cava", "sweetgreen", "starbucks", "subway"];
const PAGE = 12;

function restaurantById(id: string | null | undefined) {
  if (!id) return null;
  return ALL_RESTAURANTS.find((restaurant) => restaurant.id === id) ?? null;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function pinPosition(point: { lat: number; lon: number }, center: MapCenter | null, places: NearbyPlace[], zoom: number) {
  if (center) {
    const latMiles = (center.lat - point.lat) * 69;
    const lonMiles = (point.lon - center.lon) * 69 * Math.cos((center.lat * Math.PI) / 180);
    const spanMiles = Math.max(1.1, 16 / 2 ** (zoom - 11));
    return { left: clamp(50 + (lonMiles / spanMiles) * 46, 7, 93), top: clamp(50 + (latMiles / spanMiles) * 46, 7, 93) };
  }
  const lats = places.map((p) => p.lat);
  const lons = places.map((p) => p.lon);
  const lonSpan = Math.max(0.0001, Math.max(...lons) - Math.min(...lons));
  const latSpan = Math.max(0.0001, Math.max(...lats) - Math.min(...lats));
  return {
    left: 12 + ((point.lon - Math.min(...lons)) / lonSpan) * 76,
    top: 12 + ((Math.max(...lats) - point.lat) / latSpan) * 76,
  };
}

/** LOG-13: every chain gets the same quiet disc with ink initials; only the chosen chain turns mint. */
function BrandDisc({ restaurant, selected, className }: { restaurant: Pick<Restaurant, "id" | "name">; selected?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ring-1 ring-inset",
        selected ? "bg-mint-block text-primary-800 ring-mint-line" : "bg-page text-ink ring-hairline",
        className,
      )}
    >
      {restaurantBrand(restaurant).initials}
    </span>
  );
}

function trayItemFrom(result: RestaurantMenuSearchResult): TrayItem {
  return {
    id: `tray-menu-${result.item.id}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${result.restaurant.name} · ${result.item.name}`,
    portionLabel: result.item.serving,
    amount: 0,
    servings: 1,
    base: menuItemTotals(result.item),
    nutritionSource: "restaurant_database",
  };
}

const TAG = "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold";

/**
 * Eat out (LOG-07): menu search with Goal, Near me and Chain facets over one best pick and its
 * reason, then compact rows. The map and ZIP search live in the Near me sheet. Items go to the meal tray.
 */
export function RestaurantFinder({
  totals,
  targets,
  mealType,
  mealWord,
  quiet,
  onAddItem,
}: {
  /** Eaten today plus the current meal. */
  totals: MacroTotals;
  targets: MacroTotals;
  mealType: string;
  mealWord: string;
  /** A second mint block would compete with the tray, so the best pick goes white while the tray shows. */
  quiet: boolean;
  onAddItem: (item: TrayItem) => void;
}) {
  const stats = restaurantStats();
  const [query, setQuery] = useState("");
  const [goal, setGoal] = useState<string | null>("high protein");
  const [sort, setSort] = useState<Sort>("best");
  const [chainId, setChainId] = useState<string | null>(null);
  const [nearOnly, setNearOnly] = useState(false);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [fallbackRestaurantIds, setFallbackRestaurantIds] = useState<string[]>([]);
  const [mapCenter, setMapCenter] = useState<MapCenter | null>(null);
  const [zoom, setZoom] = useState(12);
  const [zipQuery, setZipQuery] = useState("");
  const [sourceNote, setSourceNote] = useState("Use your location or a ZIP or city to put nearby chains first.");
  const [locationStatus, setLocationStatus] = useState<"idle" | "loading" | "ready" | "denied" | "error">("idle");
  const [shown, setShown] = useState(PAGE);
  const [added, setAdded] = useState<string | null>(null);

  const left = {
    calories: Math.max(0, Math.round(targets.calories - totals.calories)),
    protein: Math.max(0, Math.round(targets.protein - totals.protein)),
    carbs: Math.max(0, Math.round(targets.carbs - totals.carbs)),
    fat: Math.max(0, Math.round(targets.fat - totals.fat)),
  };
  const budget = mealSlotBudget(mealType, targets, left);

  const selectedPlace = places.find((place) => place.id === selectedPlaceId) ?? null;
  const chain = restaurantById(chainId);
  const nearbyIds = new Set([
    ...places.map((place) => place.matchedRestaurantId).filter((id): id is string => Boolean(id)),
    ...fallbackRestaurantIds,
  ]);
  const nearActive = nearOnly && nearbyIds.size > 0;

  const matches = searchRestaurantMenus({
    query,
    restaurantId: chainId,
    preference: goal,
    remaining: budget,
    limit: 100_000,
  }).filter((result) => !nearActive || nearbyIds.has(result.restaurant.id));
  const best = bestFitWithin(matches, budget.calories);
  const ordered =
    sort === "protein"
      ? [...matches].sort((a, b) => b.item.protein - a.item.protein)
      : sort === "kcal"
        ? [...matches].sort((a, b) => a.item.calories - b.item.calories)
        : matches;
  const rows = ordered.filter((result) => result !== best).slice(0, shown);
  const chainCount = new Set(matches.map((result) => result.restaurant.id)).size;
  const lightestId = rows.length > 1 ? rows.reduce((a, b) => (b.item.calories < a.item.calories ? b : a)).item.id : null;
  const mostProteinId = rows.length > 1 ? rows.reduce((a, b) => (b.item.protein > a.item.protein ? b : a)).item.id : null;

  const chainChoices = [
    ...ALL_RESTAURANTS.filter((restaurant) => nearbyIds.has(restaurant.id)),
    ...ALL_RESTAURANTS.filter((restaurant) => POPULAR.includes(restaurant.id)),
    ...ALL_RESTAURANTS,
  ].filter((restaurant, index, list) => list.findIndex((other) => other.id === restaurant.id) === index);

  function add(result: RestaurantMenuSearchResult) {
    onAddItem(trayItemFrom(result));
    setAdded(`${result.item.name} added to ${mealWord}.`);
  }

  async function loadNearby(params: URLSearchParams) {
    setLocationStatus("loading");
    const res = await fetch(`/api/restaurants/nearby?${params.toString()}`);
    const data = (await res.json()) as NearbyResponse;
    setPlaces(data.places ?? []);
    setFallbackRestaurantIds(data.fallbackRestaurantIds ?? []);
    setMapCenter(data.center ?? null);
    setSourceNote(data.sourceNote);
    setSelectedPlaceId(null);
    setNearOnly(true);
    setLocationStatus("ready");
  }

  function useLocation() {
    if (!navigator.geolocation) {
      setLocationStatus("error");
      setSourceNote("Location is not available in this browser. Enter a ZIP or city instead.");
      return;
    }
    setSourceNote("FuelWell will ask for location permission, then look for nearby restaurants and fast food.");
    setLocationStatus("loading");
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          await loadNearby(new URLSearchParams({ lat: String(position.coords.latitude), lon: String(position.coords.longitude), radius: "4500" }));
        } catch {
          setLocationStatus("error");
          setSourceNote("Nearby lookup failed. Enter a ZIP or search every menu instead.");
        }
      },
      () => {
        setLocationStatus("denied");
        setSourceNote("Location permission was not granted. Enter a ZIP or city, or search every menu.");
      },
      { enableHighAccuracy: false, maximumAge: 300_000, timeout: 10_000 },
    );
  }

  async function lookupZip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = zipQuery.trim();
    if (!value) return;
    try {
      setSourceNote(`Looking for restaurants near ${value}.`);
      await loadNearby(new URLSearchParams({ zip: value, radius: "4500" }));
    } catch {
      setLocationStatus("error");
      setSourceNote("FuelWell could not complete that place search. You can still search every menu.");
    }
  }

  function pickChain(id: string | null, placeId: string | null = null) {
    setChainId(id);
    setSelectedPlaceId(placeId);
    setShown(PAGE);
  }

  function clearNear() {
    setNearOnly(false);
    setSelectedPlaceId(null);
  }

  const nearMe = (
    <NearMePanel
      places={places}
      fallbackRestaurantIds={fallbackRestaurantIds}
      mapCenter={mapCenter}
      zoom={zoom}
      setZoom={setZoom}
      zipQuery={zipQuery}
      setZipQuery={setZipQuery}
      sourceNote={sourceNote}
      locationStatus={locationStatus}
      chainId={chainId}
      selectedPlaceId={selectedPlaceId}
      onUseLocation={useLocation}
      onLookupZip={lookupZip}
      onPickChain={pickChain}
      matchCount={matches.length}
      chainCount={chainCount}
    />
  );

  return (
    <section aria-label="Restaurants nearby" className="space-y-3">
      <FacetBar
        search={{ value: query, onChange: (value) => { setQuery(value); setShown(PAGE); }, placeholder: `Search ${stats.itemCount.toLocaleString()} menu items`, label: "Search restaurant menu items" }}
        facets={[
          {
            id: "goal",
            label: "Goal",
            count: goal ? 1 : 0,
            onClear: () => setGoal(null),
            content: (
              <FacetChoices label="Goal" mode="single" choices={GOALS} selected={goal ? [goal] : []} onChange={(values) => setGoal(values[0] ?? null)} />
            ),
          },
          {
            id: "near",
            label: "Near me",
            title: "Restaurants nearby",
            valueLabel: nearActive ? (mapCenter ? `Near ${mapCenter.label}` : "Nearby") : undefined,
            onClear: clearNear,
            content: nearMe,
          },
          {
            id: "chain",
            label: "Chain",
            title: "Chain",
            valueLabel: chain?.name ?? (selectedPlace && !selectedPlace.matchedRestaurantId ? selectedPlace.name : undefined),
            onClear: () => pickChain(null),
            content: <ChainGrid chains={chainChoices} chainId={chainId} onPick={(id) => pickChain(id === chainId ? null : id)} />,
          },
        ]}
        resultCount={matches.length}
        resultNoun={{ one: "item", other: "items" }}
        sort={{ value: sort, options: SORTS, onChange: (value) => setSort(value as Sort), title: "Sort" }}
        onClearAll={() => {
          setGoal(null);
          clearNear();
          pickChain(null);
        }}
      />

      {selectedPlace && !selectedPlace.matchedRestaurantId && (
        <p className="rounded-card border border-hairline bg-surface p-4 text-sm leading-normal text-ink-muted shadow-e2">
          <b className="font-bold text-ink">{selectedPlace.name}</b> has no published menu in FuelWell yet. These picks come from chains with published nutrition.
        </p>
      )}

      {added && (
        <p role="status" className="flex items-center gap-2 px-1 text-sm font-semibold text-ink">
          <Check className="size-4 shrink-0 text-primary-700" strokeWidth={2.4} aria-hidden="true" />
          {added}
        </p>
      )}

      {!best ? (
        <div className="flex items-start gap-3 rounded-card border-[1.5px] border-dashed border-primary-200 p-4 text-sm leading-normal text-ink-muted">
          <SearchX className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} aria-hidden="true" />
          <div>
            <p className="font-semibold text-ink">No menu matches.</p>
            <p>Try a chain or item name, or clear a facet.</p>
          </div>
        </div>
      ) : (
        <>
          <BestPick result={best} budget={budget} quiet={quiet} mealWord={mealWord} onAdd={add} />
          {rows.length > 0 && (
            <ul aria-label="Menu items" className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
              {rows.map((result) => (
                <MenuRow
                  key={result.item.id}
                  result={result}
                  mealWord={mealWord}
                  note={
                    result.item.id === lightestId
                      ? `Lightest · leaves ${Math.max(0, left.calories - result.item.calories).toLocaleString()}`
                      : result.item.id === mostProteinId
                        ? "Most protein"
                        : null
                  }
                  onAdd={add}
                />
              ))}
            </ul>
          )}
          {ordered.length - 1 > rows.length && (
            <Button variant="secondary" className="w-full" onClick={() => setShown((value) => value + PAGE)}>
              Show more items
            </Button>
          )}
          <p className="px-1 text-[12px] leading-5 text-ink-muted">Published restaurant nutrition. Menus can change.</p>
        </>
      )}
    </section>
  );
}

function MacroTags({ totals }: { totals: MacroTotals }) {
  return (
    <>
      <span className={cn(TAG, toneStyles.primary.pill)}>{totals.calories.toLocaleString()} kcal</span>
      <span className={cn(TAG, toneStyles.sky.pill)}>{totals.protein}g protein</span>
    </>
  );
}

function BestPick({
  result,
  budget,
  quiet,
  mealWord,
  onAdd,
}: {
  result: RestaurantMenuSearchResult;
  budget: MacroTotals;
  quiet: boolean;
  mealWord: string;
  onAdd: (result: RestaurantMenuSearchResult) => void;
}) {
  const { item, restaurant } = result;
  const fit = clamp(Math.round(result.score * 100), 0, 100);
  const covers = budget.protein > 0 ? Math.min(100, Math.round((item.protein / budget.protein) * 100)) : null;
  return (
    <section
      aria-label="Best fit"
      data-testid={`restaurant-menu-result-${item.id}`}
      className={cn("space-y-2.5 rounded-card border px-4 py-3.5", quiet ? "border-hairline bg-surface shadow-e2" : "border-mint-line bg-mint-block")}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="type-eyebrow min-w-0 text-primary-700">
          Best fit · {budget.calories.toLocaleString()} kcal
        </p>
        <span className={cn(TAG, "shrink-0 whitespace-nowrap bg-surface text-primary-800 ring-1 ring-inset ring-hairline")} aria-label={`Fit score ${fit} out of 100`}>
          {fit} fit
        </span>
      </div>
      <div className="flex items-center gap-3">
        <BrandDisc restaurant={restaurant} className="size-11 bg-surface" />
        <div className="min-w-0">
          <h3 className="type-card-title text-[20px] leading-tight text-ink">{item.name}</h3>
          <p className="mt-0.5 text-[13px] text-ink-muted">
            {restaurant.name} · {item.serving}
          </p>
        </div>
      </div>
      <p className="flex flex-wrap gap-1.5">
        <MacroTags totals={menuItemTotals(item)} />
        <span className={cn(TAG, toneStyles.lemon.pill)}>{item.carbs}g carbs</span>
        <span className={cn(TAG, toneStyles.accent.pill)}>{item.fat}g fat</span>
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className={cn(TAG, "bg-surface text-ink ring-1 ring-inset ring-hairline")}>
          <Check className="size-3" strokeWidth={3} aria-hidden="true" />
          {covers !== null
            ? `Covers ${covers}% of the ${mealWord} protein`
            : `${item.calories <= budget.calories ? "Fits" : "Over"} the ${budget.calories.toLocaleString()} kcal ${mealWord}`}
        </span>
        <Button size="sm" onClick={() => onAdd(result)} aria-label={`Add ${item.name} to ${mealWord}`}>
          <Plus className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
          Add
        </Button>
      </div>
    </section>
  );
}

function MenuRow({
  result,
  mealWord,
  note,
  onAdd,
}: {
  result: RestaurantMenuSearchResult;
  mealWord: string;
  note: string | null;
  onAdd: (result: RestaurantMenuSearchResult) => void;
}) {
  const { item, restaurant } = result;
  return (
    <li data-testid={`restaurant-menu-result-${item.id}`} className="flex items-center gap-3 border-t border-hairline-soft py-3 pl-4 pr-2 first:border-t-0">
      <BrandDisc restaurant={restaurant} />
      <div className="min-w-0 flex-1">
        <p className="break-words text-[15px] font-semibold leading-snug text-ink">{item.name}</p>
        <p className="text-[13px] text-ink-muted">
          {restaurant.name} · {item.serving}
        </p>
        <p className="mt-1.5 flex flex-wrap gap-1.5">
          <MacroTags totals={menuItemTotals(item)} />
          {note && <span className={cn(TAG, "text-ink ring-1 ring-inset ring-hairline")}>{note}</span>}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onAdd(result)}
        aria-label={`Add ${item.name} to ${mealWord}: ${item.calories} kcal, ${item.protein}g protein`}
        className="fw-press inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-primary-700 ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50"
      >
        <Plus className="size-[18px]" strokeWidth={2.6} aria-hidden="true" />
      </button>
    </li>
  );
}

function ChainGrid({ chains, chainId, onPick }: { chains: Restaurant[]; chainId: string | null; onPick: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Chain" className="grid grid-cols-2 gap-2">
      {chains.map((restaurant) => {
        const on = restaurant.id === chainId;
        return (
          <button
            key={restaurant.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onPick(restaurant.id)}
            className={cn(
              "fw-press flex min-h-12 min-w-0 items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-left text-[14px] font-bold ring-1 ring-inset",
              on ? "bg-mint-block text-primary-800 ring-mint-line" : "bg-surface text-ink ring-hairline hover:bg-primary-50",
            )}
          >
            <BrandDisc restaurant={restaurant} selected={on} className={on ? "bg-surface" : undefined} />
            <span className="min-w-0 break-words leading-tight">{restaurant.name}</span>
          </button>
        );
      })}
    </div>
  );
}

function NearMePanel(props: {
  places: NearbyPlace[];
  fallbackRestaurantIds: string[];
  mapCenter: MapCenter | null;
  zoom: number;
  setZoom: (update: (value: number) => number) => void;
  zipQuery: string;
  setZipQuery: (value: string) => void;
  sourceNote: string;
  locationStatus: "idle" | "loading" | "ready" | "denied" | "error";
  chainId: string | null;
  selectedPlaceId: string | null;
  onUseLocation: () => void;
  onLookupZip: (event: FormEvent<HTMLFormElement>) => void;
  onPickChain: (id: string | null, placeId?: string | null) => void;
  /** The same filtered counts the result line shows, so the sheet and page never disagree. */
  matchCount: number;
  chainCount: number;
}) {
  const { places, fallbackRestaurantIds, mapCenter, zoom, setZoom, locationStatus, chainId, selectedPlaceId, onPickChain } = props;
  const matchedCount = places.filter((place) => place.matchedRestaurantId).length;
  const distanceUnit = distanceUnitFor(useUnits().units);
  const fallbackRestaurants = fallbackRestaurantIds.map(restaurantById).filter((restaurant): restaurant is Restaurant => Boolean(restaurant));
  const mapButton = "fw-press flex size-11 items-center justify-center text-ink-muted hover:bg-primary-50 hover:text-primary-700";

  return (
    <div className="space-y-3">
      <Button variant="secondary" className="w-full" onClick={props.onUseLocation} loading={locationStatus === "loading"}>
        <LocateFixed className="size-4" strokeWidth={2.4} aria-hidden="true" />
        Use my location
      </Button>
      <form onSubmit={props.onLookupZip} className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <MapPin aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" strokeWidth={2} />
          <input
            value={props.zipQuery}
            onChange={(event) => props.setZipQuery(event.target.value)}
            placeholder="ZIP or city"
            aria-label="Search restaurants by ZIP or city"
            className="h-12 w-full min-w-0 rounded-full bg-surface pl-10 pr-4 text-base text-ink ring-1 ring-inset ring-hairline-strong placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none! focus:ring-2 focus:ring-primary-500"
          />
        </div>
        <Button type="submit" variant="secondary" className="shrink-0">
          <Search className="size-4" strokeWidth={2.4} aria-hidden="true" />
          Search area
        </Button>
      </form>

      <div
        className="relative h-64 overflow-hidden rounded-card bg-track ring-1 ring-inset ring-hairline-strong"
        role="region"
        aria-label="Restaurant map with nearby places"
        aria-busy={locationStatus === "loading" || undefined}
        data-testid="restaurant-map"
      >
        <div aria-hidden="true" className="absolute inset-0 opacity-80">
          <div className="absolute left-0 top-1/4 h-10 w-full -rotate-12 bg-surface/65" />
          <div className="absolute left-1/4 top-0 h-full w-8 rotate-12 bg-surface/55" />
          <div className="absolute bottom-10 left-0 h-8 w-full rotate-6 bg-surface/45" />
        </div>
        <div className="absolute right-3 top-3 z-20 flex flex-col divide-y divide-hairline overflow-hidden rounded-full bg-surface shadow-e2 ring-1 ring-inset ring-hairline">
          <button type="button" onClick={() => setZoom((value) => Math.min(16, value + 1))} className={mapButton} aria-label="Zoom in restaurant map">
            <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setZoom((value) => Math.max(10, value - 1))} className={mapButton} aria-label="Zoom out restaurant map">
            <Minus className="size-4" strokeWidth={2.5} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setZoom(() => 12)} className={mapButton} aria-label="Recenter restaurant map">
            <RotateCcw className="size-4" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
        <div
          className="absolute left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-white"
          aria-label={mapCenter ? `Current location: ${mapCenter.label}` : "Current location preview"}
        >
          <Navigation className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
          You
        </div>
        {(places.length > 0
          ? places.slice(0, 22).map((place) => ({ key: place.id, position: pinPosition(place, mapCenter, places, zoom), restaurant: restaurantById(place.matchedRestaurantId), place }))
          : FEATURED_LOCAL_PINS.map((pin) => ({ key: pin.id, position: pin, restaurant: restaurantById(pin.id), place: null }))
        ).map(({ key, position, restaurant, place }) => {
          const on = place ? selectedPlaceId === place.id : restaurant?.id === chainId;
          const name = restaurant?.name ?? place?.name ?? "";
          return (
            <button
              key={key}
              type="button"
              title={name}
              aria-label={restaurant ? `Show ${restaurant.name} menu` : `${name}, no published menu yet`}
              data-testid={place ? `restaurant-map-pin-${place.id}` : undefined}
              onClick={() => onPickChain(restaurant?.id ?? null, place?.id ?? null)}
              className="fw-press absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center rounded-full p-0.5 hover:z-20 focus-visible:z-30"
              style={{ left: `${position.left}%`, top: `${position.top}%` }}
            >
              {restaurant ? (
                <BrandDisc restaurant={restaurant} selected={on} className={cn("size-8", !on && "bg-surface")} />
              ) : (
                <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-full bg-surface text-ink-muted ring-1 ring-inset ring-hairline">
                  <Store className="size-3.5" strokeWidth={2} />
                </span>
              )}
            </button>
          );
        })}
        <div className="absolute bottom-3 left-3 right-3 z-20 flex items-center justify-between gap-3 rounded-inner bg-surface p-3 shadow-e2 ring-1 ring-inset ring-hairline">
          <div className="min-w-0">
            {locationStatus === "ready" ? (
              <Badge variant="success" size="sm" dot>
                Local map
              </Badge>
            ) : (
              <Badge variant="neutral" size="sm" dot>
                Preview map · not your location
              </Badge>
            )}
            <p className="mt-1 text-sm font-bold text-ink">
              {matchedCount > 0
                ? `${matchedCount} nearby ${matchedCount === 1 ? "place has" : "places have"} menu nutrition`
                : `${props.matchCount.toLocaleString()} menu ${props.matchCount === 1 ? "item" : "items"} from ${props.chainCount} ${props.chainCount === 1 ? "chain" : "chains"}`}
            </p>
          </div>
          <Compass className="size-5 shrink-0 text-primary-700" strokeWidth={2} aria-hidden="true" />
        </div>
      </div>

      <p className="text-[13px] leading-5 text-ink-muted" role="status" aria-live="polite" data-testid="restaurant-source-note">
        {props.sourceNote}
      </p>

      {places.length > 0 && (
        <ul aria-label="Nearby places" className="overflow-hidden rounded-card border border-hairline bg-surface">
          {places.slice(0, 18).map((place) => {
            const restaurant = restaurantById(place.matchedRestaurantId);
            const on = selectedPlaceId === place.id;
            return (
              <li key={place.id} className="border-t border-hairline-soft first:border-t-0">
                <button
                  type="button"
                  onClick={() => onPickChain(restaurant?.id ?? null, place.id)}
                  aria-pressed={on}
                  data-testid={`nearby-place-${place.id}`}
                  className={cn("fw-press flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left", on ? "bg-mint-block" : "hover:bg-page")}
                >
                  {restaurant ? (
                    <BrandDisc restaurant={restaurant} selected={on} />
                  ) : (
                    <span aria-hidden="true" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-page text-ink-muted ring-1 ring-inset ring-hairline">
                      <Store className="size-4" strokeWidth={2} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-bold text-ink">{place.name}</span>
                    <span className="block text-xs text-ink-muted">
                      {formatDistance(place.distanceMiles, distanceUnit)} · {restaurant ? "Menu nutrition" : "No published menu yet"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {fallbackRestaurants.length > 0 && (
        <div className="space-y-2">
          <p className="type-eyebrow text-primary-700">Always actionable</p>
          <div className="grid grid-cols-2 gap-2">
            {fallbackRestaurants.map((restaurant) => (
              <button
                key={restaurant.id}
                type="button"
                onClick={() => onPickChain(restaurant.id)}
                aria-pressed={chainId === restaurant.id}
                className="fw-press flex min-h-12 min-w-0 items-center gap-2 rounded-full bg-surface py-1.5 pl-1.5 pr-3 text-left text-[14px] font-bold text-ink ring-1 ring-inset ring-hairline hover:bg-primary-50"
              >
                <BrandDisc restaurant={restaurant} selected={chainId === restaurant.id} />
                <span className="min-w-0 break-words leading-tight">{restaurant.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
