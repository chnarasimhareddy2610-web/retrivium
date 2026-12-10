import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import FilterBar from "../components/search/FilterBar";
import CampusIncidentMap from "../components/map/CampusIncidentMap";
import ItemOverlaySheet from "../components/map/ItemOverlaySheet";
import FeedList from "../components/feed/FeedList";
import SmartMatchPanel from "../components/match/SmartMatchPanel";
import LocationInsights from "../components/location/LocationInsights";
import { MapPanel } from "../components/ui";
import { useAppData } from "../context/AppDataContext";
import { ZONES, CATEGORIES } from "../data/dummyData";
import {
  getLocationHotspots,
  findNearbyItems,
  resolveItemZone,
} from "../lib/locationIntelligenceService";
import { hasValidCoords } from "../lib/geo";

function readInitialStatus(param) {
  const s = String(param || "").toLowerCase().trim();
  return s === "found" || s === "lost" ? s : "all";
}

function readInitialZone(param) {
  if (!param) return "All Campus";
  return ZONES.includes(param) ? param : "All Campus";
}

function readInitialCategory(param) {
  if (!param) return "All Categories";
  return CATEGORIES.includes(param) ? param : "All Categories";
}

export default function BrowsePage() {
  const { items } = useAppData();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState("list");
  const [activeStatus, setActiveStatus] = useState(() =>
    readInitialStatus(searchParams.get("status")),
  );
  const [activeZone, setActiveZone] = useState(() =>
    readInitialZone(searchParams.get("zone")),
  );
  const [activeCategory, setActiveCategory] = useState(() =>
    readInitialCategory(searchParams.get("category")),
  );

  // Bidirectional sync between list cards and Leaflet map markers
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [hoveredItemId, setHoveredItemId] = useState(null);

  // Near Me state
  const [userCoords, setUserCoords] = useState(null);
  const [isNearMeActive, setIsNearMeActive] = useState(false);
  const [nearMeRadius, setNearMeRadius] = useState(250);
  const [geoStatus, setGeoStatus] = useState("idle");
  const [geoError, setGeoError] = useState("");

  const totalCount = items.length;
  const foundCount = items.filter((i) => i.status === "Found").length;
  const lostCount = items.filter((i) => i.status === "Lost").length;

  const hotspots = useMemo(() => getLocationHotspots(items), [items]);

  const handleActivateNearMe = useCallback(() => {
    setGeoError("");
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoStatus("error");
      setGeoError("Geolocation is not supported by your browser.");
      return;
    }

    setGeoStatus("loading");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos?.coords?.latitude;
        const lng = pos?.coords?.longitude;
        const accuracy = pos?.coords?.accuracy;

        if (!hasValidCoords(lat, lng)) {
          setGeoStatus("error");
          setGeoError("Received invalid coordinates from device.");
          return;
        }

        setUserCoords({ latitude: lat, longitude: lng, accuracy });
        setIsNearMeActive(true);
        setGeoStatus("success");
      },
      (err) => {
        setGeoStatus("error");
        if (err?.code === 1) {
          setGeoError("Location permission denied. Allow location access in your browser to use Near Me.");
        } else if (err?.code === 2) {
          setGeoError("Position unavailable. Ensure GPS or location services are active.");
        } else if (err?.code === 3) {
          setGeoError("Location request timed out. Please try again.");
        } else {
          setGeoError("Could not retrieve your location.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }, []);

  const handleClearNearMe = useCallback(() => {
    setIsNearMeActive(false);
    setUserCoords(null);
    setGeoStatus("idle");
    setGeoError("");
  }, []);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    activeStatus !== "all" ||
    activeZone !== "All Campus" ||
    activeCategory !== "All Categories" ||
    isNearMeActive;

  const handleClearAllFilters = useCallback(() => {
    setSearchQuery("");
    setActiveStatus("all");
    setActiveZone("All Campus");
    setActiveCategory("All Categories");
    handleClearNearMe();
    setSelectedItemId(null);
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  }, [handleClearNearMe, searchParams, setSearchParams]);

  const nearbyItems = useMemo(() => {
    if (!isNearMeActive || !userCoords) return [];
    return findNearbyItems(userCoords, items, nearMeRadius);
  }, [isNearMeActive, userCoords, items, nearMeRadius]);

  const nearbyCount = nearbyItems.length;

  const filteredItems = useMemo(() => {
    let sourceItems = items;
    if (isNearMeActive && userCoords) {
      sourceItems = nearbyItems;
    }

    return sourceItems.filter((item) => {
      if (
        searchQuery.trim() !== "" &&
        !item.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !item.tag.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !(item.location || "").toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }

      if (activeStatus !== "all" && activeStatus.toLowerCase() !== item.status.toLowerCase()) {
        return false;
      }

      if (activeZone !== "All Campus") {
        const resolved = resolveItemZone(item);
        if (resolved !== activeZone) {
          return false;
        }
      }

      if (activeCategory !== "All Categories") {
        const itemCategory = (item.category || "Other").trim().toLowerCase();
        if (itemCategory !== activeCategory.toLowerCase()) {
          return false;
        }
      }

      return true;
    });
  }, [
    items,
    searchQuery,
    activeStatus,
    activeZone,
    activeCategory,
    isNearMeActive,
    userCoords,
    nearbyItems,
  ]);

  const selectedItem = useMemo(
    () => filteredItems.find((i) => i.id === selectedItemId) || null,
    [filteredItems, selectedItemId],
  );

  const handleFocusItem = useCallback((itemId) => {
    setSelectedItemId((prev) => (prev === itemId ? null : itemId));
  }, []);

  const handleHoverItem = useCallback((item) => {
    setHoveredItemId(item?.id || null);
  }, []);

  const handleSelectFromMap = useCallback((item) => {
    setSelectedItemId(item?.id || null);
  }, []);

  return (
    <div className="flex flex-col w-full min-w-0 min-h-full relative">
      <FilterBar
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        viewMode={viewMode}
        setViewMode={setViewMode}
        activeStatus={activeStatus}
        setActiveStatus={setActiveStatus}
        activeZone={activeZone}
        setActiveZone={setActiveZone}
        activeCategory={activeCategory}
        setActiveCategory={setActiveCategory}
        hasActiveFilters={hasActiveFilters}
        onClearAll={handleClearAllFilters}
        filteredCount={filteredItems.length}
        totalCount={totalCount}
        foundCount={foundCount}
        lostCount={lostCount}
      />

      <LocationInsights
        hotspots={hotspots}
        totalActiveCount={lostCount + foundCount}
        lostCount={lostCount}
        foundCount={foundCount}
        userCoords={userCoords}
        isNearMeActive={isNearMeActive}
        nearMeRadius={nearMeRadius}
        nearbyCount={nearbyCount}
        onActivateNearMe={handleActivateNearMe}
        onClearNearMe={handleClearNearMe}
        onChangeRadius={(rad) => setNearMeRadius(rad)}
        geoStatus={geoStatus}
        geoError={geoError}
      />

      {/* Desktop: Side-by-Side List & Leaflet Map */}
      <div className="hidden lg:grid lg:grid-cols-12 gap-5 px-6 py-5 items-start min-w-0">
        <div className="lg:col-span-5 flex flex-col gap-5 min-w-0">
          <SmartMatchPanel limit={2} compact />
          <FeedList
            items={filteredItems}
            selectedItemId={selectedItemId}
            onFocusItem={handleFocusItem}
            onHoverItem={handleHoverItem}
          />
        </div>

        <div className="lg:col-span-7 sticky top-[210px] min-w-0">
          <MapPanel
            title="Campus Recovery Map"
            subtitle={
              selectedItem
                ? `Focused: ${selectedItem.name}`
                : "Exact GPS pins use cyan rings; zone anchors mark general campus sectors."
            }
            className="h-[calc(100vh-14.5rem)] min-h-[460px]"
          >
            <CampusIncidentMap
              height="100%"
              activeZone={activeZone}
              items={filteredItems}
              selectedItemId={selectedItemId}
              hoveredItemId={hoveredItemId}
              onSelectItem={handleSelectFromMap}
              userCoords={isNearMeActive ? userCoords : null}
              nearMeRadius={nearMeRadius}
            />
          </MapPanel>
        </div>
      </div>

      {/* Mobile / Tablet: Toggled List or Full-Height Map + Bottom Sheet */}
      <div className="lg:hidden flex-1 flex flex-col min-w-0">
        {viewMode === "map" ? (
          <div className="w-full flex-1 min-h-[420px] h-[calc(100vh-18rem)] relative">
            <CampusIncidentMap
              height="100%"
              activeZone={activeZone}
              items={filteredItems}
              selectedItemId={selectedItemId}
              hoveredItemId={hoveredItemId}
              onSelectItem={handleSelectFromMap}
              userCoords={isNearMeActive ? userCoords : null}
              nearMeRadius={nearMeRadius}
            />
            <ItemOverlaySheet
              item={selectedItem}
              onClose={() => setSelectedItemId(null)}
            />
          </div>
        ) : (
          <div className="w-full min-w-0 max-w-3xl mx-auto py-5 px-4 space-y-5">
            <SmartMatchPanel limit={3} />
            <FeedList
              items={filteredItems}
              selectedItemId={selectedItemId}
              onFocusItem={(itemId) => {
                setSelectedItemId(itemId);
                setViewMode("map");
              }}
              onHoverItem={handleHoverItem}
            />
          </div>
        )}
      </div>
    </div>
  );
}
