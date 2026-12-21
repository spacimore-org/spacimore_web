"use client";

import { useCallback, useEffect, useState } from "react";
import { findNearestDeliveryCity } from "@/lib/delivery-cities";

type IpLocationResponse = {
  city?: string;
  region?: string;
  country_name?: string;
};

type ReverseGeocodeResponse = {
  city?: string;
  locality?: string;
  principalSubdivision?: string;
};

async function fetchIpCity(): Promise<string | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch("https://ipapi.co/json/", {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const data = (await response.json()) as IpLocationResponse;
    return data.city?.trim() || data.region?.trim() || null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function fetchReverseGeocodeCity(latitude: number, longitude: number): Promise<string | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);

  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}&localityLanguage=en`;
    const response = await fetch(url, { cache: "no-store", signal: controller.signal });
    if (!response.ok) return null;

    const data = (await response.json()) as ReverseGeocodeResponse;
    return data.city?.trim() || data.locality?.trim() || data.principalSubdivision?.trim() || null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function useDeviceLocation() {
  const [deliveryCity, setDeliveryCity] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(true);
  const [locationMessage, setLocationMessage] = useState("");

  const findMyLocation = useCallback(() => {
    setLocationMessage("");
    setIsLocating(true);

    const useIpFallback = async () => {
      const ipCity = await fetchIpCity();
      setIsLocating(false);
      if (ipCity) {
        setDeliveryCity(ipCity);
        setLocationMessage("");
      } else {
        setDeliveryCity(null);
        setLocationMessage("Could not detect your location. Check browser location permissions or try again.");
      }
    };

    if (!navigator.geolocation) {
      void useIpFallback();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const nearestCity = findNearestDeliveryCity(coords.latitude, coords.longitude);
        const reverseCity = nearestCity
          ? null
          : await fetchReverseGeocodeCity(coords.latitude, coords.longitude);
        const detectedCity = nearestCity ?? reverseCity;

        setIsLocating(false);
        if (detectedCity) {
          setDeliveryCity(detectedCity);
          setLocationMessage("");
        } else {
          await useIpFallback();
        }
      },
      () => {
        void useIpFallback();
      },
      { enableHighAccuracy: false, maximumAge: 300000, timeout: 10000 },
    );
  }, []);

  useEffect(() => {
    findMyLocation();
  }, [findMyLocation]);

  return { deliveryCity, isLocating, locationMessage, findMyLocation };
}
