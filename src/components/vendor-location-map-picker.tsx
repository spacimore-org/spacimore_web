"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, X } from "lucide-react";

export type VendorMapSelection = {
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  latitude: string;
  longitude: string;
};

type Position = { latitude: number; longitude: number };

type VendorLocationMapPickerProps = {
  initialPosition?: Position;
  onClose: () => void;
  onSelect: (selection: VendorMapSelection) => void;
};

const nigeriaCenter: Position = { latitude: 9.082, longitude: 8.6753 };
let lastReverseLookupAt = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readAddressPart(address: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const value = address[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export function VendorLocationMapPicker({
  initialPosition,
  onClose,
  onSelect,
}: VendorLocationMapPickerProps) {
  const mapElement = useRef<HTMLDivElement>(null);
  const lookupController = useRef<AbortController | null>(null);
  const [selectedPosition, setSelectedPosition] = useState<Position | null>(
    initialPosition ?? null,
  );
  const [mapReady, setMapReady] = useState(false);
  const [lookupPending, setLookupPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      lookupController.current?.abort();
    };
  }, [onClose]);

  useEffect(() => {
    let active = true;
    let map: import("leaflet").Map | null = null;
    let marker: import("leaflet").Marker | null = null;
    let resizeTimer = 0;

    void import("leaflet").then((leaflet) => {
      if (!active || !mapElement.current) return;

      const start = initialPosition ?? nigeriaCenter;
      map = leaflet.map(mapElement.current).setView(
        [start.latitude, start.longitude],
        initialPosition ? 15 : 6,
      );
      leaflet
        .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
        })
        .addTo(map);

      const placeMarker = (position: Position) => {
        setSelectedPosition(position);
        if (!map) return;
        if (!marker) {
          marker = leaflet.marker([position.latitude, position.longitude], {
            draggable: true,
            icon: leaflet.divIcon({
              className: "vendor-location-marker",
              html: "<span></span>",
              iconSize: [28, 36],
              iconAnchor: [14, 34],
            }),
          }).addTo(map);
          marker.on("dragend", () => {
            const point = marker?.getLatLng();
            if (point) {
              setSelectedPosition({ latitude: point.lat, longitude: point.lng });
            }
          });
        } else {
          marker.setLatLng([position.latitude, position.longitude]);
        }
        setError("");
      };

      if (initialPosition) placeMarker(initialPosition);
      map.on("click", (event) => {
        placeMarker({ latitude: event.latlng.lat, longitude: event.latlng.lng });
      });
      resizeTimer = window.setTimeout(() => map?.invalidateSize(), 100);
      setMapReady(true);
    }).catch(() => {
      if (active) setError("The map could not be loaded. Please try again.");
    });

    return () => {
      active = false;
      window.clearTimeout(resizeTimer);
      map?.remove();
    };
  }, [initialPosition]);

  async function confirmLocation() {
    const position = selectedPosition;
    if (!position || lookupPending) return;

    setError("");
    setLookupPending(true);
    const controller = new AbortController();
    lookupController.current = controller;

    try {
      const delay = Math.max(0, 1000 - (Date.now() - lastReverseLookupAt));
      if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
      if (controller.signal.aborted) return;
      lastReverseLookupAt = Date.now();

      const query = new URLSearchParams({
        format: "jsonv2",
        addressdetails: "1",
        zoom: "18",
        lat: String(position.latitude),
        lon: String(position.longitude),
      });
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?${query}`,
        { headers: { Accept: "application/json" }, signal: controller.signal },
      );
      if (!response.ok) {
        throw new Error(
          response.status === 429
            ? "Address lookup is busy. Please wait a moment and try again."
            : "We could not look up this address. Please try another map point.",
        );
      }

      const payload: unknown = await response.json();
      if (!isRecord(payload) || !isRecord(payload.address)) {
        throw new Error("No address details were found for this map point.");
      }

      const address = payload.address;
      const road = readAddressPart(
        address,
        "road",
        "pedestrian",
        "residential",
        "footway",
        "path",
        "cycleway",
      );
      const houseNumber = readAddressPart(address, "house_number");
      const street = [houseNumber, road].filter(Boolean).join(" ") ||
        readAddressPart(address, "neighbourhood", "suburb", "quarter") ||
        (typeof payload.display_name === "string"
          ? payload.display_name.split(",").slice(0, 2).join(",").trim()
          : "");

      onSelect({
        street,
        city: readAddressPart(address, "city", "town", "village", "municipality", "county"),
        state: readAddressPart(address, "state", "state_district", "region"),
        country: readAddressPart(address, "country"),
        postalCode: readAddressPart(address, "postcode"),
        latitude: position.latitude.toFixed(6),
        longitude: position.longitude.toFixed(6),
      });
      onClose();
    } catch (lookupError) {
      if (controller.signal.aborted) return;
      setError(
        lookupError instanceof Error
          ? lookupError.message
          : "We could not look up this address. Please try again.",
      );
    } finally {
      if (!controller.signal.aborted) setLookupPending(false);
    }
  }

  return (
    <div
      className="vendor-map-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="vendor-map-title"
        aria-modal="true"
        className="vendor-map-dialog"
        role="dialog"
      >
        <header className="vendor-map-header">
          <div>
            <h2 id="vendor-map-title">Choose your business location</h2>
            <p>Click the map to place a pin, or drag the pin to the right spot.</p>
          </div>
          <button aria-label="Close map" className="vendor-map-close" onClick={onClose} type="button">
            <X aria-hidden="true" size={22} />
          </button>
        </header>
        <div
          aria-label="Map. Click to place or move the location pin."
          className="vendor-map-canvas"
          ref={mapElement}
          role="application"
        />
        <div className="vendor-map-footer">
          <p className="vendor-map-attribution">
            <MapPin aria-hidden="true" size={16} />
            {selectedPosition
              ? "Pin selected. Confirm to fill in the address."
              : "Select a point on the map to continue."}
            <span>Map data © OpenStreetMap contributors</span>
          </p>
          <p className="vendor-map-privacy">
            Confirming sends the selected map point to OpenStreetMap to find its address.
          </p>
          {error && <p className="vendor-map-error" role="alert">{error}</p>}
          <button
            className="vendor-business-next"
            disabled={!mapReady || !selectedPosition || lookupPending}
            onClick={() => void confirmLocation()}
            type="button"
          >
            {lookupPending ? "Looking up address..." : "Use this location"}
          </button>
        </div>
      </section>
    </div>
  );
}
