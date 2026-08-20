
/**
 * Kakao Maps SDK based map service logic
 */

declare global {
  interface Window {
    kakao: any;
  }
}

export interface MapCoords {
  lat: number;
  lng: number;
}

/**
 * Ensures Kakao Maps SDK is fully initialized.
 * - If the SDK script is present with autoload=false, this calls kakao.maps.load().
 * - If autoload was true, this resolves immediately once window.kakao.maps is available.
 */
export const ensureKakaoMapsReady = (timeoutMs: number = 8000): Promise<void> => {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    let settled = false;

    const safeResolve = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    const safeReject = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const tick = () => {
      const { kakao } = window as any;

      if (kakao && kakao.maps) {
        // If autoload=false, kakao.maps.load exists and should be used.
        if (typeof kakao.maps.load === 'function') {
          try {
            // Guard against cases where the callback never fires (e.g., domain blocked)
            const remaining = Math.max(0, timeoutMs - (Date.now() - start));
            const guard = window.setTimeout(() => {
              safeReject(new Error('Kakao Maps SDK timeout (load callback not fired)'));
            }, remaining || timeoutMs);

            kakao.maps.load(() => {
              window.clearTimeout(guard);
              // services library must be available for geocoding
              if (kakao.maps.services) return safeResolve();
              // Sometimes services loads a beat later
              setTimeout(() => {
                if (kakao.maps.services) safeResolve();
                else safeReject(new Error('Kakao Maps Services library not available'));
              }, 50);
            });
            return;
          } catch (e: any) {
            return safeReject(new Error(e?.message || 'Kakao Maps load failed'));
          }
        }

        // autoload=true case
        if (kakao.maps.services) return safeResolve();
      }

      if (Date.now() - start > timeoutMs) {
        return safeReject(new Error('Kakao Maps SDK timeout'));
      }
      setTimeout(tick, 100);
    };

    tick();
  });
};

/**
 * Converts a string address to geographic coordinates (Geocoding)
 * Uses the Kakao Maps Geocoder service.
 */
export const getCoordsFromAddress = (address: string): Promise<MapCoords> => {
  return new Promise((resolve, reject) => {
    const { kakao } = window;
    
    // Check if SDK is available
    if (!kakao || !kakao.maps || !kakao.maps.services) {
      reject(new Error("Kakao Maps SDK not loaded or missing Services library"));
      return;
    }

    const geocoder = new kakao.maps.services.Geocoder();
    geocoder.addressSearch(address, (result: any, status: any) => {
      if (status === kakao.maps.services.Status.OK && result.length > 0) {
        resolve({
          lat: parseFloat(result[0].y),
          lng: parseFloat(result[0].x),
        });
      } else {
        reject(new Error("Address not found or Geocoding failed"));
      }
    });
  });
};

/**
 * Initializes a map instance and adds a marker at the specified coordinates.
 */
export const initMapWithMarker = (
  container: HTMLElement,
  coords: MapCoords,
  level: number = 3
) => {
  const { kakao } = window;
  if (!kakao || !kakao.maps) return null;

  const center = new kakao.maps.LatLng(coords.lat, coords.lng);
  
  const options = {
    center: center,
    level: level,
    draggable: true, // Enable map dragging (pan)
    zoomable: true,  // Enable map zooming (pinch-to-zoom)
  };

  const map = new kakao.maps.Map(container, options);
  
  const marker = new kakao.maps.Marker({
    position: center,
  });

  marker.setMap(map);
  
  // Necessary for maps rendered in hidden/modal containers to calculate dimensions correctly
  setTimeout(() => {
    map.relayout();
    map.setCenter(center);
  }, 150);

  return map;
};
